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

export interface AuthResponse {
  access_token: string
  token_type: string
  user: User
}
