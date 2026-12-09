import React, { useEffect, useRef, useState, useCallback, useMemo } from 'react'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import 'leaflet.markercluster/dist/MarkerCluster.css'
import 'leaflet.markercluster/dist/MarkerCluster.Default.css'
import { MapContainer, TileLayer, Marker, Popup, Polyline, CircleMarker, useMap } from 'react-leaflet'
import MarkerClusterGroup from 'react-leaflet-cluster'
import 'leaflet.heat'
import {
  MapPin, Layers, Search, Maximize2, Minimize2,
  Navigation, Pencil, Trash2, ChevronLeft, ChevronRight,
  Wifi, WifiOff, Activity, Zap, Truck, ParkingCircle, AlertTriangle, Target
} from 'lucide-react'
import toast from 'react-hot-toast'
import {
  AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer
} from 'recharts'
import { mapService, TrafficMarker, IncidentMarker, Vehicle, ParkingMarker, EmergencyVehicle, ForecastPoint, AccidentRisk } from '../services/mapService'

// Fix Leaflet default icon paths broken by Vite bundling
delete (L.Icon.Default.prototype as unknown as Record<string, unknown>)._getIconUrl
L.Icon.Default.mergeOptions({
  iconRetinaUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png',
  iconUrl:       'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png',
  shadowUrl:     'https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png',
})

const BENGALURU = { lat: 12.9716, lng: 77.5946 }

const MOCK_LOCATIONS: Record<string, { lat: number; lng: number }> = {
  'Silk Board':      { lat: 12.9172, lng: 77.6228 },
  'Hebbal':          { lat: 13.0358, lng: 77.5970 },
  'MG Road':         { lat: 12.9756, lng: 77.6097 },
  'Electronic City': { lat: 12.8399, lng: 77.6770 },
  'Whitefield':      { lat: 12.9698, lng: 77.7499 },
  'KR Puram':        { lat: 13.0050, lng: 77.6960 },
}

const FLOW_ROUTES = [
  [MOCK_LOCATIONS['Silk Board'], MOCK_LOCATIONS['MG Road']],
  [MOCK_LOCATIONS['MG Road'], MOCK_LOCATIONS['Hebbal']],
  [MOCK_LOCATIONS['Hebbal'], MOCK_LOCATIONS['KR Puram']],
  [MOCK_LOCATIONS['KR Puram'], MOCK_LOCATIONS['Whitefield']],
  [MOCK_LOCATIONS['Electronic City'], MOCK_LOCATIONS['Silk Board']],
]

const CONGESTION_COLOR: Record<string, string> = {
  low:      '#22c55e',
  moderate: '#eab308',
  heavy:    '#ef4444',
}

function congestionColor(level: string) { return CONGESTION_COLOR[level] ?? '#94a3b8' }

function legendDotClass(color: string) {
  return color === '#22c55e' ? 'bg-emerald-500' : color === '#eab308' ? 'bg-yellow-500' : 'bg-red-500'
}

function filterToggleClass(color: string) {
  return color === '#22c55e'
    ? 'text-emerald-500 border-emerald-500 bg-emerald-500/20'
    : color === '#f59e0b'
      ? 'text-yellow-500 border-yellow-500 bg-yellow-500/20'
      : color === '#ef4444'
        ? 'text-red-500 border-red-500 bg-red-500/20'
        : color === '#8b5cf6'
          ? 'text-purple-500 border-purple-500 bg-purple-500/20'
          : color === '#06b6d4'
            ? 'text-cyan-500 border-cyan-500 bg-cyan-500/20'
            : 'text-sky-500 border-sky-500 bg-sky-500/20'
}

function incidentIcon(type: string, isSevere: boolean) {
  const emoji = type === 'Accident' ? '⚠️' : type === 'Signal Failure' ? '🚦' : type === 'Road Work' ? '🚧' : 'ℹ️'
  const effectClass = isSevere ? 'emergency-flash' : 'pulse-glow-marker'
  return L.divIcon({
    html: `<div class="${effectClass}" style="font-size:24px;line-height:1;filter:drop-shadow(0 0 6px rgba(255,255,255,0.3))">${emoji}</div>`,
    className: '',
    iconSize: [28, 28],
    iconAnchor: [14, 14],
  })
}

function vehicleIcon(type: string, heading: number) {
  const emoji = type === 'bus' ? '🚌' : type === 'truck' ? '🚛' : '🚗'
  return L.divIcon({
    html: `<div style="font-size:18px;transform:rotate(${heading}deg);line-height:1;filter:drop-shadow(0 0 3px rgba(0,0,0,0.8))">${emoji}</div>`,
    className: '',
    iconSize: [20, 20],
    iconAnchor: [10, 10],
  })
}

