// All shared types used across the frontend

export type CongestionLabel = "low" | "moderate" | "high" | "critical";

export interface TrafficReading {
  id:              string;
  createdAt:       string;
  locationName:    string;
  lat:             number;
  lon:             number;
  vehicleCount:    number;
  congestionLabel: CongestionLabel;
  congestionScore: 1 | 2 | 3 | 4;
  alerts:          Alert[];
}

export interface Alert {
  id:         string;
  createdAt:  string;
  keyword:    "accident" | "delay" | "congestion" | "clear";
  severity:   number;   // 0–4
  message:    string;
  lat:        number;
  lon:        number;
}

export interface CrowdReport {
  id:            string;
  createdAt:     string;
  issueType:     IssueType;
  description:   string;
  severity:      number;
  lat:           number;
  lon:           number;
  roadName?:     string;
  status:        "PENDING" | "VERIFIED" | "RESOLVED" | "DISMISSED";
  weightPenalty: number;
}

export type IssueType =
  | "ACCIDENT" | "FLOODING" | "ROAD_CLOSURE"
  | "POTHOLE"  | "CONSTRUCTION" | "SIGNAL_FAILURE" | "OTHER";

// Congestion score → Tailwind color class mapping
export const CONGESTION_COLORS: Record<CongestionLabel, string> = {
  low:      "#22c55e",   // green-500
  moderate: "#f59e0b",   // amber-500
  high:     "#ef4444",   // red-500
  critical: "#7f1d1d",   // red-950
};

export const SEVERITY_COLORS: Record<number, string> = {
  0: "#22c55e",
  1: "#84cc16",
  2: "#f59e0b",
  3: "#f97316",
  4: "#ef4444",
};