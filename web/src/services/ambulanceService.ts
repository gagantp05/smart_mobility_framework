import api from './api'
import type { AmbulanceNode, AmbulanceRoute, ActiveIncidentMarker, SimulatedJam } from '../types'

export interface DispatchStartResponse {
  session_id: string
  route: AmbulanceRoute
  eta_minutes: number
  normal_car_eta_minutes: number | null
  status: string
  is_simulation: boolean
}

export const ambulanceService = {
  async getNodes(): Promise<AmbulanceNode[]> {
    const res = await api.get<AmbulanceNode[]>('/ambulance/nodes')
    return res.data
  },

  async computeRoute(origin: string, destination: string) {
    const res = await api.post('/ambulance/route', { origin, destination })
    return res.data
  },

  async startSession(origin: string, destination: string): Promise<DispatchStartResponse> {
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

  async simulateJam(
    edgeOrLocation: string,
    severity: 'low' | 'medium' | 'high' | 'critical' = 'critical',
    duration: number = 120,
    alsoReportIncident: boolean = false
  ): Promise<{ jam: SimulatedJam; is_simulation: boolean }> {
    const res = await api.post('/ambulance/simulate/jam', {
      edge_or_location: edgeOrLocation,
      severity,
      duration,
      also_report_incident: alsoReportIncident,
    })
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
