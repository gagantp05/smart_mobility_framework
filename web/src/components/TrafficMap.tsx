"use client";

import { useState } from "react";

type MapTab = "traffic" | "incidents" | "crowd";

/* ── Road segments for base grid ──────────────────────────────────── */
const horizontalRoads = [30, 80, 130, 175, 210].map((y) => ({ y }));
const verticalRoads   = [40, 110, 190, 270, 360, 450, 530].map((x) => ({ x }));

/* ── Building blocks between roads ─────────────────────────────────── */
const buildings = [
  { x: 50,  y: 38,  w: 50, h: 34 },
  { x: 50,  y: 90,  w: 50, h: 34 },
  { x: 50,  y: 140, w: 50, h: 27 },
  { x: 120, y: 38,  w: 60, h: 34 },
  { x: 120, y: 90,  w: 60, h: 34 },
  { x: 120, y: 140, w: 60, h: 27 },
  { x: 200, y: 38,  w: 60, h: 34 },
  { x: 200, y: 90,  w: 60, h: 34 },
  { x: 200, y: 140, w: 60, h: 27 },
  { x: 280, y: 38,  w: 70, h: 34 },
  { x: 280, y: 90,  w: 70, h: 34 },
  { x: 280, y: 140, w: 70, h: 27 },
  { x: 370, y: 38,  w: 70, h: 34 },
  { x: 370, y: 90,  w: 70, h: 34 },
  { x: 370, y: 140, w: 70, h: 27 },
  { x: 460, y: 38,  w: 60, h: 34 },
  { x: 460, y: 90,  w: 60, h: 34 },
  { x: 460, y: 140, w: 60, h: 27 },
];

/* ── Traffic overlays per view ─────────────────────────────────────── */
type Overlay = { x1: number; y1: number; x2: number; y2: number; color: string; w: number };

const trafficOverlays: Overlay[] = [
  // Congested (red)
  { x1: 40,  y1: 80,  x2: 270, y2: 80,  color: "#E24B4A", w: 5 },
  { x1: 190, y1: 30,  x2: 190, y2: 175, color: "#E24B4A", w: 5 },
  // Slow (amber)
  { x1: 270, y1: 80,  x2: 530, y2: 80,  color: "#EF9F27", w: 4 },
  { x1: 110, y1: 30,  x2: 110, y2: 130, color: "#EF9F27", w: 4 },
  { x1: 40,  y1: 130, x2: 270, y2: 130, color: "#EF9F27", w: 4 },
  // Clear (green)
  { x1: 40,  y1: 30,  x2: 530, y2: 30,  color: "#1D9E75", w: 4 },
  { x1: 270, y1: 30,  x2: 270, y2: 220, color: "#1D9E75", w: 4 },
  { x1: 360, y1: 30,  x2: 360, y2: 220, color: "#1D9E75", w: 4 },
  { x1: 450, y1: 30,  x2: 450, y2: 220, color: "#1D9E75", w: 4 },
  { x1: 40,  y1: 175, x2: 530, y2: 175, color: "#1D9E75", w: 4 },
  { x1: 40,  y1: 210, x2: 530, y2: 210, color: "#1D9E75", w: 4 },
];

const incidentOverlays: Overlay[] = [
  { x1: 40,  y1: 80,  x2: 190, y2: 80,  color: "#E24B4A", w: 5 },
  { x1: 190, y1: 80,  x2: 270, y2: 80,  color: "#EF9F27", w: 4 },
  { x1: 270, y1: 80,  x2: 530, y2: 80,  color: "#1D9E75", w: 4 },
  { x1: 40,  y1: 30,  x2: 530, y2: 30,  color: "#1D9E75", w: 4 },
];

const crowdOverlays: Overlay[] = [
  { x1: 40,  y1: 80,  x2: 530, y2: 80,  color: "#E24B4A", w: 6 },
  { x1: 190, y1: 30,  x2: 190, y2: 220, color: "#E24B4A", w: 6 },
  { x1: 270, y1: 30,  x2: 270, y2: 220, color: "#EF9F27", w: 5 },
  { x1: 40,  y1: 130, x2: 530, y2: 130, color: "#EF9F27", w: 5 },
  { x1: 40,  y1: 30,  x2: 530, y2: 30,  color: "#1D9E75", w: 4 },
];

/* ── Incidents ─────────────────────────────────────────────────────── */
const incidents = [
  { cx: 190, cy: 80, color: "#E24B4A", label: "Collision" },
  { cx: 110, cy: 130, color: "#EF9F27", label: "Roadworks" },
];

/* ── YOLO camera nodes ─────────────────────────────────────────────── */
const cameras = [
  { x: 38,  y: 26,  id: "C01" },
  { x: 108, y: 26,  id: "C02" },
  { x: 268, y: 76,  id: "C03" },
  { x: 448, y: 126, id: "C04" },
];

/* ── Vehicle dots (animated) ────────────────────────────────────────── */
const vehicles = [
  { startX: 40, startY: 30, dur: "4s", dir: "h" as const, color: "#1D9E75", id: "v1" },
  { startX: 40, startY: 80, dur: "6s", dir: "h" as const, color: "#E24B4A", id: "v2" },
  { startX: 40, startY: 175, dur: "5s", dir: "h" as const, color: "#1D9E75", id: "v3" },
  { startX: 40, startY: 210, dur: "7s", dir: "h" as const, color: "#1D9E75", id: "v4" },
  { startX: 190, startY: 30, dur: "5.5s", dir: "v" as const, color: "#E24B4A", id: "v5" },
  { startX: 360, startY: 30, dur: "4.5s", dir: "v" as const, color: "#1D9E75", id: "v6" },
];