function emergencyIcon(type: string, heading: number) {
  const emoji = type === 'Fire Truck' ? '🚒' : type === 'Police' ? '🚓' : '🚑'
  return L.divIcon({
    html: `<div class="emergency-flash" style="font-size:22px;transform:rotate(${heading}deg);line-height:1;">${emoji}</div>`,
    className: '',
    iconSize: [24, 24],
    iconAnchor: [12, 12]
  })
}

function parkingIcon(status: string, occupied: number, capacity: number) {
  const color = status === 'available' ? '#22c55e' : '#ef4444'
  const percentage = Math.round((occupied / capacity) * 100)
  return L.divIcon({
    html: `
      <div style="background-color: ${color}dd; border: 2px solid #0f172a; border-radius: 50%; width: 24px; height: 24px; display: flex; align-items: center; justify-content: center; color: white; font-weight: 900; font-size: 11px; box-shadow: 0 0 10px ${color};">
        P
      </div>
    `,
    className: '',
    iconSize: [28, 28],
    iconAnchor: [14, 14]
  })
}

// Map Controller for Search & My Location flyTo
function MapController({ center, zoom }: { center: [number, number] | null; zoom: number }) {
  const map = useMap()
  useEffect(() => {
    if (center) map.flyTo(center, zoom, { duration: 1.5 })
  }, [center, zoom, map])
  return null
}

// Heatmap Layer using leaflet.heat
function HeatmapLayer({ data }: { data: { latitude: number; longitude: number; intensity: number }[] }) {
  const map = useMap()
  useEffect(() => {
    if (!data || data.length === 0) return
    const points = data.map(p => [p.latitude, p.longitude, p.intensity])
    // @ts-ignore
    const heat = L.heatLayer(points, {
      radius: 20,
      blur: 15,
      maxZoom: 15,
      gradient: { 0.4: 'green', 0.65: 'yellow', 1.0: 'red' }
    }).addTo(map)
    return () => { map.removeLayer(heat) }
  }, [map, data])
  return null
}

// Draw mode events handler
function DrawModeEvents({ drawMode, onAddPoint }: { drawMode: boolean; onAddPoint: (latlng: L.LatLng) => void }) {
  const map = useMap()
  useEffect(() => {
    if (!drawMode) return
    const onClick = (e: L.LeafletMouseEvent) => {
      onAddPoint(e.latlng)
    }
    map.on('click', onClick)
    map.getContainer().style.cursor = 'crosshair'
    return () => {
      map.off('click', onClick)
      map.getContainer().style.cursor = ''
    }
  }, [map, drawMode, onAddPoint])
  return null
}

