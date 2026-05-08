import NavBar         from "@/components/NavBar";
import Sidebar         from "@/components/Sidebar";
import StatCards       from "@/components/StatCards";
import TrafficMap      from "@/components/TrafficMap";
import DisruptionFeed  from "@/components/DisruptionFeed";
import DetectorGrid    from "@/components/DetectorGrid";
import JourneyPlanner  from "@/components/JourneyPlanner";
import CrowdHeatmap    from "@/components/CrowdHeatmap";
import SystemStack     from "@/components/SystemStack";

export default function DashboardPage() {
  return (
    <div className="min-h-screen bg-[#F7F6F3]">
      {/* ── Top nav (fixed, 56px) ───────────────────────────────────── */}
      <NavBar />

      {/* ── Sidebar (fixed, below nav) ──────────────────────────────── */}
      <Sidebar />

      {/*
        ── Main canvas
           Offset by sidebar (220px) + navbar (56px).
           On mobile: sidebar collapses to 56px, right panel stacks below.
      */}
      <div
        className="flex gap-0"
        style={{ paddingTop: "56px", paddingLeft: "220px" }}
        id="main-canvas"
      >
        {/* ── Centre: scrollable content ──────────────────────────── */}
        <main
          className="flex-1 min-w-0 overflow-y-auto h-[calc(100vh-56px)] px-4 py-4 flex flex-col gap-4"
          id="main-content"
        >
          {/* Section: Overview stats */}
          <section aria-labelledby="stats-heading">
            <h1
              id="stats-heading"
              className="font-mono-dm text-[10px] uppercase tracking-widest text-[#aaa] mb-2"
            >
              Live Overview
            </h1>
            <StatCards />
          </section>

          {/* Section: Traffic Map */}
          <section aria-labelledby="map-heading">
            <h2
              id="map-heading"
              className="font-mono-dm text-[10px] uppercase tracking-widest text-[#aaa] mb-2"
            >
              City Traffic
            </h2>
            <TrafficMap />
          </section>

          {/* Section: Detection */}
          <section aria-labelledby="detection-heading">
            <h2
              id="detection-heading"
              className="font-mono-dm text-[10px] uppercase tracking-widest text-[#aaa] mb-2"
            >
              Detection &amp; Disruptions
            </h2>
            <div className="grid grid-cols-2 gap-4 lg:grid-cols-1">
              <DetectorGrid />
              <DisruptionFeed />
            </div>
          </section>
        </main>

        {/* ── Right panel (fixed 280px) ───────────────────────────── */}
        <aside
          className="w-[280px] flex-shrink-0 border-l border-[#e4e2db] bg-[#F7F6F3] overflow-y-auto h-[calc(100vh-56px)] px-3 py-4 flex flex-col gap-4"
          id="right-panel"
          aria-label="Mobility and system panel"
        >
          {/* Section label */}
          <p className="font-mono-dm text-[10px] uppercase tracking-widest text-[#aaa] px-1">
            Mobility
          </p>
          <JourneyPlanner />

          <p className="font-mono-dm text-[10px] uppercase tracking-widest text-[#aaa] px-1 mt-1">
            Crowd Intelligence
          </p>
          <CrowdHeatmap />

          <p className="font-mono-dm text-[10px] uppercase tracking-widest text-[#aaa] px-1 mt-1">
            System
          </p>
          <SystemStack />
        </aside>
      </div>

      {/*
        ── Responsive overrides via inline style
           Below 768px: sidebar collapses (handled inside Sidebar via state),
           right panel moves below centre content.
           We use a style tag for the media queries since Tailwind v4 requires
           explicit config for custom breakpoint utilities.
      */}
      <style>{`
        @media (max-width: 1024px) {
          #main-canvas { padding-left: 56px; }
        }
        @media (max-width: 768px) {
          #main-canvas {
            flex-direction: column;
            padding-left: 0;
          }
          #main-content { height: auto; overflow-y: visible; }
          #right-panel {
            width: 100% !important;
            height: auto !important;
            border-left: none;
            border-top: 1px solid #e4e2db;
            overflow-y: visible;
          }
        }
      `}</style>
    </div>
  );
}