import { create } from "zustand";

// Allowed iff the part AFTER the dash starts with "B"
const isAllowed = (registration = "") => {
  const s = String(registration || "").trim().toUpperCase();
  const [, second = s] = s.split("-", 2);   // e.g. "SG-BA" -> "BA"
  return second.startsWith("B");
};

const now = () => Date.now();

const useDrones = create((set, get) => ({
  drones: new Map(),
  selectedId: null,
  highlightedId: null,

  init: () => set({ drones: new Map(), selectedId: null, highlightedId: null }),

  upsertMany: (updates) => {
    if (!updates || updates.length === 0) return;           // ✅ no-op fast path
    const m = new Map(get().drones);
    const t = now();

    for (const u of updates) {
      const id = u.id ?? u._id ?? u.serial ?? u.droneId;
      if (id == null) continue;

      const prev = m.get(id);
      const base = prev ?? {
        id,
        reg: u.registration,
        firstSeen: t,
        path: [],
      };
      const lon = Number(u.lon ?? u.lng);
      const lat = Number(u.lat);
      if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;

      const point = [lon, lat];

      const next = {
        ...base,
        reg: u.registration ?? base.reg,
        yaw: Number(u.yaw ?? 0),
        altitude: Number(u.altitude ?? 0),
        lon,
        lat,
        lastSeen: u.ts ?? t,
      };

      if (
        !prev ||
        !prev.path.length ||
        prev.path[prev.path.length - 1][0] !== lon ||
        prev.path[prev.path.length - 1][1] !== lat
      ) {
        next.path = [...(prev?.path ?? []), point];
        if (next.path.length > 2000) next.path = next.path.slice(-2000);
      } else {
        next.path = prev.path;
      }

      m.set(id, next);
    }

    set({ drones: m });
  },

  toGeoJSON: () => {
    const features = [];
    const lines = [];
    get().drones.forEach((d) => {
      features.push({
        type: "Feature",
        id: d.id,
        properties: {
          id: d.id,
          yaw: d.yaw || 0,
          altitude: d.altitude || 0,
          reg: d.reg || "",
          allowed: isAllowed(d.reg) ? 1 : 0,
          firstSeen: d.firstSeen,
          lastSeen: d.lastSeen,
        },
        geometry: {
          type: "Point",
          coordinates: [d.lon, d.lat],
        },
      });

      if (d.path?.length > 1) {
        lines.push({
          type: "Feature",
          id: `line-${d.id}`,
          properties: { id: d.id, allowed: isAllowed(d.reg) ? 1 : 0 },
          geometry: { type: "LineString", coordinates: d.path },
        });
      }
    });
    return {
      points: { type: "FeatureCollection", features },
      lines: { type: "FeatureCollection", features: lines },
    };
  },

  select: (id) => set({ selectedId: id }),
  highlight: (id) => set({ highlightedId: id }),
}));

export const selectors = { isAllowed };
export default useDrones;
