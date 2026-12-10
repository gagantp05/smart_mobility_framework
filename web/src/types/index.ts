// ─── Shared TypeScript types ───────────────────────────────────
export interface User {
  id: number
  name: string
  email: string
  role: 'admin' | 'analyst' | 'viewer'
  created_at: string
}

export interface Incident {
  id: number
  type: string
  severity: 'low' | 'medium' | 'high' | 'critical'
  location: string
  description: string
  status: 'open' | 'resolved' | 'investigating'
  timestamp: string
}

export interface DetectionLog {
  id: number
  image_path: string
  vehicle_count: number
  vehicle_types: Record<string, number>
  confidence: number
  processing_time_ms: number
  timestamp: string
}

export interface DetectionItem {
  class: string
  confidence: number
  bbox: number[]
}

export interface DetectionResult {
  id: number
  image_path: string
  timestamp: string
  total_vehicles: number
  class_counts: {
    car: number
    bike: number
    bus: number
    truck: number
  }
  avg_confidence: number
  inference_time_ms: number
  model_name: string
  imgsz: number
  annotated_image: string
  detections: DetectionItem[]
}

export interface LiveClassCounts {
  car: number
  bike: number
  bus: number
  truck: number
}

export interface LiveMetrics {
  current_in_frame: number
  current_class_counts: LiveClassCounts
  unique_total: number
  unique_class_counts: LiveClassCounts
  line_crossings: {
    in: number
    out: number
    total: number
  }
  fps: number
  inference_time_ms: number
  device: string
  model_name: string
  tracker: string
}

export interface VideoSummary {
  unique_total: number
  class_counts: LiveClassCounts
  line_crossings: {
    in: number
    out: number
    total: number
  }
  duration: number
  avg_fps: number
}

export interface GeoPoint {
  lat: number
  lng: number
  name?: string
}

export interface Hospital {
  id: string
  name: string
  lat: number
  lng: number
  address: string
  distance_km?: number
  eta_minutes?: number
}

export interface AmbulanceSegment {
  from_node: number
  to_node: number
  key: number
  road_name: string
  length_m: number
  time_s: number
  speed_kmh: number
  coords: [number, number][]
}

export interface AmbulanceRoute {
  nodes: number[]
  segments: AmbulanceSegment[]
  geometry: [number, number][]
  total_distance_km: number
  total_time_min: number
}

export interface RerouteEvent {
  time: string
  reason: string
  from_node: number
  old_eta_min: number
  new_eta_min: number
  time_saved_min: number
}

export interface SimulatedJam {
  id: string
  edge_uv: [number, number]
  road_name: string
  coords: [number, number][]
  lat: number
  lng: number
  severity: 'moderate' | 'heavy' | 'blocked'
  duration_s: number
  is_simulation: boolean
}

export interface ActiveIncidentMarker {
  id: number
  type: string
  severity: string
  location: string
  lat: number
  lng: number
  is_simulation: boolean
}

export interface AuthResponse {
  access_token: string
  token_type: string
  user: User
}