export default function LiveMapPage() {
  const containerRef= useRef<HTMLDivElement>(null)

  // State
  const [filters, setFilters] = useState(() => {
    try {
      const saved = sessionStorage.getItem('map_filters')
      return saved ? JSON.parse(saved) : { traffic: true, incidents: true, heatmap: false, vehicles: true, emergency: true, parking: true, flow: true, predict: false }
    } catch { return { traffic: true, incidents: true, heatmap: false, vehicles: true, emergency: true, parking: true, flow: true, predict: false } }
  })
  const [predictMins, setPredictMins]     = useState(10)
  const [forecastData, setForecastData]   = useState<ForecastPoint[]>([])
  const [isFullscreen, setIsFullscreen]   = useState(false)
  const [panelOpen, setPanelOpen]         = useState(true)
  const [drawMode, setDrawMode]           = useState(false)
  const [drawPoints, setDrawPoints]       = useState<L.LatLng[]>([])
  
  const [searchQuery, setSearchQuery]     = useState('')
  const [searchError, setSearchError]     = useState('')
  const [flyToCenter, setFlyToCenter]     = useState<[number, number] | null>(null)

  const [wsConnected, setWsConnected]     = useState(false)
  const [trendData, setTrendData]         = useState<{ time: string; congestion: number }[]>([])
  const [stats, setStats]                 = useState({ incidents: 0, avgCongestion: 0, topLocation: '—', avgSpeed: 0 })
  
  const [trafficMarkers, setTrafficMarkers] = useState<TrafficMarker[]>([])
  const [incidentMarkers, setIncidentMarkers] = useState<IncidentMarker[]>([])
  const [vehicles, setVehicles] = useState<Vehicle[]>([])
  const [emergencyVehicles, setEmergencyVehicles] = useState<EmergencyVehicle[]>([])
  const [parkingMarkers, setParkingMarkers] = useState<ParkingMarker[]>([])
  const [heatmapData, setHeatmapData] = useState<{ latitude: number; longitude: number; intensity: number }[]>([])
  const [accidentRisks, setAccidentRisks] = useState<AccidentRisk[]>([])

  // Derived Values
  const drawDistance = useMemo(() => {
    let dist = 0
    for (let i = 0; i < drawPoints.length - 1; i++) {
      dist += drawPoints[i].distanceTo(drawPoints[i + 1])
    }
    return dist / 1000
  }, [drawPoints])

  const mapTilerKey = import.meta.env.VITE_MAPTILER_API_KEY
  const tileUrl = mapTilerKey 
    ? `https://api.maptiler.com/maps/dataviz-dark/256/{z}/{x}/{y}.png?key=${mapTilerKey}`
    : 'https://tile.openstreetmap.org/{z}/{x}/{y}.png'

  // Persist filters
  useEffect(() => {
    sessionStorage.setItem('map_filters', JSON.stringify(filters))
  }, [filters])

  // Data Fetchers
  const fetchData = useCallback(async () => {
    try {
      if (document.visibilityState !== 'visible') return
      
      const [traf, inc, veh, ev, park] = await Promise.all([
        mapService.getTrafficMarkers(),
        mapService.getIncidents(),
        mapService.getVehicles(),
        mapService.getEmergencyVehicles(),
        mapService.getParking()
      ])
      
      setTrafficMarkers(traf)
      setIncidentMarkers(inc)
      setVehicles(veh)
      setEmergencyVehicles(ev)
      setParkingMarkers(park)
      
      const avgCong = traf.length ? Math.round(traf.reduce((s, m) => s + m.congestion_percent, 0) / traf.length) : 0
      const avgSpd  = traf.length ? Math.round(traf.reduce((s, m) => s + m.speed_kmh, 0) / traf.length) : 0
      const top     = traf.sort((a, b) => b.congestion_percent - a.congestion_percent)[0]?.location_name ?? '—'
      setStats(s => ({ ...s, avgCongestion: avgCong, avgSpeed: avgSpd, topLocation: top, incidents: inc.length }))
      
      if (filters.heatmap && filters.predict) {
        const heat = await mapService.getPredictiveHeatmap(predictMins)
        setHeatmapData(heat)
      } else if (filters.heatmap) {
        const heat = await mapService.getHeatmap()
        setHeatmapData(heat)
      }

      if (filters.predict) {
        const forecasts = await mapService.getCongestionForecast('all')
        setForecastData(forecasts)
        const risks = await mapService.getAccidentRisk()
        setAccidentRisks(risks)
      }
    } catch { /* ignore */ }
  }, [filters.heatmap, filters.predict, predictMins])

  const fetchTrend = useCallback(async () => {
    try {
      const data = await mapService.getCongestionTrend()
      setTrendData(data.map(d => ({ time: d.time, congestion: d.congestion })))
    } catch { /* ignore */ }
  }, [])

  // Polling loop
  useEffect(() => {
    fetchData(); fetchTrend()
    // Rapid polling for smooth 1-second interval updates to drive animations
    const id = setInterval(fetchData, 2000)
    const trendId = setInterval(fetchTrend, 30000)
    return () => { clearInterval(id); clearInterval(trendId) }
  }, [fetchData, fetchTrend])

  // WebSocket
  useEffect(() => {
    const wsUrl = (import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:8080/api')
      .replace('http', 'ws').replace('/api', '') + '/api/map/ws'
    let ws: WebSocket
    let retries = 0
    const connect = () => {
      try {
        ws = new WebSocket(wsUrl)
        ws.onopen  = () => { setWsConnected(true); retries = 0 }
        ws.onclose = () => {
          setWsConnected(false)
          if (retries < 5) { retries++; setTimeout(connect, 3000) }
        }
        ws.onerror = () => ws.close()
        ws.onmessage = (e) => {
          try {
            const msg = JSON.parse(e.data)
            if (msg.type === 'traffic_update') fetchData()
          } catch { /* ignore */ }
        }
      } catch { /* ignore */ }
    }
    connect()
    return () => { try { ws?.close() } catch { /* ignore */ } }
  }, [fetchData])

  // Search
  const handleSearch = () => {
    setSearchError('')
    const match = Object.entries(MOCK_LOCATIONS).find(
      ([name]) => name.toLowerCase().includes(searchQuery.toLowerCase())
    )
    if (!match) { setSearchError('Location not found'); return }
    setFlyToCenter([match[1].lat, match[1].lng])
  }

  // My Location
  const handleMyLocation = () => {
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const { latitude, longitude } = pos.coords
        setFlyToCenter([latitude, longitude])
      },
      (err) => {
        if (err.code === 1) toast.error('Location access denied.', { duration: 5000 })
        else toast.error('Unable to determine your location.', { duration: 5000 })
      },
      { timeout: 10000 }
    )
  }

  const toggleFullscreen = () => {
    if (!isFullscreen) containerRef.current?.requestFullscreen?.()
    else document.exitFullscreen?.()
    setIsFullscreen(f => !f)
  }

  const toggleFilter = (key: keyof typeof filters) => {
    setFilters((f: typeof filters) => ({ ...f, [key]: !f[key] }))
  }

  const handleAddPoint = useCallback((latlng: L.LatLng) => {
    setDrawPoints(pts => {
      if (pts.length >= 20) return pts
      return [...pts, latlng]
    })
  }, [])

  return (
    <div ref={containerRef} className="flex h-full gap-4 relative min-h-[600px] animate-fade-in bg-dark-900 p-2 sm:p-0">
      {/* ── Map container ── */}
      <div className="flex-1 flex flex-col gap-2 min-w-0 relative">
        {/* Toolbar Overlay (Floating) */}
        <div className="absolute top-4 left-4 right-4 z-[1000] flex flex-wrap items-center gap-2">
          {/* Search */}
          <div className="glass-card shadow-lg p-2 rounded-xl flex items-center gap-1 flex-1 min-w-[200px] max-w-sm">
            <div className="relative flex-1">
              <input
                type="text"
                value={searchQuery}
                onChange={e => { setSearchQuery(e.target.value); setSearchError('') }}
                onKeyDown={e => e.key === 'Enter' && handleSearch()}
                placeholder="Search smart city..."
                className="w-full bg-dark-800/80 border border-dark-400 rounded-lg pl-3 pr-8 py-2 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-primary-500 transition-colors"
              />
              <button type="button" onClick={handleSearch} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-primary-400">
                <Search className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Filters & Actions */}
          <div className="glass-card shadow-lg p-2 rounded-xl flex items-center gap-2 flex-wrap ml-auto">
            {([
              ['traffic',   'Traffic',   '#22c55e'],
              ['incidents', 'Incidents', '#f59e0b'],
              ['vehicles',  'Vehicles',  '#3b82f6'],
              ['emergency', 'Emergency', '#ef4444'],
              ['parking',   'Parking',   '#06b6d4'],
              ['flow',      'Live Flow', '#8b5cf6'],
              ['heatmap',   'Heatmap',   '#ef4444'],
              ['predict',   'AI Forecast','#d946ef'],
            ] as [keyof typeof filters, string, string][]).map(([key, label, color]) => (
              <button
                key={String(key)}
                onClick={() => toggleFilter(key)}
                className={`px-3 py-1.5 rounded text-xs font-medium border transition-all shadow-sm ${
                  filters[key]
                    ? filterToggleClass(color)
                    : 'text-slate-400 border-dark-500 bg-dark-800/80 hover:bg-dark-700'
                }`}
              >
                {label}
              </button>
            ))}
            
            <div className="w-px h-6 bg-dark-500 mx-1"></div>

            <button onClick={handleMyLocation} title="My Location"
              className="p-2 rounded-lg bg-dark-800/80 border border-dark-500 text-slate-400 hover:text-primary-400 hover:border-primary-500 transition-colors">
              <Navigation className="w-4 h-4" />
            </button>
            <button onClick={() => setDrawMode(d => !d)} title="Draw Route"
              className={`p-2 rounded-lg border transition-colors ${drawMode ? 'bg-primary-500/20 border-primary-500 text-primary-400' : 'bg-dark-800/80 border-dark-500 text-slate-400 hover:text-primary-400'}`}>
              <Pencil className="w-4 h-4" />
            </button>
            {drawPoints.length > 0 && (
              <button onClick={() => { setDrawPoints([]) }} title="Clear Draw"
                className="p-2 rounded-lg bg-dark-800/80 border border-dark-500 text-slate-400 hover:text-danger hover:border-danger transition-colors">
                <Trash2 className="w-4 h-4" />
              </button>
            )}
            <button onClick={toggleFullscreen} title="Fullscreen"
              className="p-2 rounded-lg bg-dark-800/80 border border-dark-500 text-slate-400 hover:text-primary-400 transition-colors hidden sm:block">
              {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
            </button>
          </div>
        </div>

        {/* Draw Status */}
        {drawMode && (
          <div className="absolute top-20 left-4 z-[1000] glass-card px-4 py-2 rounded-lg shadow-lg flex items-center gap-3 text-sm animate-fade-in border-primary-500/50">
            <Pencil className="w-4 h-4 text-primary-400" />
            <span className="text-white font-medium">Draw Route Mode</span>
            <span className="text-slate-400">— click map to add points</span>
            {drawDistance > 0 && (
              <span className="ml-4 px-2 py-0.5 rounded bg-primary-500/20 text-primary-400 font-bold border border-primary-500/30">
                {drawDistance.toFixed(2)} km
              </span>
            )}
          </div>
        )}

        {/* WS Status */}
        <div className="absolute bottom-6 left-4 z-[1000]">
          {!wsConnected ? (
            <div className="glass-card px-3 py-1.5 rounded-full flex items-center gap-2 text-xs text-warning border-warning/30 shadow-lg">
              <WifiOff className="w-3.5 h-3.5" /> Synchronizing...
            </div>
          ) : (
            <div className="glass-card px-3 py-1.5 rounded-full flex items-center gap-2 text-xs text-success border-success/30 shadow-lg">
              <Wifi className="w-3.5 h-3.5" /> AI Core Link Active
            </div>
          )}
        </div>

        {/* Predictive Time Slider */}
        {filters.predict && (
          <div className="absolute top-20 right-4 z-[1000] glass-card px-4 py-3 rounded-xl shadow-lg border border-fuchsia-500/50 flex flex-col items-center gap-2 animate-fade-in w-64">
            <div className="flex justify-between w-full text-xs font-bold text-slate-300">
              <span className="flex items-center gap-1 text-fuchsia-400"><Target className="w-3.5 h-3.5" /> AI Prediction Horizon</span>
              <span className="text-white">{predictMins} mins</span>
            </div>
            <input 
              type="range" min="10" max="60" step="10" 
              value={predictMins} onChange={e => setPredictMins(Number(e.target.value))}
              className="w-full accent-fuchsia-500 cursor-pointer"
            />
            <div className="flex justify-between w-full text-[10px] text-slate-500 uppercase">
              <span>+10m</span><span>+30m</span><span>+60m</span>
            </div>
          </div>
        )}

        {/* React Leaflet Map */}
        <div className="flex-1 w-full h-full rounded-2xl overflow-hidden shadow-2xl border border-dark-600">
          <MapContainer 
            center={[BENGALURU.lat, BENGALURU.lng]} 
            zoom={12} 
            zoomControl={false}
            className="w-full h-full"
            preferCanvas={true} // Optimize for many elements
          >
            <TileLayer
              attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OSM</a> contributors'
              url={tileUrl}
              maxZoom={mapTilerKey ? 20 : 19}
              className={mapTilerKey ? '' : 'dark-osm-tiles'}
            />
            
            <MapController center={flyToCenter} zoom={14} />
            <DrawModeEvents drawMode={drawMode} onAddPoint={handleAddPoint} />

            {/* Draw Polyline */}
            {drawPoints.length > 1 && (
              <Polyline positions={drawPoints} pathOptions={{ color: '#06b6d4', weight: 4, opacity: 0.8 }} className="flowing-route" />
            )}
            {drawPoints.map((pt, i) => (
              <CircleMarker key={i} center={pt} radius={5} pathOptions={{ color: '#fff', fillColor: '#06b6d4', fillOpacity: 1, weight: 2 }} className="pulse-glow-marker" />
            ))}

            {/* Simulated Live Traffic Flow Lines */}
            {filters.flow && FLOW_ROUTES.map((route, i) => (
              <Polyline 
                key={i} 
                positions={route.map(pos => [pos.lat, pos.lng]) as L.LatLngExpression[]} 
                pathOptions={{ color: '#8b5cf6', weight: 3, opacity: 0.6 }} 
                className="flowing-route"
              />
            ))}

            {/* Heatmap */}
            {filters.heatmap && <HeatmapLayer data={heatmapData} />}

            {/* Predictive Markers */}
            {filters.predict && forecastData.filter(f => f.minutes_ahead === predictMins).map((f, i) => {
              const loc = MOCK_LOCATIONS[f.location_name]
              if (!loc) return null
              return (
                <CircleMarker 
                  key={`pred-${i}`}
                  center={[loc.lat, loc.lng]}
                  radius={20}
                  className="pulse-glow-marker"
                  pathOptions={{
                    fillColor: congestionColor(f.predicted_congestion_level),
                    color: '#d946ef',
                    weight: 3,
                    dashArray: "4 4",
                    fillOpacity: 0.6
                  }}
                >
                  <Popup className="leaflet-popup-dark">
                    <div className="bg-dark-800 text-slate-200 p-3 rounded-lg border border-fuchsia-500/50 shadow-xl min-w-[200px]">
                      <b className="text-fuchsia-400 text-sm flex items-center gap-2 mb-2">
                        <Target className="w-4 h-4"/> AI Prediction: +{predictMins}m
                      </b>
                      <div className="space-y-1 text-xs">
                        <div className="text-slate-400">📍 {f.location_name}</div>
                        <div className="flex justify-between mt-2"><span>Congestion:</span> <b className="text-white">{f.predicted_congestion_percent}%</b></div>
                        <div className="flex justify-between"><span>Confidence:</span> <b className="text-emerald-400">{f.confidence_percent}%</b></div>
                        <div className="flex justify-between"><span>Model:</span> <b className="text-purple-400 uppercase">{f.model_used}</b></div>
                      </div>
                    </div>
                  </Popup>
                </CircleMarker>
              )
            })}

            {/* Accident Probability Risk Zones */}
            {filters.predict && accidentRisks.map((risk, i) => {
              const loc = MOCK_LOCATIONS[risk.location]
              if (!loc || risk.risk_score < 40) return null
              return (
                <CircleMarker 
                  key={`risk-${i}`}
                  center={[loc.lat, loc.lng]}
                  radius={risk.risk_score > 70 ? 25 : 18}
                  className={risk.risk_score > 70 ? "emergency-flash" : "pulse-glow-marker"}
                  pathOptions={{
                    fillColor: '#ef4444',
                    color: '#ef4444',
                    weight: 2,
                    fillOpacity: risk.risk_score > 70 ? 0.5 : 0.3
                  }}
                >
                  <Popup className="leaflet-popup-dark">
                    <div className="bg-dark-800 text-slate-200 p-3 rounded-lg border border-red-500/50 shadow-xl min-w-[200px]">
                      <b className="text-red-400 text-sm flex items-center gap-2 mb-2">
                        <AlertTriangle className="w-4 h-4"/> High Risk Zone
                      </b>
                      <div className="space-y-1 text-xs">
                        <div className="text-slate-400">📍 {risk.location}</div>
                        <div className="flex justify-between mt-2"><span>Risk Score:</span> <b className="text-white">{risk.risk_score}/100</b></div>
                        <div className="flex justify-between"><span>Severity:</span> <b className={risk.severity === 'High' ? 'text-red-400' : 'text-yellow-400'}>{risk.severity}</b></div>
                        <div className="mt-2 text-red-300 font-medium italic">{risk.ai_warning}</div>
                      </div>
                    </div>
                  </Popup>
                </CircleMarker>
              )
            })}

            {/* Traffic Markers with Glow */}
            {filters.traffic && !filters.predict && trafficMarkers.map(m => (
              <CircleMarker 
                key={`traffic-${m.id}`}
                center={[m.latitude, m.longitude]}
                radius={m.congestion_percent > 70 ? 16 : 12}
                className={m.congestion_percent > 70 ? "pulse-glow-marker" : ""}
                pathOptions={{
                  fillColor: congestionColor(m.congestion_level),
                  color: '#0f172a',
                  weight: 2,
                  fillOpacity: 0.85
                }}
              >
                <Popup className="leaflet-popup-dark">
                  <div className="bg-dark-800 text-slate-200 p-3 rounded-lg border border-primary-500/30 min-w-[180px] shadow-xl">
                    <b className="text-primary-400 text-sm block mb-2">{m.location_name}</b>
                    <div className="space-y-1 text-xs">
                      <div className="flex justify-between"><span>🚗 Speed:</span> <b className="text-white">{m.speed_kmh} km/h</b></div>
                      <div className="flex justify-between"><span>📊 Congest:</span> <b className="text-white">{m.congestion_percent}%</b></div>
                      <div className="flex justify-between"><span>🚦 Level:</span> <b style={{color: congestionColor(m.congestion_level)}} className="capitalize">{m.congestion_level}</b></div>
                      <div className="flex justify-between"><span>🚙 Count:</span> <b className="text-white">{m.vehicle_count}</b></div>
                    </div>
                    <div className="text-[10px] text-slate-500 mt-2 text-right">
                      {new Date(m.timestamp).toLocaleTimeString()}
                    </div>
                  </div>
                </Popup>
              </CircleMarker>
            ))}

            {/* Smart Parking Layer */}
            {filters.parking && parkingMarkers.map(p => (
              <Marker 
                key={`park-${p.id}`}
                position={[p.latitude, p.longitude]}
                icon={parkingIcon(p.status, p.occupied, p.capacity)}
              >
                <Popup className="leaflet-popup-dark">
                  <div className="bg-dark-800 text-slate-200 p-3 rounded-lg border border-cyan-500/30 shadow-xl">
                    <b className="text-cyan-400 text-sm block mb-1">🅿️ {p.location_name}</b>
                    <div className="text-xs space-y-1 mt-2">
                      <div className="flex justify-between"><span>Status:</span> <b className={`uppercase ${p.status === 'available' ? 'text-emerald-400' : 'text-red-400'}`}>{p.status}</b></div>
                      <div className="flex justify-between gap-4"><span>Occupied:</span> <b className="text-white">{p.occupied} / {p.capacity}</b></div>
                    </div>
                  </div>
                </Popup>
              </Marker>
            ))}

            {/* Emergency Vehicle Tracking */}
            {filters.emergency && emergencyVehicles.map(ev => (
              <Marker 
                key={`emv-${ev.id}`}
                position={[ev.latitude, ev.longitude]}
                icon={emergencyIcon(ev.type, ev.heading_degrees)}
              >
                <Popup className="leaflet-popup-dark">
                  <div className="bg-dark-800 text-slate-200 p-3 rounded-lg border border-red-500/50 shadow-xl">
                    <b className="text-red-400 text-sm flex items-center gap-2 mb-1"><AlertTriangle className="w-4 h-4"/> {ev.type} Unit</b>
                    <div className="text-xs space-y-1 mt-2">
                      <div className="flex justify-between"><span>Status:</span> <b className="uppercase text-warning">{ev.status}</b></div>
                      <div className="flex justify-between gap-4"><span>Priority Route:</span> <b className="text-white">Active</b></div>
                    </div>
                  </div>
                </Popup>
              </Marker>
            ))}

            {/* Incidents via Clustering */}
            {filters.incidents && (
              <MarkerClusterGroup chunkedLoading maxClusterRadius={40}>
                {incidentMarkers.map(inc => (
                  <Marker 
                    key={`inc-${inc.id}`}
                    position={[inc.latitude, inc.longitude]}
                    icon={incidentIcon(inc.type, inc.severity === 'high')}
                  >
                    <Popup className="leaflet-popup-dark">
                      <div className="bg-dark-800 text-slate-200 p-3 rounded-lg border border-warning/30 min-w-[200px] shadow-xl">
                        <b className="text-warning text-sm block mb-1">{inc.type}</b>
                        <div className="text-xs space-y-1">
                          <div>Severity: <span className={`font-bold capitalize ${inc.severity === 'high' ? 'text-red-400' : 'text-yellow-400'}`}>{inc.severity}</span></div>
                          <div className="text-slate-400">📍 {inc.location_name}</div>
                          <div className="bg-dark-900/50 p-2 rounded mt-2 text-slate-300">{inc.description}</div>
                        </div>
                      </div>
                    </Popup>
                  </Marker>
                ))}
              </MarkerClusterGroup>
            )}

            {/* Vehicles without Clustering to show fluid animation! */}
            {filters.vehicles && vehicles.map(v => (
              <Marker 
                key={`veh-${v.id}`}
                position={[v.latitude, v.longitude]}
                icon={vehicleIcon(v.type, v.heading_degrees)}
              />
            ))}
            
          </MapContainer>
        </div>
      </div>

      {/* ── Analytics panel ── */}
      <div className={`transition-all duration-300 flex flex-col gap-3 ${panelOpen ? 'w-72' : 'w-10'} flex-shrink-0 relative z-[1000] hidden sm:flex`}>
        <button
          onClick={() => setPanelOpen(o => !o)}
          className="glass-card p-2 rounded-xl flex items-center justify-center text-slate-400 hover:text-primary-400 hover:border-primary-500/50 transition-colors self-start shadow-lg"
        >
          {panelOpen ? <ChevronRight className="w-5 h-5" /> : <ChevronLeft className="w-5 h-5" />}
        </button>

        {panelOpen && (
          <div className="flex flex-col gap-3 h-full overflow-y-auto no-scrollbar pb-2">
            {/* Stats */}
            <div className="glass-card p-4 rounded-xl shadow-lg border border-dark-600 space-y-3 relative overflow-hidden">
              <div className="absolute top-0 right-0 w-20 h-20 bg-primary-500/10 blur-2xl rounded-full"></div>
              <div className="flex items-center gap-2 mb-2 relative">
                <Activity className="w-4 h-4 text-primary-400" />
                <span className="text-sm font-bold text-white tracking-wide">Live Stats</span>
              </div>
              {[
                ['Active Incidents', stats.incidents, '', 'text-warning'],
                ['Avg Congestion',   stats.avgCongestion, '%', 'text-white'],
                ['Avg Speed',        stats.avgSpeed, ' km/h', 'text-emerald-400'],
              ].map(([label, val, unit, colorClass]) => (
                <div key={String(label)} className="flex justify-between items-center relative">
                  <span className="text-xs text-slate-400">{label}</span>
                  <span className={`text-sm font-bold ${colorClass}`}>{val}{unit}</span>
                </div>
              ))}
              <div className="flex justify-between items-center pt-2 border-t border-dark-600 relative">
                <span className="text-xs text-slate-400">Top Congested</span>
                <span className="text-xs font-bold text-danger truncate max-w-[120px]">{stats.topLocation}</span>
              </div>
            </div>

            {/* Congestion trend chart */}
            <div className="glass-card p-4 rounded-xl shadow-lg border border-dark-600 flex-1 min-h-[180px]">
              <div className="flex items-center gap-2 mb-4">
                <Zap className="w-4 h-4 text-primary-400" />
                <span className="text-sm font-bold text-white tracking-wide">Flow Trend</span>
                <span className="text-[10px] bg-dark-700 text-slate-400 px-2 py-0.5 rounded-full ml-auto">30 min</span>
              </div>
              {trendData.length > 0 ? (
                <ResponsiveContainer width="100%" height={120}>
                  <AreaChart data={trendData}>
                    <defs>
                      <linearGradient id="cGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%"  stopColor="#8b5cf6" stopOpacity={0.5} />
                        <stop offset="95%" stopColor="#8b5cf6" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <XAxis dataKey="time" tick={{ fill: '#64748b', fontSize: 10 }} interval="preserveStartEnd" axisLine={false} tickLine={false} />
                    <YAxis domain={[0, 100]} hide />
                    <Tooltip
                      contentStyle={{ background: '#1e293b', border: '1px solid #8b5cf6', borderRadius: '8px', fontSize: '12px' }}
                      labelStyle={{ color: '#94a3b8' }}
                      itemStyle={{ color: '#8b5cf6', fontWeight: 'bold' }}
                    />
                    <Area type="monotone" dataKey="congestion" stroke="#8b5cf6" fill="url(#cGrad)" strokeWidth={3} dot={false} />
                  </AreaChart>
                </ResponsiveContainer>
              ) : (
                <div className="h-24 flex items-center justify-center">
                  <div className="w-5 h-5 border-2 border-purple-500 border-t-transparent rounded-full animate-spin"></div>
                </div>
              )}
            </div>

            {/* Legend */}
            <div className="glass-card p-4 rounded-xl shadow-lg border border-dark-600">
              <p className="text-xs font-bold text-slate-300 mb-3 flex items-center gap-1.5 uppercase tracking-wider">
                <Layers className="w-3.5 h-3.5 text-primary-400" /> Legend
              </p>
              <div className="grid grid-cols-2 gap-y-2 gap-x-2">
                {[['#22c55e', 'Low Traffic'], ['#eab308', 'Moderate'], ['#ef4444', 'Heavy']].map(([c, l]) => (
                  <div key={l} className="flex items-center gap-2">
                    <span className={`w-2.5 h-2.5 rounded-full ${legendDotClass(c)} shadow-[0_0_8px_rgba(0,0,0,0.5)]`} />
                    <span className="text-[10px] text-slate-400 font-medium tracking-wide">{l}</span>
                  </div>
                ))}
              </div>
              <div className="h-px bg-dark-600 my-3"></div>
              <div className="grid grid-cols-2 gap-2 text-[10px] text-slate-400 font-medium">
                <div className="flex items-center gap-1.5"><span className="text-sm">🚑</span> Emergency</div>
                <div className="flex items-center gap-1.5"><span className="text-sm">🅿️</span> Parking</div>
                <div className="flex items-center gap-1.5"><span className="text-sm">⚠️</span> Accident</div>
                <div className="flex items-center gap-1.5"><span className="text-sm">🚧</span> Road Work</div>
                <div className="flex items-center gap-1.5"><span className="text-sm">🚗</span> Vehicle</div>
                <div className="flex items-center gap-1.5"><span className="text-sm">🚦</span> Signal Fail</div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
