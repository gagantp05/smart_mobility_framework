import api from './api'

export interface Waypoint { lat: number; lng: number }

export interface RouteSuggestion {
  route_id: string
  label: 'Shortest' | 'Fastest' | 'Least Congestion'
  distance_km: number
  eta_minutes: number
  fuel_litres: number
  co2_grams: number
  risk_level: 'low' | 'medium' | 'high'
  waypoints: Waypoint[]
  congestion_segments: string[]
  congestion_data_stale: boolean
  is_recommended: boolean
}

export interface PublicTransportOption {
  mode: 'Bus' | 'Metro'
  line_name: string
  departure_time: string
  arrival_time: string
  fare_inr: number
  stops: string[]
}

export interface CongestionStatus {
  route_id: string
  congestion_segments: string[]
  has_heavy: boolean
  timestamp: string
}

export interface ForecastPoint {
  timestamp: string
  location_name: string
  predicted_congestion_percent: number
  predicted_congestion_level: string
  confidence_percent: number
}

export const routeService = {
  planRoute: (source: string, destination: string) =>
    api.post<RouteSuggestion[]>('/routes/plan', { source, destination }).then(r => r.data),

  getRouteCongestion: (routeId: string) =>
    api.get<CongestionStatus>(`/routes/${routeId}/congestion`).then(r => r.data),

  getPublicTransport: (source: string, destination: string) =>
    api.get<PublicTransportOption[]>('/routes/public-transport', {
      params: { source, destination },
    }).then(r => r.data),

  getCongestionForecast: (location = 'Silk Board') =>
    api.get<ForecastPoint[]>('/prediction/congestion-forecast', {
      params: { location },
    }).then(r => r.data),
}
