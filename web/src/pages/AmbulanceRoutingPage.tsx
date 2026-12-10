import { useEffect, useRef, useState } from 'react'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import 'leaflet.markercluster/dist/MarkerCluster.css'
import 'leaflet.markercluster/dist/MarkerCluster.Default.css'
import 'leaflet.markercluster'
import {
  MapContainer,
  TileLayer,
  Polyline,
  Marker,
  CircleMarker,
  Popup,
  useMap,
  useMapEvents,
} from 'react-leaflet'
import {
  Ambulance,
  Play,
  Square,
  AlertTriangle,
  Clock,
  Navigation,
  Zap,
  AlertCircle,
  Search,
  RefreshCw,
  LocateFixed,
  MapPin,
  Trash2,
  Building2,
} from 'lucide-react'
import axios from 'axios'
import toast from 'react-hot-toast'
import { ambulanceService } from '../services/ambulanceService'
import type {
  ActiveIncidentMarker,
  AmbulanceRoute,
  GeoPoint,
  Hospital,
  RerouteEvent,
  SimulatedJam,
} from '../types'

const BENGALURU_CENTER: [number, number] = [12.9716, 77.5946]
const BLR_BOUNDS = { minLat: 12.82, maxLat: 13.14, minLng: 77.46, maxLng: 77.78 }

const ambulanceIcon = L.divIcon({
  html: `<div style="background:#ef4444;color:#fff;width:28px;height:28px;border-radius:50%;border:3px solid #fff;box-shadow:0 0 16px rgba(239,68,68,0.95);display:flex;align-items:center;justify-content:center;font-size:14px;">🚑</div>`,
  className: '',
  iconSize: [28, 28],
  iconAnchor: [14, 14],
})

type MapClickMode = 'pan' | 'origin' | 'destination' | 'jam'
type DispatchStatus = 'Idle' | 'En route' | 'Rerouting' | 'Arrived' | 'Stopped' | 'Error'

function HospitalClusterLayer({ hospitals }: { hospitals: Hospital[] }) {
  const map = useMap()

  useEffect(() => {
    if (!hospitals.length) return
    const clusterGroup = (L as unknown as { markerClusterGroup: (opts?: Record<string, unknown>) => L.LayerGroup }).markerClusterGroup({
      chunkedLoading: true,
      maxClusterRadius: 45,
    })

    hospitals.forEach((h) => {
      const marker = L.circleMarker([h.lat, h.lng], {
        radius: 5,
        color: '#06b6d4',
        weight: 1.5,
        fillColor: '#0e7490',
        fillOpacity: 0.85,
      })
      marker.bindPopup(
        `<div style="font-size:12px;"><strong>${h.name}</strong>${h.address ? `<br/><span>${h.address}</span>` : ''}</div>`
      )
      clusterGroup.addLayer(marker)
    })

    map.addLayer(clusterGroup)
    return () => {
      map.removeLayer(clusterGroup)
    }
  }, [hospitals, map])

  return null
}

function MapClickHandler({
  mode,
  onPick,
}: {
  mode: MapClickMode
  onPick: (lat: number, lng: number) => void
}) {
  useMapEvents({
    click(e) {
      if (mode !== 'pan') {
        onPick(e.latlng.lat, e.latlng.lng)
      }
    },
  })
  return null
}

function FitRouteBounds({ route }: { route: AmbulanceRoute | null }) {
  const map = useMap()
  useEffect(() => {
    if (route && route.geometry.length > 1) {
      map.fitBounds(L.latLngBounds(route.geometry), { padding: [45, 45], duration: 0.7 })
    }
  }, [route, map])
  return null
}

const JAM_COLORS: Record<SimulatedJam['severity'], string> = {
  moderate: '#eab308',
  heavy: '#f97316',
  blocked: '#ef4444',
}

