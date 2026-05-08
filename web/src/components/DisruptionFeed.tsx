"use client";

interface FeedItem {
  id: string;
  severity: "red" | "amber" | "green";
  message: string;
  cameraId: string;
  time: string;
  source: string;
}

const feedItems: FeedItem[] = [
  {
    id: "f1",
    severity: "red",
    message: "Multi-vehicle collision reported. Lane 2 blocked at King St junction. Emergency services dispatched.",
    cameraId: "CAM-01",
    time: "08:47",
    source: "@TrafficSydney",
  },
  {
    id: "f2",
    severity: "amber",
    message: "Roadworks active on Central Blvd between Oak Ave and Park Rd. Expect 10–15 min delays.",
    cameraId: "CAM-02",
    time: "08:31",
    source: "@CityCouncilAlert",
  },
  {
    id: "f3",
    severity: "green",
    message: "Incident on Riverside Dr fully cleared. Traffic flow restored to normal on all lanes.",
    cameraId: "CAM-04",
    time: "08:19",
    source: "@TrafficSydney",
  },
  {
    id: "f4",
    severity: "amber",
    message: "High crowd density detected near Central Station. Pedestrian overflow affecting vehicle throughput.",
    cameraId: "CAM-03",
    time: "08:12",
    source: "@CrowdMonitor",
  },
];

const severityColors: Record<FeedItem["severity"], { dot: string; bg: string; border: string }> = {
  red:   { dot: "#E24B4A", bg: "#fff5f5", border: "#fdc8c7" },
  amber: { dot: "#EF9F27", bg: "#fffbf0", border: "#fde9a8" },
  green: { dot: "#1D9E75", bg: "#f0faf6", border: "#bce8d8" },
};

export default function DisruptionFeed() {
  return (
    <div className="smf-card overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-[#e4e2db]">
        <div className="flex items-center gap-2">
          {/* Twitter/X bird icon */}
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
            <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-4.714-6.231-5.401 6.231H2.744l7.73-8.835L1.254 2.25H8.08l4.259 5.631L18.244 2.25ZM17.083 19.77h1.833L7.084 4.126H5.117L17.083 19.77Z"
              fill="#1a1a1a"/>
          </svg>
          <span className="text-[13px] font-semibold text-[#111]" style={{ fontFamily: "'Syne', sans-serif" }}>
            Real-time Disruption Feed
          </span>
          <span className="font-mono-dm text-[10px] text-[#888]">— Twitter API</span>
        </div>
        <span className="smf-pill bg-[#e8f7f2] text-[#1D9E75] border border-[#bce8d8]">
          <span className="animate-pulse-live inline-block w-[5px] h-[5px] rounded-full bg-[#1D9E75]" />
          Streaming
        </span>
      </div>

      {/* Feed items */}
      <div className="divide-y divide-[#f0ede8]">
        {feedItems.map((item) => {
          const s = severityColors[item.severity];
          return (
            <div
              key={item.id}
              className="flex gap-3 px-4 py-3.5 hover:bg-[#fafaf8] transition-colors"
            >
              {/* Dot */}
              <div className="mt-1 flex-shrink-0">
                <span
                  className="inline-block w-2.5 h-2.5 rounded-full"
                  style={{ background: s.dot, boxShadow: `0 0 0 3px ${s.bg}` }}
                />
              </div>

              {/* Content */}
              <div className="flex-1 min-w-0">
                <p className="text-[13px] leading-snug text-[#222] mb-1.5">
                  {item.message}
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className="smf-pill text-[10px] px-2"
                    style={{ background: s.bg, color: s.dot, border: `1px solid ${s.border}` }}
                  >
                    {item.cameraId}
                  </span>
                  <span className="font-mono-dm text-[10px] text-[#aaa]">{item.time}</span>
                  <span className="font-mono-dm text-[10px] text-[#bbb]">{item.source}</span>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
