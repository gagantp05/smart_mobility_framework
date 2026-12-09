import api from './api'

export interface GeoResult {
  id: string
  name: string
  lat: number
  lng: number
}

export interface RouteSegment {
  from: string
  to: string
  from_coord: [number, number]
  to_coord: [number, number]
  distance: number
  time: number
  speed: number
  congestion: 'low' | 'moderate' | 'heavy'
}

export interface AI_Route {
  route_id: string
  label: string
  distance_km: number
  eta_minutes: number
  fuel_litres: number
  co2_grams: number
  congestion_percent: number
  confidence: number
  is_recommended: boolean
  nodes: string[]
  segments: RouteSegment[]
  risk_level: 'low' | 'medium' | 'high'
}

// Fetch predefined smart city nodes from backend
export async function getNodes(): Promise<GeoResult[]> {
  try {
    const res = await api.get('/routes/nodes')
    return res.data
  } catch (error) {
    console.error('Failed to fetch nodes:', error)
    return []
  }
}

export async function getAIRoutes(source: string, destination: string, algorithm: 'astar' | 'dijkstra'): Promise<AI_Route[]> {
  const res = await api.post('/routes/plan', {
    source,
    destination,
    algorithm
  })
  return res.data
}

export async function checkRouteCongestion(routeId: string): Promise<{ status: string, message?: string }> {
  const res = await api.get(`/routes/${routeId}/congestion`)
  return res.data
}
