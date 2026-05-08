// weights.ts — Apply real-time penalties to graph edges

import { RoadGraph } from "./graph";

interface TrafficPenalty {
  lat:            number;
  lon:            number;
  congestionScore: number;   // 1–4 from YOLOv8
}

interface CrowdPenalty {
  lat:           number;
  lon:           number;
  weightPenalty: number;     // multiplier from CrowdReport model (1.0–5.0)
}

const CONGESTION_MULTIPLIERS: Record<number, number> = {
  1: 1.0,   // low      — no penalty
  2: 1.4,   // moderate — 40% slower
  3: 2.2,   // high     — 120% slower
  4: 4.0,   // critical — 300% slower (effectively avoid)
};

// Haversine distance in km
function haversine(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R    = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) *
    Math.cos((lat2 * Math.PI) / 180) *
    Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

/**
 * Mutates graph edge weights in-place based on:
 * 1. YOLOv8 congestion scores (traffic detection readings)
 * 2. Crowd-sourced report weight penalties
 *
 * Penalty is applied if the incident is within `radiusKm` of the edge midpoint.
 */
export function applyRealTimePenalties(
  graph:          RoadGraph,
  trafficData:    TrafficPenalty[],
  crowdReports:   CrowdPenalty[],
  radiusKm        = 0.5
): RoadGraph {
  for (const [fromId, edges] of graph.edges) {
    const fromNode = graph.nodes.get(fromId)!;

    for (const edge of edges) {
      const toNode = graph.nodes.get(edge.to)!;

      // Edge midpoint
      const midLat = (fromNode.lat + toNode.lat) / 2;
      const midLon = (fromNode.lon + toNode.lon) / 2;

      let penalty = 1.0;

      // 1. Apply traffic congestion penalty
      for (const td of trafficData) {
        const dist = haversine(midLat, midLon, td.lat, td.lon);
        if (dist <= radiusKm) {
          penalty *= CONGESTION_MULTIPLIERS[td.congestionScore] ?? 1.0;
        }
      }

      // 2. Apply crowd report penalty
      for (const cr of crowdReports) {
        const dist = haversine(midLat, midLon, cr.lat, cr.lon);
        if (dist <= radiusKm) {
          penalty *= cr.weightPenalty;
        }
      }

      edge.currentWeight = edge.baseWeight * penalty;
    }
  }

  return graph;
}
