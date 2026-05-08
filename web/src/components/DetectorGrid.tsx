"use client";

interface DetectorData {
  id: string;
  location: string;
  count: number;
  capacity: number; // percentage 0-100
}

const detectors: DetectorData[] = [
  { id: "CAM-01", location: "King St",       count: 143, capacity: 88 },
  { id: "CAM-02", location: "Central Blvd",  count: 97,  capacity: 62 },
  { id: "CAM-03", location: "Park Rd",       count: 54,  capacity: 34 },
  { id: "CAM-04", location: "Riverside",     count: 38,  capacity: 24 },
];

function getBarColor(pct: number): string {
  if (pct > 70) return "#E24B4A";
  if (pct >= 40) return "#EF9F27";
  return "#1D9E75";
}

function getBarBg(pct: number): string {
  if (pct > 70) return "#fde8e8";
  if (pct >= 40) return "#fef0d3";
  return "#e6f7f1";
}

export default function DetectorGrid() {
  return (
    <div className="smf-card overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-[#e4e2db]">
        <h2 className="text-[14px] font-bold text-[#111]" style={{ fontFamily: "'Syne', sans-serif" }}>
          YOLO Detector Grid
        </h2>
        <span className="smf-pill bg-[#e8f7f2] text-[#1D9E75] border border-[#bce8d8]">
          <span className="inline-block w-[5px] h-[5px] rounded-full bg-[#1D9E75]" />
          4/4 online
        </span>
      </div>

      {/* 2×2 Grid */}
      <div className="grid grid-cols-2 gap-[1px] bg-[#e4e2db]">
        {detectors.map((d) => {
          const barColor = getBarColor(d.capacity);
          const barBg    = getBarBg(d.capacity);
          return (
            <div key={d.id} className="bg-white p-4 hover:bg-[#fafaf8] transition-colors">
              {/* Camera ID + location */}
              <div className="font-mono-dm text-[10px] text-[#aaa] mb-2 tracking-wide">
                {d.id} · {d.location}
              </div>

              {/* Count */}
              <div
                className="text-[2rem] font-bold leading-none tracking-tight mb-1"
                style={{ color: barColor, fontFamily: "'Syne', sans-serif" }}
              >
                {d.count}
              </div>
              <div className="font-mono-dm text-[10px] text-[#bbb] mb-3">
                vehicles / 5 min
              </div>

              {/* Progress bar */}
              <div
                className="w-full h-1.5 rounded-full overflow-hidden"
                style={{ background: barBg }}
                role="progressbar"
                aria-valuenow={d.capacity}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-label={`${d.id} capacity ${d.capacity}%`}
              >
                <div
                  className="h-full rounded-full progress-bar"
                  style={{ width: `${d.capacity}%`, background: barColor }}
                />
              </div>
              <div className="font-mono-dm text-[10px] mt-1" style={{ color: barColor }}>
                {d.capacity}% capacity
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
