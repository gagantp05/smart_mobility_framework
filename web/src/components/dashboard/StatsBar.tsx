"use client";
import { TrafficReading, Alert } from "@/types";
import { AlertTriangle, Car, Radio, Users } from "lucide-react";

interface Props {
  readings:     TrafficReading[];
  alerts:       Alert[];
  crowdCount:   number;
}

export function StatsBar({ readings, alerts, crowdCount }: Props) {
  const latestScore  = readings[0]?.congestionScore ?? 0;
  const totalVehicles = readings.slice(0, 5).reduce((s, r) => s + r.vehicleCount, 0);
  const criticalAlerts = alerts.filter(a => a.severity >= 3).length;

  const stats = [
    {
      icon:  <Car className="w-5 h-5" />,
      label: "Vehicles Detected",
      value: totalVehicles.toString(),
      sub:   "last 5 readings",
      color: "#38bdf8",
    },
    {
      icon:  <Radio className="w-5 h-5" />,
      label: "Congestion Score",
      value: `${latestScore}/4`,
      sub:   readings[0]?.congestionLabel ?? "no data",
      color: latestScore >= 3 ? "#ef4444" : latestScore >= 2 ? "#f59e0b" : "#22c55e",
    },
    {
      icon:  <AlertTriangle className="w-5 h-5" />,
      label: "Critical Alerts",
      value: criticalAlerts.toString(),
      sub:   `of ${alerts.length} total`,
      color: "#f97316",
    },
    {
      icon:  <Users className="w-5 h-5" />,
      label: "Crowd Reports",
      value: crowdCount.toString(),
      sub:   "pending today",
      color: "#a78bfa",
    },
  ];

  return (
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
      {stats.map((s) => (
        <div
          key={s.label}
          className="relative rounded-xl border border-white/10 bg-white/5 backdrop-blur-sm p-4 overflow-hidden"
        >
          {/* Glow accent */}
          <div
            className="absolute -top-4 -right-4 w-16 h-16 rounded-full opacity-20 blur-xl"
            style={{ backgroundColor: s.color }}
          />
          <div className="flex items-start justify-between">
            <div>
              <p className="text-xs text-gray-400 uppercase tracking-wider mb-1">{s.label}</p>
              <p className="text-2xl font-bold text-white">{s.value}</p>
              <p className="text-xs text-gray-500 mt-0.5">{s.sub}</p>
            </div>
            <div className="p-2 rounded-lg" style={{ backgroundColor: `${s.color}20`, color: s.color }}>
              {s.icon}
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}