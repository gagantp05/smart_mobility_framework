// api/alerts/route.ts
// GET  → fetch alerts from DB (with optional filters)
// POST → pull from Flask disruption feed, deduplicate, persist

import { NextRequest, NextResponse } from "next/server";
import { prisma }            from "@/lib/prisma";
import { fetchDisruptions }  from "@/lib/ml-client";

// ── GET ───────────────────────────────────────────────────────────────────────
export async function GET(req: NextRequest) {
  const sp       = new URL(req.url).searchParams;
  const minSev   = Number(sp.get("minSeverity") ?? 0);
  const keyword  = sp.get("keyword") ?? undefined;
  const limit    = Math.min(Number(sp.get("limit") ?? 50), 200);

  const alerts = await prisma.alert.findMany({
    where: {
      severity: { gte: minSev },
      ...(keyword ? { keyword } : {}),
    },
    orderBy: { createdAt: "desc" },
    take:    limit,
  });

  return NextResponse.json({ success: true, data: alerts });
}

// ── POST — sync from Flask feed ───────────────────────────────────────────────
export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({}));
  const lat  = body.lat  ?? 12.9716;
  const lon  = body.lon  ?? 77.5946;

  const feed = await fetchDisruptions(lat, lon, {
    maxResults: 15,
    keywords:   ["accident", "delay", "congestion"],
  });

  // Upsert by externalId to avoid duplicates on repeated polls
  const upserted = await Promise.all(
    feed.alerts.map((alert) =>
      prisma.alert.upsert({
        where:  { externalId: alert.id },
        update: { severity: alert.severity },  // update severity if re-reported
        create: {
          externalId: alert.id,
          keyword:    alert.keyword,
          severity:   alert.severity,
          message:    alert.text,
          source:     alert.source,
          lat:        alert.coordinates.lat,
          lon:        alert.coordinates.lon,
        },
      })
    )
  );

  return NextResponse.json(
    { success: true, synced: upserted.length, summary: feed.summary },
    { status: 201 }
  );
}