import api from './api'
import type { TrafficData, DashboardStats, ChartDataPoint } from '../types'

export const trafficService = {
  /**
   * Get paginated traffic data list
   */
  async getTrafficData(params?: { limit?: number; offset?: number; location?: string }) {
    const res = await api.get<TrafficData[]>('/traffic', { params })
    return res.data
  },

  /**
   * Get dashboard summary statistics
   */
  async getDashboardStats(): Promise<DashboardStats> {
    const res = await api.get<DashboardStats>('/traffic/stats')
    return res.data
  },

  /**
   * Get time-series chart data for the last N hours
   */
  async getChartData(hours: number = 24): Promise<ChartDataPoint[]> {
    const res = await api.get<ChartDataPoint[]>('/traffic/chart', { params: { hours } })
    return res.data
  },

  /**
   * Submit a new traffic data reading
   */
  async submitTrafficData(data: Partial<TrafficData>) {
    const res = await api.post<TrafficData>('/traffic', data)
    return res.data
  },
}
