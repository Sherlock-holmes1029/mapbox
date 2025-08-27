import { useMemo, useState } from "react";
import { List, Badge, Input } from "antd";
import useDrones, { isAllowed } from "../store/drones";

export default function Sidebar() {
  // subscribe to store
  const dronesMap  = useDrones((s) => s.drones);
  const selectedId = useDrones((s) => s.selectedId);
  const select     = useDrones((s) => s.select);

  const [q, setQ] = useState("");

  // derive list (stable + sorted)
  const drones = useMemo(() => {
    return Array.from(dronesMap.values()).sort((a, b) => (a.id > b.id ? 1 : -1));
  }, [dronesMap]);

  const filtered = useMemo(() => {
    const k = q.trim().toLowerCase();
    if (!k) return drones;
    return drones.filter(
      (d) =>
        String(d.id).toLowerCase().includes(k) ||
        String(d.registration).toLowerCase().includes(k)
    );
  }, [q, drones]);

  return (
    <div style={{ width: 340, borderRight: "1px solid #262626", height: "100vh", display: "flex", flexDirection: "column", background: "#111" }}>
      <div style={{ padding: 12, borderBottom: "1px solid #262626", color: "#ddd" }}>
        <div style={{ fontSize: 12, textTransform: "uppercase", color: "#8a8a8a" }}>Drone Flying</div>
        <div style={{ fontSize: 18, fontWeight: 600 }}>Drones</div>
        <Input
          allowClear
          placeholder="Search by ID or Registration"
          style={{ marginTop: 8 }}
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
      </div>

      <div style={{ flex: 1, overflow: "auto" }}>
        <List
          itemLayout="horizontal"
          dataSource={filtered}
          renderItem={(d) => {
            const allowed = isAllowed(d.registration);
            const isSelected = selectedId === d.id;
            return (
              <List.Item
                onClick={() => select(d.id)} 
                style={{
                  cursor: "pointer",
                  padding: "8px 12px",
                  background: isSelected ? "#1c1c1c" : "transparent",
                }}
              >
                <List.Item.Meta
                  title={
                    <div style={{ display: "flex", justifyContent: "space-between" }}>
                      <span style={{ color: "#eee" }}>{d.id}</span>
                      <Badge status={allowed ? "success" : "error"} text={allowed ? "Allowed" : "Not allowed"} />
                    </div>
                  }
                  description={
                    <div style={{ color: "#9a9a9a" }}>
                      Reg: {d.registration} · Alt: {Number(d.altitude).toFixed(0)} m
                    </div>
                  }
                />
              </List.Item>
            );
          }}
        />
      </div>
    </div>
  );
}
