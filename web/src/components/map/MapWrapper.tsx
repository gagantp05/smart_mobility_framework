"use client";
import dynamic from "next/dynamic";
import { TrafficReading, CrowdReport } from "@/types";

// SSR disabled — Leaflet needs window/document
const TrafficMap = dynamic(
  () => import("./TrafficMap").then(m => m.TrafficMap),
  {
    ssr:     false,
    loading: () => (
      <div className="w-full h-full rounded-xl bg-slate-900/80 flex items-center justify-center">
        <div className="text-gray-400 text-sm animate-pulse">Loading map…</div>
      </div>
    ),
  }
);

interface Props {
  readings:     TrafficReading[];
  crowdReports: CrowdReport[];
}

export function MapWrapper({ readings, crowdReports }: Props) {
  return <TrafficMap readings={readings} crowdReports={crowdReports} />;
}