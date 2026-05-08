"use client";

import { useMemo } from "react";

/* 5 rows × 10 cols density matrix (0.0 – 1.0) */
const densityMatrix: number[][] = [
  [0.1, 0.2, 0.4, 0.7, 0.9, 0.8, 0.6, 0.4, 0.2, 0.1],
  [0.2, 0.5, 0.8, 0.95, 1.0, 0.9, 0.7, 0.5, 0.3, 0.1],
  [0.3, 0.6, 0.85, 0.9,  0.8, 0.7, 0.6, 0.4, 0.2, 0.1],
  [0.2, 0.4, 0.6,  0.75, 0.7, 0.6, 0.5, 0.3, 0.2, 0.1],
  [0.1, 0.2, 0.3,  0.5,  0.6, 0.5, 0.3, 0.2, 0.1, 0.05],
];

function densityToColor(v: number): string {
  // green → amber → red interpolation
  if (v < 0.4) {
    // green (#1D9E75) to amber (#EF9F27)
    const t = v / 0.4;
    const r = Math.round(29  + t * (239 - 29));
    const g = Math.round(158 + t * (159 - 158));
    const b = Math.round(117 + t * (39  - 117));
    return `rgb(${r},${g},${b})`;
  } else {
    // amber (#EF9F27) to red (#E24B4A)
    const t = (v - 0.4) / 0.6;
    const r = Math.round(239 + t * (226 - 239));
    const g = Math.round(159 + t * (75  - 159));
    const b = Math.round(39  + t * (74  - 39));
    return `rgb(${r},${g},${b})`;
  }
}

export default function CrowdHeatmap() {
  const cells = useMemo(() => densityMatrix.flat(), []);

  return (
    <div className="smf-card overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-[#e4e2db]">
        <h2 className="text-[14px] font-bold text-[#111]" style={{ fontFamily: "'Syne', sans-serif" }}>
          Crowd Heatmap
        </h2>
        <span className="font-mono-dm text-[10px] text-[#aaa]">5×10 zone grid</span>
      </div>

      <div className="px-4 pt-3 pb-4">
        {/* Grid */}
        <div
          className="grid gap-[3px] mb-3"
          style={{ gridTemplateColumns: "repeat(10, 1fr)" }}
          role="img"
          aria-label="Crowd density heatmap"
        >
          {densityMatrix.map((row, ri) =>
            row.map((val, ci) => (
              <div
                key={`${ri}-${ci}`}
                className="rounded-[3px]"
                style={{
                  height: "14px",
                  background: densityToColor(val),
                  opacity: 0.85 + val * 0.15,
                }}
                title={`Zone ${ri + 1}-${ci + 1}: ${Math.round(val * 100)}%`}
              />
            ))
          )}
        </div>

        {/* Legend */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5">
            <span
              className="inline-block w-8 h-1.5 rounded-full"
              style={{
                background: "linear-gradient(90deg, #1D9E75, #EF9F27, #E24B4A)",
              }}
            />
          </div>
          <div className="flex items-center gap-3">
            {[
              { color: "#1D9E75", label: "Low" },
              { color: "#EF9F27", label: "Medium" },
              { color: "#E24B4A", label: "High" },
            ].map((item) => (
              <div key={item.label} className="flex items-center gap-1">
                <span
                  className="inline-block w-2 h-2 rounded-sm"
                  style={{ background: item.color }}
                />
                <span className="font-mono-dm text-[10px] text-[#888]">{item.label}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
