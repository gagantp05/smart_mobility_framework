// ─── Shared TypeScript types ───────────────────────────────────
export interface User {
  id: number
  name: string
  email: string
  role: 'admin' | 'analyst' | 'viewer'
  created_at: string
}

export interface TrafficData {
  id: number
  location: string
  vehicle_count: number
  speed_avg: number
  congestion_level: 'low' | 'medium' | 'high'
  timestamp: string
}

export interface AnalyticsData {
  id: number
  period: string
  congestion_score: number
  flow_rate: number
  peak_hour: string
  timestamp: string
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

export interface DashboardStats {
  total_vehicles: number
  active_incidents: number
  avg_congestion: number
  avg_speed: number
  vehicle_delta: number
  incident_delta: number
}

export interface ChartDataPoint {
  time: string
  vehicles: number
  speed: number
  congestion: number
}

export interface AuthResponse {
  access_token: string
  token_type: string
  user: User
}
