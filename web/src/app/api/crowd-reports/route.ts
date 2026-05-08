// api/crowd-reports/route.ts
// GET  → fetch active reports (optionally near a coordinate)
// POST → submit a new crowd report

import { NextRequest, NextResponse } from "next/server";
import { prisma }    from "@/lib/prisma";
import { IssueType } from "@prisma/client";

const SEVERITY_WEIGHT_MAP: Record<number, number> = {
  1: 1.2,   // minor — small penalty
  2: 1.5,
  3: 2.0,
  4: 3.5,
  5: 5.0,   // road closed — maximum avoidance weight
};

// ── GET ───────────────────────────────────────────────────────────────────────
export async function GET(req: NextRequest) {
  const sp     = new URL(req.url).searchParams;
  const status = sp.get("status") ?? "PENDING";
  const limit  = Math.min(Number(sp.get("limit") ?? 50), 200);

  const reports = await prisma.crowdReport.findMany({
    where:   { status: status as any },
    orderBy: { createdAt: "desc" },
    take:    limit,
  });

  return NextResponse.json({ success: true, data: reports });
}

// ── POST ──────────────────────────────────────────────────────────────────────
export async function POST(req: NextRequest) {
  const body = await req.json();

  const {
    sessionId,
    reporterName,
    issueType,
    description,
    severity = 2,
    lat,
    lon,
    roadName,
  } = body;

  // Basic validation
  if (!sessionId || !issueType || !lat || !lon || !description) {
    return NextResponse.json(
      { error: "sessionId, issueType, description, lat, lon are required" },
      { status: 400 }
    );
  }

  if (!Object.values(IssueType).includes(issueType as IssueType)) {
    return NextResponse.json({ error: "Invalid issueType" }, { status: 400 });
  }

  const clampedSeverity = Math.min(Math.max(Number(severity), 1), 5);
  const weightPenalty   = SEVERITY_WEIGHT_MAP[clampedSeverity] ?? 1.5;

  const report = await prisma.crowdReport.create({
    data: {
      sessionId,
      reporterName:  reporterName ?? null,
      issueType:     issueType as IssueType,
      description,
      severity:      clampedSeverity,
      lat:           Number(lat),
      lon:           Number(lon),
      roadName:      roadName ?? null,
      weightPenalty,
    },
  });

  return NextResponse.json({ success: true, data: report }, { status: 201 });
}