import { useEffect, useMemo, useRef, useState } from 'react'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { MapContainer, TileLayer, Polyline, Marker, CircleMarker, Popup, useMap } from 'react-leaflet'
import {
  Ambulance, Play, Square, AlertTriangle, Clock, Navigation,
  Zap, AlertCircle, Search, RefreshCw
} from 'lucide-react'
import axios from 'axios'
import toast from 'react-hot-toast'
import { ambulanceService } from '../services/ambulanceService'
import type {
  AmbulanceNode,
  AmbulanceRoute,
  ActiveIncidentMarker,
  RerouteEvent,
  SimulatedJam,
} from '../types'

const BENGALURU_CENTER: [number, number] = [12.9716, 77.5946]

const ambulanceIcon = L.divIcon({
  html: `<div style="background:#ef4444;color:#fff;width:28px;height:28px;border-radius:50%;border:3px solid #fff;box-shadow:0 0 16px rgba(239,68,68,0.95);display:flex;align-items:center;justify-content:center;font-size:14px;">🚑</div>`,
  className: '',
  iconSize: [28, 28],
  iconAnchor: [14, 14],
})

function FitRouteBounds({ route }: { route: AmbulanceRoute | null }) {
  const map = useMap()
  useEffect(() => {
    if (route && route.segments.length > 0) {
      const pts = route.segments
        .map(s => s.from_coord)
        .concat(route.segments.map(s => s.to_coord))
      if (pts.length > 0) {
        map.fitBounds(L.latLngBounds(pts as [number, number][]), { padding: [45, 45], duration: 0.8 })
      }
    }
  }, [route, map])
  return null
}

type DispatchStatus = 'Idle' | 'En route' | 'Rerouting' | 'Arrived' | 'Stopped' | 'Error'

