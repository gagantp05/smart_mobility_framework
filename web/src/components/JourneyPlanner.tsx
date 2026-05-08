"use client";

import { useState } from "react";

type Mode = "fastest" | "eco" | "accessible" | "lessCrowd";

interface ModeOption {
  id: Mode;
  label: string;
  emoji: string;
}

const modes: ModeOption[] = [
  { id: "fastest",    label: "Fastest",    emoji: "⚡" },
  { id: "eco",        label: "Eco",        emoji: "🌿" },
  { id: "accessible", label: "Accessible", emoji: "♿" },
  { id: "lessCrowd",  label: "Less Crowd", emoji: "🧘" },
];

export default function JourneyPlanner() {
  const [selectedMode, setSelectedMode] = useState<Mode>("fastest");
  const [origin, setOrigin]             = useState("King St, Sydney CBD");
  const [destination, setDestination]   = useState("Park Rd, Chippendale");

  return (
    <div className="smf-card overflow-hidden">
      {/* Header */}
      <div className="px-4 py-3 border-b border-[#e4e2db]">
        <h2 className="text-[14px] font-bold text-[#111]" style={{ fontFamily: "'Syne', sans-serif" }}>
          Journey Planner
        </h2>
        <p className="font-mono-dm text-[10px] text-[#aaa] mt-0.5">AI-optimised routing</p>
      </div>

      <div className="p-4 flex flex-col gap-3">
        {/* Input container */}
        <div className="bg-[#f7f6f3] rounded-[8px] border border-[#e4e2db] overflow-hidden">
          {/* Origin */}
          <div className="flex items-center gap-2 px-3 py-2.5 border-b border-[#e4e2db]">
            <span className="flex-shrink-0 w-5 h-5 rounded-full bg-[#1D9E75] flex items-center justify-center">
              <svg width="10" height="10" viewBox="0 0 10 10" fill="none">
                <circle cx="5" cy="5" r="3" fill="white" />
              </svg>
            </span>
            <input
              id="journey-origin"
              value={origin}
              onChange={(e) => setOrigin(e.target.value)}
              placeholder="Origin"
              className="flex-1 bg-transparent text-[12px] text-[#222] placeholder-[#bbb] outline-none font-mono-dm"
              style={{ fontFamily: "'DM Mono', monospace" }}
            />
          </div>

          {/* Destination */}
          <div className="flex items-center gap-2 px-3 py-2.5">
            <span className="flex-shrink-0 w-5 h-5 rounded-full bg-[#185FA5] flex items-center justify-center">
              <svg width="10" height="10" viewBox="0 0 10 10" fill="none">
                <path d="M5 1.5L5 8.5M5 1.5L3 4M5 1.5L7 4" stroke="white" strokeWidth="1.4" strokeLinecap="round"/>
              </svg>
            </span>
            <input
              id="journey-destination"
              value={destination}
              onChange={(e) => setDestination(e.target.value)}
              placeholder="Destination"
              className="flex-1 bg-transparent text-[12px] text-[#222] placeholder-[#bbb] outline-none"
              style={{ fontFamily: "'DM Mono', monospace" }}
            />
          </div>
        </div>

        {/* Mode chips */}
        <div className="flex flex-wrap gap-1.5">
          {modes.map((m) => (
            <button
              key={m.id}
              id={`mode-${m.id}`}
              onClick={() => setSelectedMode(m.id)}
              className={`smf-pill text-[11px] cursor-pointer transition-all duration-150 ${
                selectedMode === m.id
                  ? "bg-[#1D9E75] text-white border border-[#1D9E75]"
                  : "bg-[#f3f2ef] text-[#555] border border-[#e4e2db] hover:border-[#1D9E75] hover:text-[#1D9E75]"
              }`}
            >
              <span>{m.emoji}</span>
              {m.label}
            </button>
          ))}
        </div>

        {/* Result box */}
        <div className="bg-[#f7f6f3] rounded-[8px] border border-[#e4e2db] p-3">
          <div className="grid grid-cols-2 gap-2 mb-2">
            <div>
              <p className="font-mono-dm text-[9px] text-[#aaa] uppercase tracking-widest">Duration</p>
              <p className="text-[18px] font-bold text-[#111]" style={{ fontFamily: "'Syne', sans-serif" }}>18 min</p>
            </div>
            <div>
              <p className="font-mono-dm text-[9px] text-[#aaa] uppercase tracking-widest">Distance</p>
              <p className="text-[18px] font-bold text-[#111]" style={{ fontFamily: "'Syne', sans-serif" }}>4.2 km</p>
            </div>
          </div>
          <div className="flex items-center gap-2 mb-2">
            <p className="font-mono-dm text-[9px] text-[#aaa] uppercase tracking-widest">Crowd Level</p>
            <span className="smf-pill bg-[#fff4e0] text-[#c47b08] border border-[#fad98a] text-[10px] px-2">
              Medium
            </span>
          </div>
          <p className="font-mono-dm text-[10px] text-[#555] leading-relaxed">
            Via Park Rd → Oak Ave
          </p>
        </div>

        {/* CTA button */}
        <button
          id="plan-journey-btn"
          className="w-full bg-[#1D9E75] hover:bg-[#178a65] text-white text-[13px] font-semibold rounded-[8px] py-2.5 flex items-center justify-center gap-2 transition-all duration-150 active:scale-[0.98]"
          style={{ fontFamily: "'Syne', sans-serif" }}
        >
          Plan Journey
          <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
            <path d="M2.5 7H11.5M8 3.5L11.5 7L8 10.5" stroke="white" strokeWidth="1.5" strokeLinecap="round"/>
            <path d="M11 4L13 2" stroke="white" strokeWidth="1.5" strokeLinecap="round" opacity="0.6"/>
          </svg>
        </button>
      </div>
    </div>
  );
}
