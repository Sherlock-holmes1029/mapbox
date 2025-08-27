import { List, Badge, Input } from "antd";
import { useMemo, useState } from "react";
import useDrones, { selectors } from "../store/drones.js";

export default function Sidebar() {
  // ✅ subscribe only to the Map (stable reference when store changes)
  const dronesMap = useDrones((s) => s.drones);
  const select = useDrones((s) => s.select);
  const selectedId = useDrones((s) => s.selectedId);
  const [q, setQ] = useState("");

  // derive list in component (memoized), not in zustand selector
  const drones = useMemo(() => {
    return Array.from(dronesMap.values()).sort((a, b) =>
      a.id > b.id ? 1 : -1
    );
  }, [dronesMap]);

  const filtered = useMemo(() => {
    const qq = q.trim().toLowerCase();
    if (!qq) return drones;
    return drones.filter(
      (d) =>
        String(d.id).toLowerCase().includes(qq) ||
        String(d.reg ?? "").toLowerCase().includes(qq)
    );
  }, [q, drones]);

  return (
    <div className="h-full flex flex-col">
      <div className="px-3 py-3 border-b border-neutral-800">
        <div className="text-xs uppercase tracking-wide text-neutral-400">
          Drone Flying
        </div>
        <div className="text-lg font-semibold">Drones</div>
        <Input
          allowClear
          size="middle"
          placeholder="Search by ID or Registration"
          className="mt-2"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
      </div>

      <div className="flex-1 overflow-auto">
        <List
          itemLayout="horizontal"
          dataSource={filtered}
          renderItem={(d) => {
            const allowed = selectors.isAllowed(d.reg);
            return (
              <List.Item
                className={`px-3 cursor-pointer hover:bg-neutral-800 ${
                  selectedId === d.id ? "bg-neutral-800" : ""
                }`}
                onClick={() => select(d.id)}
              >
                <List.Item.Meta
                  title={
                    <div className="flex items-center justify-between">
                      <span className="font-medium">{d.id}</span>
                      <Badge
                        status={allowed ? "success" : "error"}
                        text={allowed ? "Allowed" : "Not allowed"}
                      />
                    </div>
                  }
                  description={
                    <div className="text-neutral-400 text-sm">
                      Reg: {d.reg ?? "-"} · Alt: {Number(d.altitude).toFixed(0)} m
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
