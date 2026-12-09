import api from './api'

export interface TrafficMarker {
  id: string
  location_name: string
  latitude: number
  longitude: number
  congestion_level: 'low' | 'moderate' | 'heavy'
  vehicle_count: number
  speed_kmh: number
  congestion_percent: number
  timestamp: string
}

export interface IncidentMarker {
  id: string
  type: 'Accident' | 'Signal Failure' | 'Road Work' | string
  severity: 'low' | 'medium' | 'high'
  latitude: number
  longitude: number
  location_name: string
  description: string
  timestamp: string
  status: string
}

export interface HeatmapPoint {
  latitude: number
  longitude: number
  intensity: number
}

export interface Vehicle {
  id: string
  latitude: number
  longitude: number
  heading_degrees: number
  speed_kmh: number
  type: 'car' | 'bus' | 'truck'
}

export interface CongestionTrendPoint {
  time: string
  congestion: number
  speed: number
}

export interface WeatherPoint {
  location_name: string
  latitude: number
  longitude: number
  condition: 'clear' | 'rain' | 'fog'
  temperature_c: number
  timestamp: string
}

export interface EmergencyVehicle {
  id: string
  type: 'Ambulance' | 'Fire Truck' | 'Police' | string
  latitude: number
  longitude: number
  heading_degrees: number
  status: 'active' | 'standby' | string
  timestamp: string
}

export interface ParkingMarker {
  id: string
  location_name: string
  latitude: number
  longitude: number
  capacity: number
  occupied: number
  status: 'available' | 'full'
  timestamp: string
}

export interface ForecastPoint {
  timestamp: string
  minutes_ahead: number
  location_name: string
  model_used: string
  predicted_congestion_percent: number
  predicted_congestion_level: string
  confidence_percent: number
}

export interface AccidentRisk {
  location: string
  risk_score: number
  severity: string
  ai_warning: string
}

export interface SignalOptimization {
  junction: string
  predicted_load: number
  recommended_green_sec: number
  time_saved_est: number
}

export interface RouteRecommendation {
  route_name: string
  predicted_congestion_percent: number
  estimated_time_mins: number
  fuel_savings_percent: number
  ai_confidence_percent: number
  recommendation: string
}

export const mapService = {
  getTrafficMarkers: () => api.get<TrafficMarker[]>('/map/traffic-markers').then(r => r.data),
  getIncidents:      () => api.get<IncidentMarker[]>('/map/incidents').then(r => r.data),
  getHeatmap:        () => api.get<HeatmapPoint[]>('/map/heatmap').then(r => r.data),
  getVehicles:       () => api.get<Vehicle[]>('/map/vehicles').then(r => r.data),
  getCongestionTrend:() => api.get<CongestionTrendPoint[]>('/map/congestion-trend').then(r => r.data),
  getWeather:        () => api.get<WeatherPoint[]>('/map/weather').then(r => r.data),
  getEmergencyVehicles: () => api.get<EmergencyVehicle[]>('/map/emergency-vehicles').then(r => r.data),
  getParking:        () => api.get<ParkingMarker[]>('/map/parking').then(r => r.data),
  
  // AI Prediction Endpoints
  getCongestionForecast: (location: string = 'all') => api.get<ForecastPoint[]>(`/prediction/congestion-forecast?location=${location}`).then(r => r.data),
  getPredictiveHeatmap: (minutes_ahead: number = 30) => api.get<HeatmapPoint[]>(`/prediction/predictive-heatmap?minutes_ahead=${minutes_ahead}`).then(r => r.data),
  getAccidentRisk:   () => api.get<AccidentRisk[]>('/prediction/accident-risk').then(r => r.data),
  getSignalOptimization: () => api.get<SignalOptimization[]>('/prediction/signal-optimization').then(r => r.data),
  getRecommendRoute: (source: string = 'MG Road', destination: string = 'Silk Board') => api.get<RouteRecommendation[]>(`/prediction/recommend-route?source=${source}&destination=${destination}`).then(r => r.data),
  retrainModels:     () => api.post('/prediction/retrain').then(r => r.data),
}
