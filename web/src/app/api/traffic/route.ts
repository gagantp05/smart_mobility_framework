// api/traffic/route.ts
// GET  → returns latest N traffic readings from DB
// POST → accepts an uploaded image, runs detection, persists to DB

import { NextRequest, NextResponse } from "next/server";
import { prisma }        from "@/lib/prisma";
import { detectTraffic } from "@/lib/ml-client";

// ── GET — latest readings ─────────────────────────────────────────────────────
export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const limit = Math.min(Number(searchParams.get("limit") ?? 20), 100);

  const records = await prisma.trafficData.findMany({
    orderBy: { createdAt: "desc" },
    take:    limit,
    include: { alerts: { orderBy: { severity: "desc" }, take: 3 } },
  });

  return NextResponse.json({ success: true, data: records });
}

// ── POST — detect + store ─────────────────────────────────────────────────────
export async function POST(req: NextRequest) {
  const form = await req.formData();

  const image        = form.get("image") as File | null;
  const locationName = (form.get("locationName") as string) ?? "Unknown";
  const lat          = parseFloat((form.get("lat") as string) ?? "12.9716");
  const lon          = parseFloat((form.get("lon") as string) ?? "77.5946");

  if (!image) {
    return NextResponse.json(
      { error: "image field is required" },
      { status: 400 }
    );
  }

  // 1. Run YOLOv8 inference via Flask
  const arrayBuf = await image.arrayBuffer();
  const buffer   = Buffer.from(arrayBuf);
  const mlResult = await detectTraffic(buffer, image.name);

  // 2. Persist to PostgreSQL
  const record = await prisma.trafficData.create({
    data: {
      locationName,
      lat,
      lon,
      vehicleCount:    mlResult.vehicle_count,
      congestionLabel: mlResult.congestion_label,
      congestionScore: mlResult.congestion_score,
      detectionsJson:  mlResult.detections,
    },
  });

  return NextResponse.json(
    { success: true, data: { id: record.id, ...mlResult } },
    { status: 201 }
  );
}