const tabOverlays: Record<MapTab, Overlay[]> = {
  traffic:   trafficOverlays,
  incidents: incidentOverlays,
  crowd:     crowdOverlays,
};

export default function TrafficMap() {
  const [tab, setTab] = useState<MapTab>("traffic");

  return (
    <div className="smf-card overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-[#e4e2db]">
        <h2 className="font-bold text-[14px] text-[#111]" style={{ fontFamily: "'Syne', sans-serif" }}>
          City Traffic Map
        </h2>
        <div className="flex gap-1">
          {(["traffic", "incidents", "crowd"] as MapTab[]).map((t) => (
            <button
              key={t}
              onClick={() => setTab(t)}
              id={`map-tab-${t}`}
              className={`font-mono-dm text-[11px] px-3 py-1 rounded-full transition-all duration-150 capitalize ${
                tab === t
                  ? "bg-[#1D9E75] text-white"
                  : "bg-[#f3f2ef] text-[#666] hover:bg-[#ebe9e3]"
              }`}
            >
              {t.charAt(0).toUpperCase() + t.slice(1)}
            </button>
          ))}
        </div>
      </div>

      {/* SVG Map */}
      <div className="bg-[#F1EFE8] p-1">
        <svg
          viewBox="0 0 580 220"
          width="100%"
          style={{ display: "block", borderRadius: "0 0 6px 6px" }}
          aria-label="City traffic map"
          role="img"
        >
          {/* Road base layer */}
          {horizontalRoads.map((r) => (
            <line key={`hr-${r.y}`} x1="20" y1={r.y} x2="560" y2={r.y}
              stroke="#d9d6cc" strokeWidth="8" />
          ))}
          {verticalRoads.map((r) => (
            <line key={`vr-${r.x}`} x1={r.x} y1="15" x2={r.x} y2="218"
              stroke="#d9d6cc" strokeWidth="8" />
          ))}

          {/* Buildings */}
          {buildings.map((b, i) => (
            <rect key={`b-${i}`} x={b.x} y={b.y} width={b.w} height={b.h}
              rx="3" fill="#c8c4bb" opacity="0.55" />
          ))}

          {/* Traffic color overlays */}
          {tabOverlays[tab].map((o, i) => (
            <line key={`ov-${i}`} x1={o.x1} y1={o.y1} x2={o.x2} y2={o.y2}
              stroke={o.color} strokeWidth={o.w} strokeLinecap="round" opacity="0.85" />
          ))}

          {/* Animated vehicles */}
          {vehicles.map((v) =>
            v.dir === "h" ? (
              <circle key={v.id} cx={v.startX} cy={v.startY} r="4" fill={v.color} opacity="0.9">
                <animateTransform
                  attributeName="transform" type="translate"
                  from="0 0" to="490 0"
                  dur={v.dur} repeatCount="indefinite"
                />
              </circle>
            ) : (
              <circle key={v.id} cx={v.startX} cy={v.startY} r="4" fill={v.color} opacity="0.9">
                <animateTransform
                  attributeName="transform" type="translate"
                  from="0 0" to="0 175"
                  dur={v.dur} repeatCount="indefinite"
                />
              </circle>
            )
          )}

          {/* Incident markers */}
          {(tab === "traffic" || tab === "incidents") && incidents.map((inc) => (
            <g key={`inc-${inc.cx}-${inc.cy}`}>
              <circle cx={inc.cx} cy={inc.cy} r="9" fill={inc.color} opacity="0.9" />
              <text x={inc.cx} y={inc.cy + 4} textAnchor="middle"
                fill="white" fontSize="9" fontWeight="bold" fontFamily="DM Mono, monospace">
                !
              </text>
            </g>
          ))}

          {/* YOLO camera nodes */}
          {cameras.map((c) => (
            <g key={c.id}>
              <rect x={c.x} y={c.y} width="14" height="8" rx="2" fill="#1a1a2e" />
              <rect x={c.x + 14} y={c.y + 2} width="4" height="4" rx="1" fill="#1a1a2e" />
            </g>
          ))}
        </svg>
      </div>

      {/* Legend */}
      <div className="flex flex-wrap items-center gap-4 px-4 py-2.5 border-t border-[#e4e2db]">
        {[
          { color: "#E24B4A", label: "Congested" },
          { color: "#EF9F27", label: "Slow" },
          { color: "#1D9E75", label: "Clear" },
          { color: "#1a1a2e", label: "YOLO Camera", square: true },
          { color: "#E24B4A", label: "Incident", circle: true },
        ].map((item) => (
          <div key={item.label} className="flex items-center gap-1.5">
            {item.square ? (
              <span className="inline-block w-3 h-2 rounded-[2px]" style={{ background: item.color }} />
            ) : item.circle ? (
              <span className="inline-block w-2.5 h-2.5 rounded-full flex items-center justify-center text-[7px] text-white font-bold"
                style={{ background: item.color }}>!</span>
            ) : (
              <span className="inline-block w-5 h-1.5 rounded-full" style={{ background: item.color }} />
            )}
            <span className="font-mono-dm text-[10px] text-[#888]">{item.label}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
