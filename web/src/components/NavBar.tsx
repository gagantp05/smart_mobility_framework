"use client";

export default function NavBar() {
  return (
    <header className="fixed top-0 left-0 right-0 z-50 h-14 bg-white border-b border-[#e4e2db] flex items-center justify-between px-5"
      style={{ boxShadow: "0 1px 0 rgba(0,0,0,0.04)" }}>

      {/* ── Left: Logo + Title ── */}
      <div className="flex items-center gap-3">
        <div className="w-8 h-8 rounded-[8px] bg-[#1D9E75] flex items-center justify-center shadow-sm">
          <svg width="18" height="18" viewBox="0 0 18 18" fill="none" xmlns="http://www.w3.org/2000/svg">
            <path d="M3 9L7.5 4.5L12 9L16 5.5" stroke="white" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"/>
            <path d="M3 13.5L7.5 9L12 13.5" stroke="white" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" opacity="0.6"/>
          </svg>
        </div>
        <div>
          <span className="text-[15px] font-bold tracking-tight text-[#111]" style={{ fontFamily: "'Syne', sans-serif" }}>
            Smart Mobility Framework
          </span>
        </div>
      </div>

      {/* ── Right: Pills ── */}
      <div className="flex items-center gap-2">
        {/* Live pill */}
        <span className="smf-pill bg-[#e8f7f2] text-[#1D9E75] border border-[#bce8d8]">
          <span
            className="animate-pulse-live inline-block w-[6px] h-[6px] rounded-full bg-[#1D9E75]"
            aria-hidden="true"
          />
          Live
        </span>

        {/* Version badge */}
        <span className="smf-pill bg-[#f3f2ef] text-[#555] border border-[#e4e2db]">
          v2.4.1
        </span>

        {/* Tech stack pills */}
        <span className="smf-pill bg-[#fff8ed] text-[#b86b0a] border border-[#f5dba0]">
          YOLOv8
        </span>
        <span className="smf-pill bg-[#f0f4ff] text-[#2955c8] border border-[#c5d4fb]">
          Next.js 14
        </span>
      </div>
    </header>
  );
}
