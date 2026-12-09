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

export interface AuthResponse {
  access_token: string
  token_type: string
  user: User
}
