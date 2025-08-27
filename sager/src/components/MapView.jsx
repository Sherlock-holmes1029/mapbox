import { useEffect, useRef, useState } from "react";
import mapboxgl from "mapbox-gl";

// ====== CONFIG ======
const TOKEN = import.meta.env.VITE_MAPBOX_TOKEN;   // must start with "pk."
const STYLE = "mapbox://styles/mapbox/dark-v11";
const START = { lon: 35.93, lat: 31.95, zoom: 11 }; // Amman
const DRONE_COUNT = 60;
const TICK_MS = 800;
const MAX_TRAIL = 400;
// ====================

mapboxgl.accessToken = TOKEN;

// Allowed iff the part AFTER the dash starts with "B"
const isAllowed = (registration = "") => {
  const s = String(registration || "").trim().toUpperCase();
  const [, second = s] = s.split("-", 2);
  return second.startsWith("B");
};

// Create initial mock drones near Amman
function makeMockDrones(n) {
  const arr = [];
  for (let i = 0; i < n; i++) {
    const lon = START.lon + (Math.random() - 0.5) * 0.2;
    const lat = START.lat + (Math.random() - 0.5) * 0.2;
    const second = ["BA", "BR", "BZ", "CA", "DA"][Math.floor(Math.random() * 5)];
    const reg = `SG-${second}`; // you said SG- is always present
    const id = `SG-${String(i).padStart(3, "0")}`;

    arr.push({
      id,
      registration: reg,
      lon,
      lat,
      yaw: 100 + Math.random() * 160,
      altitude: 30 + Math.random() * 70,
      path: [[lon, lat]],
      firstSeen: Date.now(),
      lastSeen: Date.now(),
    });
  }
  return arr;
}

// Random walk step for a drone
function step(drone) {
  const dLon = (Math.random() - 0.5) * 0.002;
  const dLat = (Math.random() - 0.5) * 0.002;

  const lon = drone.lon + dLon;
  const lat = drone.lat + dLat;
  const yaw = (drone.yaw + (Math.random() - 0.5) * 30 + 360) % 360;
  const altitude = Math.max(10, Math.min(120, drone.altitude + (Math.random() - 0.5) * 5));

  return {
    ...drone,
    lon,
    lat,
    yaw,
    altitude,
    lastSeen: Date.now(),
    path: [...drone.path, [lon, lat]].slice(-MAX_TRAIL),
  };
}

// Convert array → GeoJSON collections
function toGeoJSON(drones) {
  const points = [];
  const lines = [];
  for (const d of drones) {
    points.push({
      type: "Feature",
      id: d.id,
      properties: {
        id: d.id,
        yaw: d.yaw,
        altitude: d.altitude,
        reg: d.registration,
        allowed: isAllowed(d.registration) ? 1 : 0,
        firstSeen: d.firstSeen,
        lastSeen: d.lastSeen,
      },
      geometry: { type: "Point", coordinates: [d.lon, d.lat] },
    });

    if (d.path.length > 1) {
      lines.push({
        type: "Feature",
        id: `line-${d.id}`,
        properties: { id: d.id, allowed: isAllowed(d.registration) ? 1 : 0 },
        geometry: { type: "LineString", coordinates: d.path },
      });
    }
  }
  return {
    points: { type: "FeatureCollection", features: points },
    lines: { type: "FeatureCollection", features: lines },
  };
}

// Build ImageData (width, height, RGBA) for Mapbox GL v3
function makeArrowImageData(color) {
  const size = 64; // crisp
  const c = document.createElement("canvas");
  c.width = size;
  c.height = size;
  const g = c.getContext("2d");
  g.clearRect(0, 0, size, size);

  g.translate(size / 2, size / 2);
  g.rotate((-90 * Math.PI) / 180); // make 0deg point east

  g.fillStyle = color;
  g.beginPath();
  g.moveTo(size * 0.33, 0);
  g.lineTo(-size * 0.25, -size * 0.22);
  g.lineTo(-size * 0.25, size * 0.22);
  g.closePath();
  g.fill();

  g.fillStyle = "rgba(255,255,255,0.9)";
  g.beginPath();
  g.arc(-size * 0.125, 0, size * 0.045, 0, Math.PI * 2);
  g.fill();

  const { data, width, height } = g.getImageData(0, 0, size, size);
  return { data, width, height }; // exact shape Mapbox expects
}