export default function AmbulanceRoutingPage() {
  const [hospitals, setHospitals] = useState<Hospital[]>([])
  const [hospitalsError, setHospitalsError] = useState<string | null>(null)

  const [originQuery, setOriginQuery] = useState('')
  const [destQuery, setDestQuery] = useState('')
  const [originResults, setOriginResults] = useState<Hospital[]>([])
  const [destResults, setDestResults] = useState<Hospital[]>([])

  const [origin, setOrigin] = useState<GeoPoint | null>(null)
  const [destination, setDestination] = useState<GeoPoint | null>(null)
  const [mapMode, setMapMode] = useState<MapClickMode>('pan')

  const [sessionId, setSessionId] = useState<string | null>(null)
  const [status, setStatus] = useState<DispatchStatus>('Idle')
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  const [activeRoute, setActiveRoute] = useState<AmbulanceRoute | null>(null)
  const [previousRoutes, setPreviousRoutes] = useState<AmbulanceRoute[]>([])
  const [ambulancePos, setAmbulancePos] = useState<[number, number] | null>(null)

  const [etaMin, setEtaMin] = useState<number | null>(null)
  const [normalCarEtaMin, setNormalCarEtaMin] = useState<number | null>(null)
  const [remDistKm, setRemDistKm] = useState<number | null>(null)
  const [speedKmh, setSpeedKmh] = useState<number | null>(null)

  const [rerouteHistory, setRerouteHistory] = useState<RerouteEvent[]>([])
  const [activeIncidents, setActiveIncidents] = useState<ActiveIncidentMarker[]>([])
  const [jams, setJams] = useState<SimulatedJam[]>([])
  const [jamSeverity, setJamSeverity] = useState<'moderate' | 'heavy' | 'blocked'>('heavy')
  const [jamDurationS, setJamDurationS] = useState<number>(300)
  const [reportAsIncident, setReportAsIncident] = useState(false)
  const [highlightNewRoute, setHighlightNewRoute] = useState(false)

  const wsRef = useRef<WebSocket | null>(null)
  const highlightTimerRef = useRef<number | null>(null)

  const mapTilerKey = import.meta.env.VITE_MAPTILER_API_KEY
  const tileUrl = mapTilerKey
    ? `https://api.maptiler.com/maps/dataviz-dark/256/{z}/{x}/{y}.png?key=${mapTilerKey}`
    : 'https://tile.openstreetmap.org/{z}/{x}/{y}.png'

  const closeWebSocket = () => {
    if (wsRef.current) {
      try {
        wsRef.current.close()
      } catch {
        // ignore
      }
      wsRef.current = null
    }
  }

  useEffect(() => {
    ambulanceService
      .searchHospitals('', 200)
      .then((list) => {
        setHospitals(list)
        setOriginResults(list.slice(0, 40))
        setDestResults(list.slice(0, 40))
        setHospitalsError(null)
      })
      .catch((err) => {
        const msg = axios.isAxiosError(err)
          ? err.response?.data?.detail || 'Failed to load Bengaluru hospitals.'
          : 'Failed to load Bengaluru hospitals.'
        setHospitalsError(msg)
      })

    ambulanceService.listJams().then(setJams).catch(() => {})

    return () => {
      closeWebSocket()
      if (highlightTimerRef.current !== null) {
        window.clearTimeout(highlightTimerRef.current)
      }
    }
  }, [])

  // Debounced hospital search for Origin & Destination
  useEffect(() => {
    const q = originQuery.trim().toLowerCase()
    if (!q) {
      setOriginResults(hospitals.slice(0, 40))
      return
    }
    const timer = window.setTimeout(() => {
      ambulanceService.searchHospitals(q, 50).then(setOriginResults).catch(() => {})
    }, 150)
    return () => window.clearTimeout(timer)
  }, [originQuery, hospitals])

  useEffect(() => {
    const q = destQuery.trim().toLowerCase()
    if (!q) {
      setDestResults(hospitals.slice(0, 40))
      return
    }
    const timer = window.setTimeout(() => {
      ambulanceService.searchHospitals(q, 50).then(setDestResults).catch(() => {})
    }, 150)
    return () => window.clearTimeout(timer)
  }, [destQuery, hospitals])

  const handleUseMyLocation = () => {
    if (!navigator.geolocation) {
      toast.error('Geolocation is not supported by your browser.')
      return
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const { latitude, longitude } = pos.coords
        if (
          latitude < BLR_BOUNDS.minLat ||
          latitude > BLR_BOUNDS.maxLat ||
          longitude < BLR_BOUNDS.minLng ||
          longitude > BLR_BOUNDS.maxLng
        ) {
          toast.error('Your current GPS location is outside Bengaluru road coverage.')
          return
        }
        setOrigin({ lat: latitude, lng: longitude, name: 'My Current Location' })
        toast.success('Origin set to your current location')
      },
      (err) => {
        toast.error(
          err.code === err.PERMISSION_DENIED
            ? 'Location permission denied. Pick a hospital or click on the map.'
            : 'Unable to determine current GPS location.'
        )
      },
      { enableHighAccuracy: true, timeout: 8000 }
    )
  }

  const handleNearestHospital = async () => {
    if (!origin) {
      toast.error('Select an origin first to find the nearest hospital')
      return
    }
    try {
      const list = await ambulanceService.nearestHospitals(origin.lat, origin.lng, 1)
      if (!list.length) {
        toast.error('No reachable hospital found near origin.')
        return
      }
      const h = list[0]
      setDestination({ lat: h.lat, lng: h.lng, name: h.name })
      toast.success(`Nearest hospital: ${h.name} (${h.eta_minutes} min)`)
    } catch (err) {
      const msg = axios.isAxiosError(err) ? err.response?.data?.detail || err.message : 'Lookup failed'
      toast.error(msg)
    }
  }

  const handleMapPick = async (lat: number, lng: number) => {
    if (mapMode === 'origin') {
      setOrigin({ lat, lng, name: `Map Point (${lat.toFixed(4)}, ${lng.toFixed(4)})` })
      setMapMode('pan')
      toast.success('Origin set from map')
    } else if (mapMode === 'destination') {
      setDestination({ lat, lng, name: `Map Point (${lat.toFixed(4)}, ${lng.toFixed(4)})` })
      setMapMode('pan')
      toast.success('Destination set from map')
    } else if (mapMode === 'jam') {
      try {
        const res = await ambulanceService.createJam(lat, lng, jamSeverity, jamDurationS, reportAsIncident)
        setJams(prev => [...prev, res.jam])
        if (!res.on_active_route) {
          toast(res.message, { icon: 'ℹ️' })
        } else {
          toast.success(res.message)
        }
      } catch (err) {
        const msg = axios.isAxiosError(err) ? err.response?.data?.detail || err.message : 'Failed to place jam'
        toast.error(msg)
      }
    }
  }

  const handleRemoveJam = async (jamId: string) => {
    try {
      await ambulanceService.deleteJam(jamId)
      setJams(prev => prev.filter(j => j.id !== jamId))
      toast.success('Jam removed')
    } catch {
      toast.error('Failed to remove jam')
    }
  }

  const handleClearAllJams = async () => {
    try {
      await ambulanceService.clearAllJams()
      setJams([])
      toast.success('All simulated jams cleared')
    } catch {
      toast.error('Failed to clear jams')
    }
  }

  const handleDispatch = async () => {
    if (!origin || !destination) {
      toast.error('Select origin and destination first')
      return
    }
    closeWebSocket()
    setErrorMsg(null)
    setPreviousRoutes([])
    setRerouteHistory([])
    setStatus('En route')

    try {
      const started = await ambulanceService.startSession(origin, destination)
      setSessionId(started.session_id)
      setActiveRoute(started.route)
      setEtaMin(started.eta_minutes)
      setNormalCarEtaMin(started.normal_car_eta_minutes)
      setRemDistKm(started.route.total_distance_km)
      setSpeedKmh(started.route.segments[0]?.speed_kmh ?? 0)
      if (started.route.geometry.length > 0) {
        setAmbulancePos(started.route.geometry[0])
      }

      const ws = new WebSocket(ambulanceService.getLiveWsUrl(started.session_id))
      wsRef.current = ws

      ws.onmessage = (event) => {
        const msg = JSON.parse(event.data)
        if (msg.type === 'reroute') {
          setStatus('Rerouting')
          setActiveRoute(msg.route)
          setPreviousRoutes(msg.previous_routes ?? [])
          setHighlightNewRoute(true)
          if (highlightTimerRef.current !== null) {
            window.clearTimeout(highlightTimerRef.current)
          }
          highlightTimerRef.current = window.setTimeout(() => setHighlightNewRoute(false), 3000)
          toast.success(`Rerouted: saved ${msg.event.time_saved_min} min`)
        } else if (msg.type === 'tick') {
          setStatus(msg.status)
          setAmbulancePos(msg.current_position)
          setEtaMin(msg.eta_minutes)
          setRemDistKm(msg.remaining_distance_km)
          setSpeedKmh(msg.current_speed_kmh)
          setNormalCarEtaMin(msg.normal_car_eta_minutes)
          setActiveRoute(msg.route)
          setPreviousRoutes(msg.previous_routes ?? [])
          setRerouteHistory(msg.reroute_history ?? [])
          setActiveIncidents(msg.active_incidents ?? [])
          setJams(msg.active_jams ?? [])
          if (msg.status === 'Arrived') {
            toast.success('Ambulance arrived at destination!')
            closeWebSocket()
          }
        } else if (msg.type === 'status') {
          setStatus(msg.status)
        }
      }

      ws.onerror = () => {
        setErrorMsg('Live tracking WebSocket disconnected.')
        setStatus('Error')
      }
    } catch (err) {
      const msg = axios.isAxiosError(err) ? err.response?.data?.detail || err.message : 'Dispatch failed'
      setErrorMsg(msg)
      setStatus('Error')
      setActiveRoute(null)
      setEtaMin(null)
      toast.error(msg)
    }
  }

  const handleStop = async () => {
    closeWebSocket()
    if (sessionId) {
      try {
        await ambulanceService.stopSession(sessionId)
      } catch {
        // ignore
      }
    }
    setStatus('Stopped')
  }

  const isRunning = status === 'En route' || status === 'Rerouting'
  const canDispatch = Boolean(origin && destination) && !isRunning

  return (
    <div className="space-y-4 animate-fade-in">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-white tracking-tight flex items-center gap-2.5">
            <Ambulance className="w-6 h-6 text-primary-400" />
            Ambulance Routing
          </h1>
          <p className="text-sm text-slate-400 mt-0.5">
            Real OpenStreetMap Bengaluru road network ({hospitals.length} hospitals) with dynamic rerouting.
          </p>
        </div>
        <span className="text-xs px-3 py-1 rounded-full bg-primary-500/10 border border-primary-500/30 text-primary-300 self-start sm:self-auto">
          Simulation: 12x Speed
        </span>
      </div>

      {hospitalsError && (
        <div className="glass-card p-3 border border-danger/40 bg-danger/10 flex items-center gap-2 text-xs text-red-200">
          <AlertCircle className="w-4 h-4 text-danger flex-shrink-0" />
          <span>{hospitalsError}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Left Panel: Origin, Destination, Jam Controls */}
        <div className="lg:col-span-3 space-y-4">
          <div className="glass-card p-4 space-y-3">
            <h2 className="text-sm font-semibold text-white">Origin &amp; Destination</h2>

            {/* Origin Selector */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="text-xs text-slate-400">Origin</label>
                <div className="flex gap-1">
                  <button
                    type="button"
                    onClick={handleUseMyLocation}
                    disabled={isRunning}
                    className="text-[11px] px-2 py-0.5 rounded bg-primary-500/15 text-primary-300 border border-primary-500/30 hover:bg-primary-500/25 flex items-center gap-1 disabled:opacity-40"
                    title="Use browser GPS"
                  >
                    <LocateFixed className="w-3 h-3" /> My GPS
                  </button>
                  <button
                    type="button"
                    onClick={() => setMapMode(m => (m === 'origin' ? 'pan' : 'origin'))}
                    disabled={isRunning}
                    className={`text-[11px] px-2 py-0.5 rounded border flex items-center gap-1 disabled:opacity-40 ${
                      mapMode === 'origin'
                        ? 'bg-primary-500 text-dark-900 border-primary-400 font-semibold'
                        : 'bg-dark-700 text-slate-300 border-dark-400/40'
                    }`}
                  >
                    <MapPin className="w-3 h-3" /> Map
                  </button>
                </div>
              </div>

              {origin && (
                <p className="text-xs text-primary-300 truncate bg-primary-500/10 px-2 py-1 rounded border border-primary-500/20">
                  {origin.name || `${origin.lat.toFixed(4)}, ${origin.lng.toFixed(4)}`}
                </p>
              )}

              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 top-2.5" />
                <input
                  type="text"
                  value={originQuery}
                  onChange={(e) => setOriginQuery(e.target.value)}
                  disabled={isRunning}
                  placeholder="Search 1000+ hospitals..."
                  className="input-field w-full pl-8 py-1.5 text-xs"
                />
              </div>
              <div className="max-h-28 overflow-y-auto border border-dark-400/30 rounded-lg bg-dark-900/60 divide-y divide-dark-400/20">
                {originResults.map((h) => (
                  <button
                    key={h.id}
                    type="button"
                    disabled={isRunning}
                    onClick={() => setOrigin({ lat: h.lat, lng: h.lng, name: h.name })}
                    className="w-full text-left px-2.5 py-1.5 text-xs text-slate-300 hover:bg-dark-700 hover:text-white flex items-center gap-1.5 truncate disabled:opacity-40"
                  >
                    <Building2 className="w-3 h-3 text-primary-400 flex-shrink-0" />
                    <span className="truncate">{h.name}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Destination Selector */}
            <div className="space-y-1.5 pt-1 border-t border-dark-400/30">
              <div className="flex items-center justify-between">
                <label className="text-xs text-slate-400">Destination</label>
                <div className="flex gap-1">
                  <button
                    type="button"
                    onClick={handleNearestHospital}
                    disabled={isRunning || !origin}
                    title={!origin ? 'Select origin first' : 'Find nearest hospital by road ETA'}
                    className="text-[11px] px-2 py-0.5 rounded bg-primary-500/15 text-primary-300 border border-primary-500/30 hover:bg-primary-500/25 disabled:opacity-40"
                  >
                    Nearest
                  </button>
                  <button
                    type="button"
                    onClick={() => setMapMode(m => (m === 'destination' ? 'pan' : 'destination'))}
                    disabled={isRunning}
                    className={`text-[11px] px-2 py-0.5 rounded border flex items-center gap-1 disabled:opacity-40 ${
                      mapMode === 'destination'
                        ? 'bg-primary-500 text-dark-900 border-primary-400 font-semibold'
                        : 'bg-dark-700 text-slate-300 border-dark-400/40'
                    }`}
                  >
                    <MapPin className="w-3 h-3" /> Map
                  </button>
                </div>
              </div>

              {destination && (
                <p className="text-xs text-emerald-300 truncate bg-emerald-500/10 px-2 py-1 rounded border border-emerald-500/20">
                  {destination.name || `${destination.lat.toFixed(4)}, ${destination.lng.toFixed(4)}`}
                </p>
              )}

              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 top-2.5" />
                <input
                  type="text"
                  value={destQuery}
                  onChange={(e) => setDestQuery(e.target.value)}
                  disabled={isRunning}
                  placeholder="Search destination hospital..."
                  className="input-field w-full pl-8 py-1.5 text-xs"
                />
              </div>
              <div className="max-h-28 overflow-y-auto border border-dark-400/30 rounded-lg bg-dark-900/60 divide-y divide-dark-400/20">
                {destResults.map((h) => (
                  <button
                    key={h.id}
                    type="button"
                    disabled={isRunning}
                    onClick={() => setDestination({ lat: h.lat, lng: h.lng, name: h.name })}
                    className="w-full text-left px-2.5 py-1.5 text-xs text-slate-300 hover:bg-dark-700 hover:text-white flex items-center gap-1.5 truncate disabled:opacity-40"
                  >
                    <Building2 className="w-3 h-3 text-emerald-400 flex-shrink-0" />
                    <span className="truncate">{h.name}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Dispatch & Stop */}
            <div className="flex gap-2 pt-1">
              <button
                type="button"
                onClick={handleDispatch}
                disabled={!canDispatch}
                title={!origin || !destination ? 'Select origin and destination first' : 'Start dispatch'}
                className="btn-primary flex-1 text-xs py-2"
              >
                <Play className="w-3.5 h-3.5" /> Dispatch Ambulance
              </button>
              <button
                type="button"
                onClick={handleStop}
                disabled={!isRunning}
                title={!isRunning ? 'No active dispatch' : 'Stop dispatch'}
                className="px-3 py-2 rounded-lg text-xs font-medium bg-danger/80 hover:bg-danger text-white disabled:opacity-40"
              >
                <Square className="w-3.5 h-3.5" />
              </button>
            </div>
            {(!origin || !destination) && (
              <p className="text-[11px] text-slate-500">Select origin and destination first to dispatch.</p>
            )}
          </div>

          {/* Jam Panel */}
          <div className="glass-card p-4 border border-warning/30 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-warning flex items-center gap-1.5">
                <AlertTriangle className="w-3.5 h-3.5" /> Jam Controls
              </h3>
              <span className="text-[10px] px-2 py-0.5 rounded bg-warning/15 text-warning border border-warning/30">
                Simulation
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <select
                value={jamSeverity}
                onChange={(e) => setJamSeverity(e.target.value as 'moderate' | 'heavy' | 'blocked')}
                className="input-field text-xs py-1.5"
              >
                <option value="moderate">Moderate (0.5x)</option>
                <option value="heavy">Heavy (0.2x)</option>
                <option value="blocked">Blocked</option>
              </select>
              <select
                value={jamDurationS}
                onChange={(e) => setJamDurationS(Number(e.target.value))}
                className="input-field text-xs py-1.5"
              >
                <option value={60}>1 min</option>
                <option value={300}>5 min</option>
                <option value={600}>10 min</option>
              </select>
            </div>

            <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={reportAsIncident}
                onChange={(e) => setReportAsIncident(e.target.checked)}
                className="accent-primary-500"
              />
              Also report as real incident
            </label>

            {jams.length > 0 && (
              <div className="space-y-1.5 max-h-28 overflow-y-auto">
                {jams.map((j) => (
                  <div
                    key={j.id}
                    className="flex items-center justify-between bg-dark-800 px-2.5 py-1.5 rounded text-[11px] border border-dark-400/30"
                  >
                    <span className="truncate text-slate-300">
                      <span className="capitalize font-semibold text-warning">{j.severity}</span> · {j.road_name}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleRemoveJam(j.id)}
                      className="text-slate-400 hover:text-danger ml-2"
                      title="Remove jam"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
                <button
                  type="button"
                  onClick={handleClearAllJams}
                  className="w-full py-1 text-[11px] text-slate-400 hover:text-white border border-dark-400/30 rounded"
                >
                  Clear all jams
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Center: Map + Interaction Mode Toolbar */}
        <div className="lg:col-span-5 glass-card p-3 flex flex-col min-h-[540px]">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-2 px-1">
            <div className="flex items-center gap-1.5">
              {(
                [
                  ['origin', 'Set origin'],
                  ['destination', 'Set destination'],
                  ['jam', 'Mark jam'],
                ] as Array<[MapClickMode, string]>
              ).map(([m, label]) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setMapMode(cur => (cur === m ? 'pan' : m))}
                  className={`px-2.5 py-1 rounded-lg text-xs font-medium border transition-colors ${
                    mapMode === m
                      ? 'bg-primary-500 text-dark-900 border-primary-400 font-semibold'
                      : 'bg-dark-800 text-slate-300 border-dark-400/40 hover:text-white'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
            <span className="text-[11px] text-slate-400">
              {mapMode === 'origin'
                ? 'Click map to set origin'
                : mapMode === 'destination'
                ? 'Click map to set destination'
                : mapMode === 'jam'
                ? 'Click a road on map to mark jam'
                : 'Cyan = Active • Dashed = Old'}
            </span>
          </div>

          <div
            className={`flex-1 rounded-xl overflow-hidden border border-dark-400/30 min-h-[480px] ${
              mapMode !== 'pan' ? 'cursor-crosshair' : ''
            }`}
          >
            <MapContainer center={BENGALURU_CENTER} zoom={12} className="w-full h-full" preferCanvas>
              <TileLayer
                attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OSM</a> contributors'
                url={tileUrl}
                maxZoom={mapTilerKey ? 20 : 19}
                className={mapTilerKey ? '' : 'dark-osm-tiles'}
              />
              <MapClickHandler mode={mapMode} onPick={handleMapPick} />
              <HospitalClusterLayer hospitals={hospitals} />
              <FitRouteBounds route={activeRoute} />

              {/* Previous Routes */}
              {previousRoutes.map((prev, idx) => (
                <Polyline
                  key={`prev-${idx}`}
                  positions={prev.geometry}
                  pathOptions={{ color: '#64748b', weight: 4, opacity: 0.45, dashArray: '6,8' }}
                />
              ))}

              {/* Active Route */}
              {activeRoute && activeRoute.geometry.length > 1 && (
                <Polyline
                  positions={activeRoute.geometry}
                  pathOptions={{
                    color: highlightNewRoute ? '#22d3ee' : '#06b6d4',
                    weight: highlightNewRoute ? 7 : 5,
                    opacity: 0.95,
                  }}
                />
              )}

              {/* Origin & Destination Markers */}
              {origin && (
                <CircleMarker
                  center={[origin.lat, origin.lng]}
                  radius={8}
                  pathOptions={{ color: '#fff', weight: 2, fillColor: '#10b981', fillOpacity: 1 }}
                >
                  <Popup><div className="text-xs font-semibold">Origin: {origin.name}</div></Popup>
                </CircleMarker>
              )}
              {destination && (
                <CircleMarker
                  center={[destination.lat, destination.lng]}
                  radius={8}
                  pathOptions={{ color: '#fff', weight: 2, fillColor: '#8b5cf6', fillOpacity: 1 }}
                >
                  <Popup><div className="text-xs font-semibold">Destination: {destination.name}</div></Popup>
                </CircleMarker>
              )}

              {/* Jams */}
              {jams.map((jam) => (
                <div key={jam.id}>
                  {jam.coords.length > 1 && (
                    <Polyline
                      positions={jam.coords}
                      pathOptions={{ color: JAM_COLORS[jam.severity], weight: 7, opacity: 0.85 }}
                    />
                  )}
                  <CircleMarker
                    center={[jam.lat, jam.lng]}
                    radius={8}
                    pathOptions={{
                      color: '#fff',
                      weight: 2,
                      fillColor: JAM_COLORS[jam.severity],
                      fillOpacity: 0.95,
                    }}
                  >
                    <Popup>
                      <div className="text-xs space-y-1">
                        <div className="font-semibold capitalize">{jam.severity} Jam</div>
                        <div>{jam.road_name}</div>
                        <button
                          type="button"
                          onClick={() => handleRemoveJam(jam.id)}
                          className="text-red-600 underline font-medium"
                        >
                          Remove jam
                        </button>
                      </div>
                    </Popup>
                  </CircleMarker>
                </div>
              ))}

              {/* Active DB Incidents */}
              {activeIncidents.map((inc) => (
                <CircleMarker
                  key={`inc-${inc.id}`}
                  center={[inc.lat, inc.lng]}
                  radius={7}
                  pathOptions={{ color: '#fff', weight: 2, fillColor: '#f59e0b', fillOpacity: 0.9 }}
                >
                  <Popup>
                    <div className="text-xs">
                      <strong>{inc.type} ({inc.severity})</strong>
                      <div>{inc.location}</div>
                    </div>
                  </Popup>
                </CircleMarker>
              ))}

              {/* Moving Ambulance */}
              {ambulancePos && (
                <Marker position={ambulancePos} icon={ambulanceIcon}>
                  <Popup><div className="text-xs font-semibold">Ambulance ({status})</div></Popup>
                </Marker>
              )}
            </MapContainer>
          </div>
        </div>

        {/* Right Panel: Live Status & Reroute Log */}
        <div className="lg:col-span-4 space-y-4">
          <div className="glass-card p-4 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-white">Live Dispatch Status</h2>
              <span
                className={`text-xs px-2.5 py-0.5 rounded-full border font-medium ${
                  status === 'En route'
                    ? 'bg-primary-500/15 text-primary-300 border-primary-500/30'
                    : status === 'Rerouting'
                    ? 'bg-warning/15 text-warning border-warning/30'
                    : status === 'Arrived'
                    ? 'bg-success/15 text-success border-success/30'
                    : status === 'Error'
                    ? 'bg-danger/15 text-danger border-danger/30'
                    : 'bg-dark-700 text-slate-400 border-dark-400/40'
                }`}
              >
                {status}
              </span>
            </div>

            {status === 'Error' && errorMsg ? (
              <div className="p-3 rounded-lg bg-danger/10 border border-danger/30 text-xs text-red-200">
                {errorMsg}
              </div>
            ) : (
              <>
                <div className="grid grid-cols-3 gap-2.5">
                  <div className="bg-dark-800 p-3 rounded-xl border border-dark-400/40">
                    <p className="text-[10px] text-slate-500 uppercase">ETA</p>
                    <p className="text-lg font-bold text-primary-400 mt-0.5">
                      {etaMin !== null ? `${etaMin}m` : '--'}
                    </p>
                  </div>
                  <div className="bg-dark-800 p-3 rounded-xl border border-dark-400/40">
                    <p className="text-[10px] text-slate-500 uppercase">Distance</p>
                    <p className="text-lg font-bold text-white mt-0.5">
                      {remDistKm !== null ? `${remDistKm}km` : '--'}
                    </p>
                  </div>
                  <div className="bg-dark-800 p-3 rounded-xl border border-dark-400/40">
                    <p className="text-[10px] text-slate-500 uppercase">Speed</p>
                    <p className="text-lg font-bold text-white mt-0.5">
                      {speedKmh !== null ? `${speedKmh}` : '--'}
                      <span className="text-[10px] text-slate-500 ml-0.5">km/h</span>
                    </p>
                  </div>
                </div>

                <div className="p-3 rounded-xl bg-dark-800/70 border border-dark-400/30 space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-400 flex items-center gap-1.5">
                      <Zap className="w-3.5 h-3.5 text-primary-400" /> Ambulance ETA
                    </span>
                    <span className="font-semibold text-primary-300">
                      {etaMin !== null ? `${etaMin} min` : '--'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-400 flex items-center gap-1.5">
                      <Navigation className="w-3.5 h-3.5 text-slate-500" /> Normal Car ETA
                    </span>
                    <span className="font-semibold text-slate-300">
                      {normalCarEtaMin !== null ? `${normalCarEtaMin} min` : activeRoute ? 'N/A' : '--'}
                    </span>
                  </div>
                </div>
              </>
            )}
          </div>

          <div className="glass-card p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-white flex items-center gap-1.5">
                <RefreshCw className="w-4 h-4 text-primary-400" /> Reroute Log
              </h3>
              <span className="text-xs text-slate-500">{rerouteHistory.length} events</span>
            </div>

            {rerouteHistory.length === 0 ? (
              <p className="text-xs text-slate-500 py-4 text-center border border-dashed border-dark-400/40 rounded-lg">
                No reroutes triggered yet
              </p>
            ) : (
              <div className="space-y-2 max-h-[260px] overflow-y-auto pr-1">
                {rerouteHistory.map((ev, idx) => (
                  <div
                    key={idx}
                    className="p-3 rounded-lg bg-dark-800/80 border border-warning/30 text-xs space-y-1"
                  >
                    <div className="flex items-center justify-between text-warning font-semibold">
                      <span>Rerouted</span>
                      <span className="text-success">-{ev.time_saved_min} min saved</span>
                    </div>
                    <p className="text-slate-300">{ev.reason}</p>
                    <div className="flex items-center justify-between text-[11px] text-slate-400">
                      <span>ETA: {ev.old_eta_min}m → {ev.new_eta_min}m</span>
                      <span className="flex items-center gap-1">
                        <Clock className="w-3 h-3" />
                        {new Date(ev.time).toLocaleTimeString()}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
