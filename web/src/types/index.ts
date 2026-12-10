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

export interface AmbulanceNode {
  id: string
  name: string
  lat: number
  lng: number
}

export interface AmbulanceSegment {
  from: string
  to: string
  from_coord: [number, number]
  to_coord: [number, number]
  distance: number
  time: number
  speed: number
  congestion: string
  reason?: string | null
}

export interface AmbulanceRoute {
  nodes: string[]
  segments: AmbulanceSegment[]
  total_distance_km: number
  total_time_min: number
  geojson: {
    type: string
    geometry: {
      type: string
      coordinates: number[][]
    }
    properties: Record<string, unknown>
  }
}

export interface RerouteEvent {
  time: string
  reason: string
  from_node: string
  old_eta_min: number
  new_eta_min: number
  time_saved_min: number
  old_nodes: string[]
  new_nodes: string[]
}

export interface SimulatedJam {
  id: string
  edge_key: [string, string]
  location: string
  lat: number
  lng: number
  severity: string
  is_simulation: boolean
}

export interface ActiveIncidentMarker {
  id: number
  type: string
  severity: string
  location: string
  node?: string | null
  status: string
  is_simulation: boolean
}

export interface AuthResponse {
  access_token: string
  token_type: string
  user: User
}
