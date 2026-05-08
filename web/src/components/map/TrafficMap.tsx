// This file is loaded dynamically — no SSR
"use client";
import { useEffect, useRef } from "react";
import {
  MapContainer, TileLayer, CircleMarker,
  Popup, useMap
} from "react-leaflet";
import "leaflet/dist/leaflet.css";
import { TrafficReading, CrowdReport, CONGESTION_COLORS } from "@/types";

// Fix Leaflet's broken default icon paths in Next.js
import L from "leaflet";
delete (L.Icon.Default.prototype as any)._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: "/leaflet/marker-icon-2x.png",
  iconUrl:       "/leaflet/marker-icon.png",
  shadowUrl:     "/leaflet/marker-shadow.png",
});

interface Props {
  readings:     TrafficReading[];
  crowdReports: CrowdReport[];
  center?:      [number, number];
}

// Auto-pans map when latest reading changes
function AutoCenter({ readings }: { readings: TrafficReading[] }) {
  const map   = useMap();
  const first = readings[0];
  useEffect(() => {
    if (first) map.panTo([first.lat, first.lon], { animate: true });
  }, [first?.id]);
  return null;
}

export function TrafficMap({ readings, crowdReports, center = [12.9716, 77.5946] }: Props) {
  return (
    <MapContainer
      center={center}
      zoom={13}
      className="w-full h-full rounded-xl"
      style={{ background: "#0f172a" }}
    >
      {/* Dark OpenStreetMap tile — no API key needed */}
      <TileLayer
        url="https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png"
        attribution='&copy; <a href="https://carto.com/">CARTO</a>'
      />

      <AutoCenter readings={readings} />

      {/* ── Traffic congestion circles ── */}
      {readings.map((r) => (
        <CircleMarker
          key={r.id}
          center={[r.lat, r.lon]}
          radius={20 + r.congestionScore * 8}    // bigger = worse congestion
          pathOptions={{
            color:       CONGESTION_COLORS[r.congestionLabel],
            fillColor:   CONGESTION_COLORS[r.congestionLabel],
            fillOpacity: 0.35,
            weight:      2,
          }}
        >
          <Popup className="dark-popup">
            <div className="text-sm font-medium">{r.locationName}</div>
            <div className="text-xs text-gray-300 mt-1">
              {r.vehicleCount} vehicles — {r.congestionLabel} congestion
            </div>
            <div className="text-xs text-gray-400 mt-0.5">
              Score: {r.congestionScore}/4
            </div>
          </Popup>
        </CircleMarker>
      ))}

      {/* ── Crowd report markers ── */}
      {crowdReports.map((cr) => (
        <CircleMarker
          key={cr.id}
          center={[cr.lat, cr.lon]}
          radius={8}
          pathOptions={{
            color:       "#a78bfa",
            fillColor:   "#a78bfa",
            fillOpacity: 0.6,
            weight:      2,
            dashArray:   "4 2",   // dashed = user-reported (unverified)
          }}
        >
          <Popup>
            <div className="text-sm font-medium">{cr.issueType.replace(/_/g, " ")}</div>
            <div className="text-xs mt-1">{cr.description}</div>
            <div className="text-xs text-gray-400 mt-0.5">Severity: {cr.severity}/5</div>
          </Popup>
        </CircleMarker>
      ))}
    </MapContainer>
  );
}