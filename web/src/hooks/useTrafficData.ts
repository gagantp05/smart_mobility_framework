import { useState, useEffect, useCallback } from 'react'
import { trafficService } from '../services/trafficService'
import type { TrafficData, DashboardStats, ChartDataPoint } from '../types'

export function useTrafficData(autoRefresh = true, intervalMs = 30000) {
  const [trafficList, setTrafficList]   = useState<TrafficData[]>([])
  const [stats, setStats]               = useState<DashboardStats | null>(null)
  const [chartData, setChartData]       = useState<ChartDataPoint[]>([])
  const [isLoading, setIsLoading]       = useState(true)
  const [error, setError]               = useState<string | null>(null)

  const fetchAll = useCallback(async () => {
    try {
      setError(null)
      const [traffic, dashStats, chart] = await Promise.all([
        trafficService.getTrafficData({ limit: 20 }),
        trafficService.getDashboardStats(),
        trafficService.getChartData(24),
      ])
      setTrafficList(traffic)
      setStats(dashStats)
      setChartData(chart)
    } catch (err) {
      setError('Failed to fetch traffic data. Using offline mode.')
      // Provide mock data so the UI still renders
      setStats({ total_vehicles: 1248, active_incidents: 3, avg_congestion: 62, avg_speed: 38, vehicle_delta: 12, incident_delta: -1 })
    } finally {
      setIsLoading(false)
    }
  }, [])

  useEffect(() => {
    fetchAll()
    if (!autoRefresh) return
    const id = setInterval(fetchAll, intervalMs)
    return () => clearInterval(id)
  }, [fetchAll, autoRefresh, intervalMs])

  return { trafficList, stats, chartData, isLoading, error, refetch: fetchAll }
}
