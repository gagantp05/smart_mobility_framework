import api from './api'
import type { Incident } from '../types'

export const incidentService = {
  async getIncidents(params?: { status?: string; severity?: string; limit?: number }) {
    const res = await api.get<Incident[]>('/incidents', { params })
    return res.data
  },

  async createIncident(data: Partial<Incident>) {
    const res = await api.post<Incident>('/incidents', data)
    return res.data
  },

  async updateIncident(id: number, data: Partial<Incident>) {
    const res = await api.put<Incident>(`/incidents/${id}`, data)
    return res.data
  },
}
