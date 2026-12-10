import api from './api'
import type {
  ActiveIncidentMarker,
  AmbulanceRoute,
  GeoPoint,
  Hospital,
  SimulatedJam,
} from '../types'

export interface DispatchStartResponse {
  session_id: string
  route: AmbulanceRoute
  eta_minutes: number
  normal_car_eta_minutes: number | null
  status: string
  is_simulation: boolean
}

export const ambulanceService = {
  async searchHospitals(q: string = '', limit: number = 150): Promise<Hospital[]> {
    const res = await api.get<Hospital[]>('/ambulance/hospitals', {
      params: { q, limit },
    })
    return res.data
  },

  async nearestHospitals(lat: number, lng: number, n: number = 5): Promise<Hospital[]> {
    const res = await api.get<Hospital[]>('/ambulance/hospitals/nearest', {
      params: { lat, lng, n },
    })
    return res.data
  },

  async computeRoute(origin: GeoPoint, destination: GeoPoint) {
    const res = await api.post('/ambulance/route', { origin, destination })
    return res.data
  },

  async startSession(origin: GeoPoint, destination: GeoPoint): Promise<DispatchStartResponse> {
    const res = await api.post<DispatchStartResponse>('/ambulance/session/start', {
      origin,
      destination,
    })
    return res.data
  },

  async stopSession(sessionId: string) {
    const res = await api.post(`/ambulance/session/${sessionId}/stop`)
    return res.data
  },

  async createJam(
    lat: number,
    lng: number,
    severity: 'moderate' | 'heavy' | 'blocked',
    duration_s: number,
    report_as_incident: boolean
  ): Promise<{
    jam: SimulatedJam
    on_active_route: boolean
    rerouted_sessions: Array<{ session_id: string; event: unknown }>
    message: string
  }> {
    const res = await api.post('/ambulance/jams', {
      lat,
      lng,
      severity,
      duration_s,
      report_as_incident,
    })
    return res.data
  },

  async listJams(): Promise<SimulatedJam[]> {
    const res = await api.get<SimulatedJam[]>('/ambulance/jams')
    return res.data
  },

  async deleteJam(jamId: string) {
    const res = await api.delete(`/ambulance/jams/${jamId}`)
    return res.data
  },

  async clearAllJams() {
    const res = await api.delete('/ambulance/jams')
    return res.data
  },

  getLiveWsUrl(sessionId: string): string {
    const base = import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:8080/api'
    const wsBase = base.replace(/^http/, 'ws')
    const token = localStorage.getItem('access_token') ?? ''
    return `${wsBase}/ambulance/live/${sessionId}?token=${encodeURIComponent(token)}`
  },
}

export type { ActiveIncidentMarker }
