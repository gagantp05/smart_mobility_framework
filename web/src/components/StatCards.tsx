"use client";

import { useEffect, useState, useRef } from "react";

interface StatCardData {
  id: string;
  label: string;
  value: number;
  displayValue: (v: number) => string;
  subLabel: string;
  subColor: string;
  valueColor: string;
  animate: boolean;
  delta: number; // max fluctuation ±
}

const cards: StatCardData[] = [
  {
    id: "vehicles",
    label: "Vehicles Detected",
    value: 2847,
    displayValue: (v) => v.toLocaleString(),
    subLabel: "↑ 12% from last hour",
    subColor: "#1D9E75",
    valueColor: "#111",
    animate: true,
    delta: 2,
  },
  {
    id: "speed",
    label: "Avg Speed (km/h)",
    value: 34,
    displayValue: (v) => v.toString(),
    subLabel: "↓ congestion detected",
    subColor: "#EF9F27",
    valueColor: "#EF9F27",
    animate: true,
    delta: 2,
  },
  {
    id: "alerts",
    label: "Active Alerts",
    value: 7,
    displayValue: (v) => v.toString(),
    subLabel: "3 critical · 4 minor",
    subColor: "#E24B4A",
    valueColor: "#E24B4A",
    animate: false,
    delta: 0,
  },
  {
    id: "routes",
    label: "Routes Planned",
    value: 1204,
    displayValue: (v) => v.toLocaleString(),
    subLabel: "↑ 8% today",
    subColor: "#1D9E75",
    valueColor: "#111",
    animate: false,
    delta: 0,
  },
];

function StatCard({ card }: { card: StatCardData }) {
  const [current, setCurrent] = useState(card.value);
  const [key, setKey] = useState(0);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    if (!card.animate) return;
    intervalRef.current = setInterval(() => {
      const fluctuation = Math.round((Math.random() - 0.5) * 2 * card.delta);
      setCurrent(card.value + fluctuation);
      setKey((k) => k + 1);
    }, 3000);
    return () => { if (intervalRef.current) clearInterval(intervalRef.current); };
  }, [card]);

  return (
    <div className="smf-card p-5 flex flex-col gap-2 hover:shadow-md transition-shadow duration-200">
      <p
        className="font-mono-dm text-[10px] font-medium uppercase tracking-widest text-[#999]"
        id={`stat-label-${card.id}`}
      >
        {card.label}
      </p>
      <p
        key={key}
        className="text-[2.25rem] font-bold leading-none tracking-tight animate-count-up"
        style={{ color: card.valueColor, fontFamily: "'Syne', sans-serif" }}
        aria-labelledby={`stat-label-${card.id}`}
      >
        {card.displayValue(current)}
      </p>
      <p
        className="font-mono-dm text-[11px] font-medium"
        style={{ color: card.subColor }}
      >
        {card.subLabel}
      </p>
    </div>
  );
}

export default function StatCards() {
  return (
    <div className="grid grid-cols-4 gap-3 md:grid-cols-2 sm:grid-cols-2">
      {cards.map((c) => (
        <StatCard key={c.id} card={c} />
      ))}
    </div>
  );
}
