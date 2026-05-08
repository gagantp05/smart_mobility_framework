// api/route-plan/route.ts
// POST { startId, endId } → returns optimal route with real-time penalties applied

import { NextRequest, NextResponse } from "next/server";
import { prisma }               from "@/lib/prisma";
import { buildGraph }            from "@/lib/routing/graph";
import { applyRealTimePenalties } from "@/lib/routing/weights";
import { dijkstra }              from "@/lib/routing/dijkstra";

// ── Bangalore demo road graph ──────────────────────────────────────────────────
// In production: load from a PostGIS/OSM database
const DEMO_NODES = [
  { id: "silk_board",    lat: 12.9177, lon: 77.6228, name: "Silk Board Junction" },
  { id: "hsr",           lat: 12.9081, lon: 77.6476, name: "HSR Layout" },
  { id: "marathahalli",  lat: 12.9591, lon: 77.7009, name: "Marathahalli Bridge" },
  { id: "whitefield",    lat: 12.9698, lon: 77.7499, name: "Whitefield" },
  { id: "hebbal",        lat: 13.0353, lon: 77.5970, name: "Hebbal Flyover" },
  { id: "electronic_city", lat: 12.8399, lon: 77.6770, name: "Electronic City" },
  { id: "koramangala",   lat: 12.9352, lon: 77.6245, name: "Koramangala" },
  { id: "indiranagar",   lat: 12.9716, lon: 77.6412, name: "Indiranagar" },
];

const DEMO_EDGES = [
  { from: "silk_board",   to: "koramangala",    baseWeight: 4  },
  { from: "silk_board",   to: "electronic_city", baseWeight: 8 },
  { from: "koramangala",  to: "indiranagar",    baseWeight: 5  },
  { from: "indiranagar",  to: "marathahalli",   baseWeight: 7  },
  { from: "marathahalli", to: "whitefield",     baseWeight: 9  },
  { from: "indiranagar",  to: "hebbal",         baseWeight: 12 },
  { from: "hsr",          to: "silk_board",     baseWeight: 3  },
  { from: "hsr",          to: "electronic_city", baseWeight: 6 },
];

export async function POST(req: NextRequest) {
  const { startId, endId } = await req.json();

  if (!startId || !endId) {
    return NextResponse.json({ error: "startId and endId required" }, { status: 400 });
  }

  // 1. Fetch real-time traffic & crowd data from DB
  const [trafficData, crowdReports] = await Promise.all([
    prisma.trafficData.findMany({
      where:   { createdAt: { gte: new Date(Date.now() - 30 * 60_000) } },  // last 30 min
      orderBy: { createdAt: "desc" },
      take:    50,
    }),
    prisma.crowdReport.findMany({
      where:   { status: "PENDING" },
      orderBy: { createdAt: "desc" },
      take:    100,
    }),
  ]);

  // 2. Build graph and apply real-time penalties
  const graph = buildGraph(DEMO_NODES, DEMO_EDGES);
  applyRealTimePenalties(
    graph,
    trafficData.map(t => ({ lat: t.lat, lon: t.lon, congestionScore: t.congestionScore })),
    crowdReports.map(c => ({ lat: c.lat, lon: c.lon, weightPenalty: c.weightPenalty }))
  );

  // 3. Run Dijkstra
  const result = dijkstra(graph, startId, endId);

  if (!result) {
    return NextResponse.json({ error: "No route found between these nodes" }, { status: 404 });
  }

  return NextResponse.json({
    success: true,
    data: {
      ...result,
      path: result.path,   // Full node objects with lat/lon for map rendering
      penaltyPercent: Math.round((result.penaltyFactor - 1) * 100),
      slowdown: result.penaltyFactor > 1.5
        ? "significant"
        : result.penaltyFactor > 1.1
        ? "moderate"
        : "none",
    },
  });
}