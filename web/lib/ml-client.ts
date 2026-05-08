// lib/ml-client.ts — Type-safe client for the Flask ML Engine

const ML_BASE = process.env.ML_ENGINE_URL ?? "http://localhost:5000";

// ── Shared Types ──────────────────────────────────────────────────────────────

export interface Detection {
  class:      string;
  confidence: number;
  bbox:       [number, number, number, number];
}

export interface TrafficDetectionResult {
  vehicle_count:    number;
  congestion_label: "low" | "moderate" | "high" | "critical";
  congestion_score: 1 | 2 | 3 | 4;
  detections:       Detection[];
  annotated_image:  string;   // base64 PNG
}

export interface DisruptionAlert {
  id:          string;
  text:        string;
  keyword:     "accident" | "delay" | "congestion" | "clear";
  severity:    number;
  author:      string;
  created_at:  string;
  coordinates: { lat: number; lon: number };
  source:      string;
}

export interface DisruptionFeedResult {
  query_lat:  number;
  query_lon:  number;
  radius_km:  number;
  total:      number;
  alerts:     DisruptionAlert[];
  summary: {
    max_severity:      number;
    dominant_keyword:  string;
    keyword_breakdown: Record<string, number>;
  };
}

// ── API Functions ──────────────────────────────────────────────────────────────

/**
 * POST an image buffer to the YOLOv8 detection endpoint.
 * Pass a Blob/File on the client side or a Buffer on the server side.
 */
export async function detectTraffic(
  imageBlob: Blob | Buffer,
  filename = "frame.jpg"
): Promise<TrafficDetectionResult> {
  const form = new FormData();
  const blob =
    imageBlob instanceof Blob
      ? imageBlob
      : new Blob([new Uint8Array(imageBlob)], { type: "image/jpeg" });

  form.append("image", blob, filename);

  const res = await fetch(`${ML_BASE}/api/detect`, {
    method: "POST",
    body:   form,
    // No Content-Type header — fetch sets multipart boundary automatically
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(`ML detection failed: ${err.error ?? res.statusText}`);
  }

  const json = await res.json();
  return json.data as TrafficDetectionResult;
}

/**
 * Fetch simulated disruption alerts for a geo-coordinate.
 */
export async function fetchDisruptions(
  lat: number,
  lon: number,
  options?: { radiusKm?: number; maxResults?: number; keywords?: string[] }
): Promise<DisruptionFeedResult> {
  const params = new URLSearchParams({
    lat:         String(lat),
    lon:         String(lon),
    radius_km:   String(options?.radiusKm   ?? 5),
    max_results: String(options?.maxResults ?? 10),
  });

  if (options?.keywords?.length) {
    params.set("keywords", options.keywords.join(","));
  }

  const res = await fetch(`${ML_BASE}/api/disruptions?${params}`, {
    next: { revalidate: 30 },  // ISR: refresh disruptions every 30 s
  });

  if (!res.ok) throw new Error(`Disruption feed failed: ${res.statusText}`);
  const json = await res.json();
  return json.data as DisruptionFeedResult;
}

/**
 * Lightweight combined snapshot — no image needed.
 */
export async function fetchSnapshot(lat: number, lon: number) {
  const res = await fetch(`${ML_BASE}/api/snapshot?lat=${lat}&lon=${lon}`, {
    next: { revalidate: 15 },
  });
  if (!res.ok) throw new Error(`Snapshot failed: ${res.statusText}`);
  return (await res.json()).data;
}