export default function AmbulanceRoutingPage() {
  const [nodes, setNodes] = useState<AmbulanceNode[]>([])
  const [nodesError, setNodesError] = useState<string | null>(null)
  const [originFilter, setOriginFilter] = useState('')
  const [destFilter, setDestFilter] = useState('')
  const [origin, setOrigin] = useState('')
  const [destination, setDestination] = useState('')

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
  const [simulatedJams, setSimulatedJams] = useState<SimulatedJam[]>([])
  const [alsoReportIncident, setAlsoReportIncident] = useState(false)
  const [isSimulatingJam, setIsSimulatingJam] = useState(false)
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
      .getNodes()
      .then((list) => {
        setNodes(list)
        setNodesError(null)
        if (list.length >= 2) {
          setOrigin(list[0].id)
          setDestination(list[list.length - 1].id)
        }
      })
      .catch((err) => {
        const msg = axios.isAxiosError(err)
          ? err.response?.data?.detail || 'Failed to load Bengaluru road graph nodes.'
          : 'Failed to load Bengaluru road graph nodes.'
        setNodesError(msg)
      })

    return () => {
      closeWebSocket()
      if (highlightTimerRef.current !== null) {
        window.clearTimeout(highlightTimerRef.current)
      }
    }
  }, [])

  const filteredOriginNodes = useMemo(
    () => nodes.filter(n => n.name.toLowerCase().includes(originFilter.trim().toLowerCase())),
    [nodes, originFilter]
  )
  const filteredDestNodes = useMemo(
    () => nodes.filter(n => n.name.toLowerCase().includes(destFilter.trim().toLowerCase())),
    [nodes, destFilter]
  )

  const nodeCoordsMap = useMemo(() => {
    const map: Record<string, [number, number]> = {}
    nodes.forEach(n => { map[n.id] = [n.lat, n.lng] })
    return map
  }, [nodes])

  const handleDispatch = async () => {
    if (!origin || !destination) {
      toast.error('Select both origin and destination')
      return
    }
    if (origin === destination) {
      toast.error('Origin and destination must be different')
      return
    }

    closeWebSocket()
    setErrorMsg(null)
    setPreviousRoutes([])
    setRerouteHistory([])
    setSimulatedJams([])
    setStatus('En route')

    try {
      const started = await ambulanceService.startSession(origin, destination)
      setSessionId(started.session_id)
      setActiveRoute(started.route)
      setEtaMin(started.eta_minutes)
      setNormalCarEtaMin(started.normal_car_eta_minutes)
      setRemDistKm(started.route.total_distance_km)
      setSpeedKmh(started.route.segments[0]?.speed ?? 0)
      if (started.route.segments[0]) {
        setAmbulancePos(started.route.segments[0].from_coord)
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
          toast.success(`Rerouted! Saved ${msg.event.time_saved_min} min (${msg.event.reason})`)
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
          setSimulatedJams(msg.active_simulated_jams ?? [])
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
      const msg = axios.isAxiosError(err)
        ? err.response?.data?.detail || err.message
        : 'Failed to dispatch ambulance.'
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

  const handleSimulateJam = async () => {
    if (!activeRoute || activeRoute.segments.length === 0) {
      toast.error('Dispatch an ambulance first so a road segment ahead can be jammed')
      return
    }
    // Pick a segment ahead on the active route (prefer the next segment, or first segment)
    const targetSeg = activeRoute.segments[Math.min(1, activeRoute.segments.length - 1)]
    const edgeStr = `${targetSeg.from} - ${targetSeg.to}`

    setIsSimulatingJam(true)
    try {
      const res = await ambulanceService.simulateJam(edgeStr, 'critical', 120, alsoReportIncident)
      setSimulatedJams(prev => [...prev, res.jam])
      toast(`Simulation: Jam injected on ${res.jam.location}`, { icon: '⚠️' })
    } catch (err) {
      const msg = axios.isAxiosError(err)
        ? err.response?.data?.detail || err.message
        : 'Failed to simulate jam.'
      toast.error(msg)
    } finally {
      setIsSimulatingJam(false)
    }
  }

  const isRunning = status === 'En route' || status === 'Rerouting'

  return (
    <div className="space-y-5 animate-fade-in">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-white tracking-tight flex items-center gap-2.5">
            <Ambulance className="w-6 h-6 text-primary-400" />
            Ambulance Routing
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            Dynamic emergency A* routing with automatic jam &amp; incident rerouting for Bengaluru.
          </p>
        </div>
        <span className="text-xs px-3 py-1 rounded-full bg-primary-500/10 border border-primary-500/30 text-primary-300 self-start sm:self-auto">
          Simulation Speed: 12x Demo
        </span>
      </div>

      {nodesError && (
        <div className="glass-card p-4 border border-danger/40 bg-danger/10 flex items-center gap-3 text-sm text-red-200">
          <AlertCircle className="w-5 h-5 text-danger flex-shrink-0" />
          <span>{nodesError}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left Panel: Origin / Destination / Controls / Simulation */}
        <div className="lg:col-span-3 space-y-4">
          <div className="glass-card p-4 space-y-4">
            <h2 className="text-sm font-semibold text-white">Dispatch Controls</h2>

            <div className="space-y-1.5">
              <label className="text-xs text-slate-400">Origin Junction</label>
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 top-2.5" />
                <input
                  type="text"
                  value={originFilter}
                  onChange={(e) => setOriginFilter(e.target.value)}
                  placeholder="Search origin..."
                  className="input-field w-full pl-8 py-1.5 text-xs mb-1.5"
                />
              </div>
              <select
                value={origin}
                onChange={(e) => setOrigin(e.target.value)}
                disabled={isRunning}
                className="input-field w-full text-sm"
              >
                {filteredOriginNodes.map(n => (
                  <option key={n.id} value={n.id}>{n.name}</option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs text-slate-400">Destination Junction</label>
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 top-2.5" />
                <input
                  type="text"
                  value={destFilter}
                  onChange={(e) => setDestFilter(e.target.value)}
                  placeholder="Search destination..."
                  className="input-field w-full pl-8 py-1.5 text-xs mb-1.5"
                />
              </div>
              <select
                value={destination}
                onChange={(e) => setDestination(e.target.value)}
                disabled={isRunning}
                className="input-field w-full text-sm"
              >
                {filteredDestNodes.map(n => (
                  <option key={n.id} value={n.id}>{n.name}</option>
                ))}
              </select>
            </div>

            <div className="flex gap-2 pt-1">
              <button
                type="button"
                onClick={handleDispatch}
                disabled={isRunning || nodes.length < 2}
                className="btn-primary flex-1 text-sm"
              >
                <Play className="w-4 h-4" /> Dispatch Ambulance
              </button>
              <button
                type="button"
                onClick={handleStop}
                disabled={!isRunning}
                className="px-3 py-2 rounded-lg text-sm font-medium bg-danger/80 hover:bg-danger text-white disabled:opacity-40"
                title="Stop dispatch"
              >
                <Square className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Simulation Jam Panel */}
          <div className="glass-card p-4 border border-warning/30 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-warning flex items-center gap-1.5">
                <AlertTriangle className="w-3.5 h-3.5" /> Jam Injection
              </h3>
              <span className="text-[10px] px-2 py-0.5 rounded bg-warning/15 text-warning border border-warning/30">
                Simulation
              </span>
            </div>
            <p className="text-xs text-slate-400">
              Inject a critical road jam ahead on the active route to trigger automatic rerouting.
            </p>
            <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={alsoReportIncident}
                onChange={(e) => setAlsoReportIncident(e.target.checked)}
                className="accent-primary-500"
              />
              Also report as real incident
            </label>
            <button
              type="button"
              onClick={handleSimulateJam}
              disabled={!isRunning || isSimulatingJam}
              className="w-full py-2 px-3 rounded-lg text-xs font-semibold bg-warning/20 hover:bg-warning/30 text-warning border border-warning/40 disabled:opacity-40 transition-colors"
            >
              {isSimulatingJam ? 'Injecting Jam...' : 'Simulate jam on route'}
            </button>
          </div>
        </div>

        {/* Center: Bengaluru Map */}
        <div className="lg:col-span-5 glass-card p-3 flex flex-col min-h-[500px]">
          <div className="flex items-center justify-between mb-2 px-1">
            <span className="text-xs font-semibold text-white">Live Emergency Route Map</span>
            <span className="text-[11px] text-slate-400">Cyan = Active • Dashed = Previous</span>
          </div>
          <div className="flex-1 rounded-xl overflow-hidden border border-dark-400/30 min-h-[450px]">
            <MapContainer
              center={BENGALURU_CENTER}
              zoom={11}
              className="w-full h-full"
              preferCanvas
            >
              <TileLayer
                attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OSM</a> contributors'
                url={tileUrl}
                maxZoom={mapTilerKey ? 20 : 19}
                className={mapTilerKey ? '' : 'dark-osm-tiles'}
              />
              <FitRouteBounds route={activeRoute} />

              {/* Previous Routes (dimmed/dashed) */}
              {previousRoutes.map((prev, rIdx) =>
                prev.segments.map((seg, sIdx) => (
                  <Polyline
                    key={`prev-${rIdx}-${sIdx}`}
                    positions={[seg.from_coord, seg.to_coord]}
                    pathOptions={{ color: '#64748b', weight: 4, opacity: 0.45, dashArray: '6,8' }}
                  />
                ))
              )}

              {/* Active Route */}
              {activeRoute?.segments.map((seg, idx) => (
                <Polyline
                  key={`act-${idx}`}
                  positions={[seg.from_coord, seg.to_coord]}
                  pathOptions={{
                    color: highlightNewRoute ? '#22d3ee' : '#06b6d4',
                    weight: highlightNewRoute ? 7 : 5,
                    opacity: 0.95,
                  }}
                />
              ))}

              {/* Simulated Jam Highlighted Segments & Markers */}
              {simulatedJams.map((jam) => {
                const c1 = nodeCoordsMap[jam.edge_key[0]]
                const c2 = nodeCoordsMap[jam.edge_key[1]]
                return (
                  <div key={jam.id}>
                    {c1 && c2 && (
                      <Polyline
                        positions={[c1, c2]}
                        pathOptions={{ color: '#ef4444', weight: 7, opacity: 0.75, dashArray: '4,6' }}
                      />
                    )}
                    <CircleMarker
                      center={[jam.lat, jam.lng]}
                      radius={9}
                      pathOptions={{ color: '#fff', weight: 2, fillColor: '#ef4444', fillOpacity: 0.9 }}
                    >
                      <Popup>
                        <div className="text-xs">
                          <strong>Simulated Jam ({jam.severity})</strong>
                          <div>{jam.location}</div>
                        </div>
                      </Popup>
                    </CircleMarker>
                  </div>
                )
              })}

              {/* Active DB Incidents */}
              {activeIncidents.map((inc) => {
                const pos = inc.node ? nodeCoordsMap[inc.node] : null
                if (!pos) return null
                return (
                  <CircleMarker
                    key={`inc-${inc.id}`}
                    center={pos}
                    radius={8}
                    pathOptions={{ color: '#fff', weight: 2, fillColor: '#f59e0b', fillOpacity: 0.9 }}
                  >
                    <Popup>
                      <div className="text-xs">
                        <strong>{inc.type} ({inc.severity})</strong>
                        <div>{inc.location}</div>
                      </div>
                    </Popup>
                  </CircleMarker>
                )
              })}

              {/* Moving Ambulance Marker */}
              {ambulancePos && (
                <Marker position={ambulancePos} icon={ambulanceIcon}>
                  <Popup>
                    <div className="text-xs font-semibold">
                      Ambulance ({status})
                    </div>
                  </Popup>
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
              <span className={`text-xs px-2.5 py-0.5 rounded-full border font-medium ${
                status === 'En route' ? 'bg-primary-500/15 text-primary-300 border-primary-500/30' :
                status === 'Rerouting' ? 'bg-warning/15 text-warning border-warning/30' :
                status === 'Arrived' ? 'bg-success/15 text-success border-success/30' :
                status === 'Error' ? 'bg-danger/15 text-danger border-danger/30' :
                'bg-dark-700 text-slate-400 border-dark-400/40'
              }`}>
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

                {/* Ambulance ETA vs Normal Car ETA */}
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
                      {normalCarEtaMin !== null ? `${normalCarEtaMin} min` : 'Blocked / N/A'}
                    </span>
                  </div>
                </div>
              </>
            )}
          </div>

          {/* Reroute History Log */}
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
                      <span>Rerouted at {ev.from_node}</span>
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