export default function MapView() {
  const containerRef = useRef(null);
  const mapRef = useRef(null);
  const [fatal, setFatal] = useState("");
  const dronesRef = useRef(makeMockDrones(DRONE_COUNT));
  const fittedRef = useRef(false);
  const intervalRef = useRef(null);

  useEffect(() => {
    if (!TOKEN) {
      setFatal("Missing Mapbox token. Put VITE_MAPBOX_TOKEN=pk... in .env.local and restart.");
      return;
    }

    try {
      mapRef.current = new mapboxgl.Map({
        container: containerRef.current,
        style: STYLE,
        center: [START.lon, START.lat],
        zoom: START.zoom,
        attributionControl: false,
      });
    } catch (e) {
      console.error("Failed to initialize Mapbox map:", e);
      setFatal("Failed to initialize Mapbox map. See console for details.");
      return;
    }

    const map = mapRef.current;

    // Error hook
    map.on("error", (e) => {
      const err = e?.error || e;
      const msg = String(err?.message || "");
      console.error("[map] error:", err);
      if (msg.includes("Not Authorized") || msg.includes("Unauthorized") || err?.status === 401) {
        setFatal("Not Authorized – invalid or URL-restricted Mapbox token.");
      }
      if (msg.includes("Failed to fetch")) {
        setFatal("Request blocked or failed to fetch. Try another browser or disable Shields/ad-blockers for localhost.");
      }
    });

    map.on("load", () => {
      // Register arrow icons (ImageData to avoid size issues)
      map.addImage("drone-green", makeArrowImageData("#22c55e"));
      map.addImage("drone-red", makeArrowImageData("#ef4444"));

      // Sources
      map.addSource("drones-points", { type: "geojson", data: { type: "FeatureCollection", features: [] } });
      map.addSource("drones-lines",  { type: "geojson", data: { type: "FeatureCollection", features: [] } });

      // Trails
      map.addLayer({
        id: "drone-trails",
        type: "line",
        source: "drones-lines",
        layout: { "line-join": "round", "line-cap": "round" },
        paint: {
          "line-width": 2,
          "line-opacity": 0.85,
          "line-color": ["case", ["==", ["get", "allowed"], 1], "#16a34a", "#dc2626"],
        },
      });

      // Drone arrows layer
      map.addLayer({
        id: "drone-points",
        type: "symbol",
        source: "drones-points",
        layout: {
          "icon-image": ["case", ["==", ["get", "allowed"], 1], "drone-green", "drone-red"],
          "icon-allow-overlap": true,
          "icon-rotation-alignment": "map",
          "icon-rotate": ["to-number", ["get", "yaw"]],
          "icon-size": 0.8,
        },
      });

      // Hover popup
      const popup = new mapboxgl.Popup({ closeButton: false, closeOnClick: false, offset: 12 });
      map.on("mousemove", "drone-points", (e) => {
        map.getCanvas().style.cursor = "pointer";
        const f = e.features?.[0];
        if (!f) return;
        const { altitude, firstSeen } = f.properties;
        const pos = f.geometry.coordinates;
        const secs = Math.max(0, ((Date.now() - Number(firstSeen)) / 1000) | 0);
        const h = (secs / 3600) | 0, m = ((secs % 3600) / 60) | 0, s = secs % 60;
        popup.setLngLat(pos).setHTML(
          `<div style="font:12px/1.2 Inter,system-ui,sans-serif">
            <div style="font-weight:600;margin-bottom:4px">Flight</div>
            <div>Altitude: ${Number(altitude).toFixed(1)} m</div>
            <div>Time: ${String(h).padStart(2,"0")}:${String(m).padStart(2,"0")}:${String(s).padStart(2,"0")}</div>
          </div>`
        ).addTo(map);
      });
      map.on("mouseleave", "drone-points", () => { map.getCanvas().style.cursor = ""; popup.remove(); });

      // Function to push data to sources
      const push = () => {
        const { points, lines } = toGeoJSON(dronesRef.current);
        const pts = map.getSource("drones-points");
        const lns = map.getSource("drones-lines");
        if (pts) pts.setData(points);
        if (lns) lns.setData(lines);

        // Fit once to all drones
        if (!fittedRef.current && points.features.length) {
          const bounds = new mapboxgl.LngLatBounds();
          points.features.forEach((f) => bounds.extend(f.geometry.coordinates));
          map.fitBounds(bounds, { padding: 80, duration: 600, maxZoom: 14 });
          fittedRef.current = true;
        }
      };

      // Initial paint
      push();

      // Movement loop
      intervalRef.current = setInterval(() => {
        dronesRef.current = dronesRef.current.map(step);
        push();
      }, TICK_MS);
    });

    return () => {
      try { clearInterval(intervalRef.current); } catch {}
      try { map.remove(); } catch {}
    };
  }, []);

  if (fatal) {
    return (
      <div className="absolute inset-0 flex items-center justify-center">
        <div className="bg-red-900/40 text-red-100 border border-red-700 rounded-lg p-4 max-w-md">
          <div className="font-semibold mb-2">Map error</div>
          <div className="text-sm">{fatal}</div>
        </div>
      </div>
    );
  }

  // Container must fill the page (ensure html, body, #root are height:100% in index.css)
  return <div ref={containerRef} style={{ position: "absolute", inset: 0 }} />;
}
