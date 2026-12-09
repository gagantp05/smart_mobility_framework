import React, { useEffect, useState, useRef } from 'react'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { MapContainer, TileLayer, Polyline, CircleMarker, useMap, Marker } from 'react-leaflet'
import { motion, AnimatePresence } from 'framer-motion'
import {
  MapPin, Navigation, Star, Clock, AlertTriangle, Zap,
  TrendingUp, RefreshCw, Leaf, Activity, ActivitySquare, CheckCircle2,
  Route as RouteIcon, Car, Info
} from 'lucide-react'
import toast from 'react-hot-toast'

import { getNodes, getAIRoutes, checkRouteCongestion, GeoResult, AI_Route } from '../services/geoService'

delete (L.Icon.Default.prototype as unknown as Record<string, unknown>)._getIconUrl
L.Icon.Default.mergeOptions({
  iconRetinaUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png',
  iconUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png',
  shadowUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png',
})

const vehicleIcon = L.divIcon({
  html: `<div style="background-color: #3b82f6; width: 14px; height: 14px; border-radius: 50%; border: 3px solid white; box-shadow: 0 0 10px rgba(59,130,246,0.8);"></div>`,
  className: '',
  iconSize: [14, 14],
  iconAnchor: [7, 7],
})

function FitBounds({ route }: { route: AI_Route | null }) {
  const map = useMap()
  useEffect(() => {
    if (route && route.nodes.length > 0) {
      const pts = route.segments.map(s => s.from_coord).concat(route.segments.map(s => s.to_coord))
      if (pts.length > 0) {
        const bounds = L.latLngBounds(pts as [number, number][])
        map.fitBounds(bounds, { padding: [50, 50], duration: 1 })
      }
    }
  }, [route, map])
  return null
}

export default function JourneyPlannerPage() {
  const [nodes, setNodes] = useState<GeoResult[]>([])
  const [srcNode, setSrcNode] = useState<string>('')
  const [dstNode, setDstNode] = useState<string>('')
  const [algorithm, setAlgorithm] = useState<'astar' | 'dijkstra'>('astar')
  
  const [isPlanning, setIsPlanning] = useState(false)
  const [routes, setRoutes] = useState<AI_Route[]>([])
  const [selectedIdx, setSelectedIdx] = useState(0)

  // Simulation state
  const [vehiclePos, setVehiclePos] = useState<[number, number] | null>(null)
  
  useEffect(() => {
    getNodes().then(n => {
      setNodes(n)
      if (n.length >= 2) {
        setSrcNode(n[0].id)
        setDstNode(n[n.length - 1].id)
      }
    })
  }, [])

  const handlePlan = async () => {
    if (!srcNode || !dstNode) { toast.error('Select source and destination'); return }
    if (srcNode === dstNode) { toast.error('Source and destination cannot be the same'); return }
    
    setIsPlanning(true)
    setVehiclePos(null)
    try {
      const fetchedRoutes = await getAIRoutes(srcNode, dstNode, algorithm)
      setRoutes(fetchedRoutes)
      
      // Select the recommended one
      const recommendedIdx = fetchedRoutes.findIndex(r => r.is_recommended)
      setSelectedIdx(recommendedIdx >= 0 ? recommendedIdx : 0)
      
      toast.success(`Routes optimized using ${algorithm === 'astar' ? 'A*' : 'Dijkstra'}`)
    } catch (e: any) {
      toast.error(e.response?.data?.detail || 'Routing failed')
    } finally {
      setIsPlanning(false)
    }
  }

  const activeRoute = routes[selectedIdx] || null

  // Congestion polling for active route
  useEffect(() => {
    if (!activeRoute) return
    const interval = setInterval(async () => {
      try {
        const res = await checkRouteCongestion(activeRoute.route_id)
        if (res.status === 'incident_detected') {
          toast(
            (t) => (
              <div>
                <p className="font-bold text-danger flex items-center gap-2"><AlertTriangle className="w-4 h-4" /> Incident Detected!</p>
                <p className="text-sm mt-1">{res.message}</p>
                <button 
                  onClick={() => { toast.dismiss(t.id); handlePlan() }}
                  className="mt-2 w-full bg-danger/20 hover:bg-danger/30 text-danger border border-danger/50 py-1 rounded text-xs transition-colors"
                >
                  Recalculate Route
                </button>
              </div>
            ),
            { duration: 8000, position: 'top-right' }
          )
        }
      } catch { /* ignore */ }
    }, 15000) // Poll every 15s
    return () => clearInterval(interval)
  }, [activeRoute, algorithm])

  // Vehicle Animation Simulation
  useEffect(() => {
    if (!activeRoute) return
    let progress = 0
    let segmentIdx = 0
    const segments = activeRoute.segments
    if (segments.length === 0) return

    setVehiclePos(segments[0].from_coord)

    const interval = setInterval(() => {
      if (segmentIdx >= segments.length) {
        clearInterval(interval)
        return
      }
      
      const currentSeg = segments[segmentIdx]
      progress += 0.05 // speed multiplier for demo

      if (progress >= 1) {
        progress = 0
        segmentIdx++
        if (segmentIdx < segments.length) {
          setVehiclePos(segments[segmentIdx].from_coord)
        }
      } else {
        const lat = currentSeg.from_coord[0] + (currentSeg.to_coord[0] - currentSeg.from_coord[0]) * progress
        const lng = currentSeg.from_coord[1] + (currentSeg.to_coord[1] - currentSeg.from_coord[1]) * progress
        setVehiclePos([lat, lng])
      }
    }, 100) // 10fps

    return () => clearInterval(interval)
  }, [activeRoute])

  const mapTilerKey = import.meta.env.VITE_MAPTILER_API_KEY
  const tileUrl = mapTilerKey 
    ? `https://api.maptiler.com/maps/dataviz-dark/256/{z}/{x}/{y}.png?key=${mapTilerKey}`
    : 'https://tile.openstreetmap.org/{z}/{x}/{y}.png'

  return (
    <div className="space-y-6 animate-fade-in pb-10">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold text-white tracking-tight flex items-center gap-3">
            <RouteIcon className="w-8 h-8 text-primary-500" /> AI Route Optimization Engine
          </h1>
          <p className="text-sm text-slate-400 mt-1">Simulated Bengaluru Smart City Network utilizing real-time graph algorithms.</p>
        </div>
        
        <div className="flex items-center bg-dark-800 rounded-lg p-1 border border-dark-600">
          <button 
            onClick={() => setAlgorithm('dijkstra')}
            className={`px-4 py-2 text-sm font-semibold rounded-md transition-all ${algorithm === 'dijkstra' ? 'bg-primary-600 text-white shadow-lg shadow-primary-500/20' : 'text-slate-400 hover:text-white'}`}
          >
            Dijkstra (Shortest)
          </button>
          <button 
            onClick={() => setAlgorithm('astar')}
            className={`px-4 py-2 text-sm font-semibold rounded-md transition-all ${algorithm === 'astar' ? 'bg-primary-600 text-white shadow-lg shadow-primary-500/20' : 'text-slate-400 hover:text-white'}`}
          >
            A* (Fastest)
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 h-[75vh]">
        {/* Left Panel */}
        <div className="lg:col-span-3 flex flex-col gap-4 overflow-y-auto custom-scrollbar pr-2 h-full">
          {/* Controls */}
          <div className="glass-card p-5 border border-dark-600 shrink-0">
            <h3 className="text-sm font-bold text-white flex items-center gap-2 mb-4 uppercase tracking-wider">
              <MapPin className="w-4 h-4 text-primary-400" /> Select Nodes
            </h3>
            
            <div className="space-y-4">
              <div>
                <label className="text-xs text-slate-400 mb-1 block">Origin</label>
                <select 
                  value={srcNode} onChange={e => setSrcNode(e.target.value)}
                  className="w-full bg-dark-800 border border-dark-500 rounded-lg px-3 py-2 text-sm text-white focus:border-primary-500 focus:outline-none"
                >
                  {nodes.map(n => <option key={n.id} value={n.id}>{n.name}</option>)}
                </select>
              </div>
              
              <div className="flex justify-center -my-3 relative z-10 pointer-events-none">
                <div className="w-8 h-8 rounded-full bg-dark-700 border-2 border-dark-800 flex items-center justify-center text-slate-500">
                  <RefreshCw className="w-3.5 h-3.5" />
                </div>
              </div>

              <div>
                <label className="text-xs text-slate-400 mb-1 block">Destination</label>
                <select 
                  value={dstNode} onChange={e => setDstNode(e.target.value)}
                  className="w-full bg-dark-800 border border-dark-500 rounded-lg px-3 py-2 text-sm text-white focus:border-primary-500 focus:outline-none"
                >
                  {nodes.map(n => <option key={n.id} value={n.id}>{n.name}</option>)}
                </select>
              </div>
              
              <button 
                onClick={handlePlan} disabled={isPlanning}
                className="w-full btn-primary py-3 relative overflow-hidden group"
              >
                <div className="absolute inset-0 bg-gradient-to-r from-primary-600 to-cyan-500 opacity-0 group-hover:opacity-100 transition-opacity"></div>
                <span className="relative flex items-center gap-2 justify-center">
                  {isPlanning ? <ActivitySquare className="w-5 h-5 animate-spin" /> : <Zap className="w-5 h-5" />}
                  {isPlanning ? 'Computing Graph...' : 'Optimize Route'}
                </span>
              </button>
            </div>
          </div>

          {/* Route Options */}
          <AnimatePresence mode="wait">
            {routes.length > 0 && (
              <motion.div 
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                className="space-y-3 flex-1 overflow-y-auto custom-scrollbar"
              >
                {routes.map((route, i) => (
                  <motion.div 
                    key={route.route_id}
                    whileHover={{ scale: 1.02 }}
                    whileTap={{ scale: 0.98 }}
                    onClick={() => setSelectedIdx(i)}
                    className={`p-4 rounded-xl border cursor-pointer transition-all relative overflow-hidden ${
                      selectedIdx === i 
                        ? 'bg-dark-800 border-primary-500 shadow-[0_0_15px_rgba(6,182,212,0.15)]' 
                        : 'bg-dark-800/50 border-dark-600 hover:border-dark-400'
                    }`}
                  >
                    {route.is_recommended && (
                      <div className="absolute top-0 right-0 bg-primary-500/20 text-primary-400 text-[10px] font-bold px-2 py-0.5 rounded-bl-lg flex items-center gap-1">
                        <Star className="w-3 h-3" /> Recommended
                      </div>
                    )}
                    
                    <div className="flex items-center gap-3 mb-3">
                      <div className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 ${
                        route.label === 'Fastest' ? 'bg-blue-500/20 text-blue-400' :
                        route.label === 'Shortest' ? 'bg-purple-500/20 text-purple-400' :
                        'bg-green-500/20 text-green-400'
                      }`}>
                        {route.label === 'Fastest' ? <Zap className="w-5 h-5" /> :
                         route.label === 'Shortest' ? <MapPin className="w-5 h-5" /> :
                         <Leaf className="w-5 h-5" />}
                      </div>
                      <div>
                        <h4 className="font-bold text-white text-base">{route.label}</h4>
                        <p className="text-xs text-slate-400">{route.eta_minutes} min • {route.distance_km} km</p>
                      </div>
                    </div>
                    
                    <div className="grid grid-cols-2 gap-2 mt-2">
                      <div className="bg-dark-900/50 rounded p-1.5 flex flex-col items-center border border-dark-700">
                        <span className="text-[10px] text-slate-500">Traffic</span>
                        <span className={`text-xs font-bold ${route.congestion_percent > 60 ? 'text-danger' : route.congestion_percent > 30 ? 'text-warning' : 'text-success'}`}>
                          {route.congestion_percent}%
                        </span>
                      </div>
                      <div className="bg-dark-900/50 rounded p-1.5 flex flex-col items-center border border-dark-700">
                        <span className="text-[10px] text-slate-500">Efficiency</span>
                        <span className="text-xs font-bold text-slate-300">{route.confidence}%</span>
                      </div>
                    </div>
                  </motion.div>
                ))}
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Map Area */}
        <div className="lg:col-span-6 glass-card border border-dark-600 overflow-hidden relative shadow-2xl h-full rounded-2xl">
          <MapContainer center={[12.9716, 77.5946]} zoom={11} zoomControl={false} className="w-full h-full" preferCanvas>
            <TileLayer
              attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OSM</a> contributors'
              url={tileUrl}
              maxZoom={mapTilerKey ? 20 : 19}
              className={mapTilerKey ? '' : 'dark-osm-tiles'}
            />
            <FitBounds route={activeRoute} />

            {/* Inactive routes (ghosts) */}
            {routes.map((route, i) => {
              if (i === selectedIdx) return null
              return route.segments.map((seg, sIdx) => (
                <Polyline 
                  key={`ghost-${i}-${sIdx}`}
                  positions={[seg.from_coord, seg.to_coord]}
                  pathOptions={{ color: '#475569', weight: 4, opacity: 0.3, dashArray: '5,10' }}
                />
              ))
            })}

            {/* Active Route Segments (Color coded by congestion) */}
            {activeRoute && activeRoute.segments.map((seg, i) => {
              const color = seg.congestion === 'low' ? '#22c55e' : 
                            seg.congestion === 'moderate' ? '#eab308' : '#ef4444'
              return (
                <Polyline 
                  key={`active-${i}`}
                  positions={[seg.from_coord, seg.to_coord]}
                  pathOptions={{ color, weight: 6, opacity: 0.9, lineCap: 'round' }}
                >
                  <Marker position={seg.from_coord} icon={L.divIcon({ html: `<div style="width:8px;height:8px;background:${color};border-radius:50%;border:2px solid #fff;"></div>`, className: '' })} />
                </Polyline>
              )
            })}
            
            {/* End nodes for active route */}
            {activeRoute && activeRoute.segments.length > 0 && (
              <Marker position={activeRoute.segments[activeRoute.segments.length-1].to_coord} icon={L.divIcon({ html: `<div style="width:12px;height:12px;background:#ef4444;border-radius:50%;border:2px solid #fff;"></div>`, className: '' })} />
            )}

            {/* Moving Vehicle */}
            {vehiclePos && <Marker position={vehiclePos} icon={vehicleIcon} zIndexOffset={1000} />}
            
          </MapContainer>
          
          {/* Map overlay legend */}
          <div className="absolute bottom-4 left-4 z-[1000] bg-dark-900/80 backdrop-blur border border-dark-600 p-2 rounded-lg flex items-center gap-3 text-[10px] font-medium text-slate-300 shadow-xl">
            <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-success"></span> Clear</span>
            <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-warning"></span> Moderate</span>
            <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-danger"></span> Heavy Traffic</span>
          </div>
        </div>

        {/* Right Panel - Live Analytics */}
        <div className="lg:col-span-3 flex flex-col gap-4 h-full">
          {activeRoute ? (
            <div className="glass-card p-5 border border-dark-600 h-full flex flex-col shadow-2xl relative overflow-hidden rounded-2xl">
              <div className="absolute top-0 right-0 w-32 h-32 bg-primary-500/10 blur-[50px] rounded-full pointer-events-none"></div>
              
              <h3 className="text-sm font-bold text-white flex items-center gap-2 mb-6 uppercase tracking-wider relative z-10">
                <Activity className="w-4 h-4 text-primary-400" /> Live Analytics
              </h3>

              <div className="space-y-6 flex-1 relative z-10">
                {/* Big Metric */}
                <div className="bg-dark-800/80 border border-dark-500 p-4 rounded-xl flex items-center justify-between shadow-inner">
                  <div>
                    <p className="text-xs text-slate-400 font-medium mb-1">Estimated Arrival</p>
                    <p className="text-3xl font-black text-white">{activeRoute.eta_minutes} <span className="text-lg text-slate-500">min</span></p>
                  </div>
                  <Clock className="w-10 h-10 text-primary-500 opacity-80" />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="bg-dark-800/50 border border-dark-600 p-3 rounded-xl">
                    <p className="text-[10px] text-slate-500 font-medium mb-1">Total Distance</p>
                    <p className="text-lg font-bold text-white">{activeRoute.distance_km} <span className="text-xs text-slate-400">km</span></p>
                  </div>
                  <div className="bg-dark-800/50 border border-dark-600 p-3 rounded-xl">
                    <p className="text-[10px] text-slate-500 font-medium mb-1">Avg Speed</p>
                    <p className="text-lg font-bold text-white">{Math.round((activeRoute.distance_km / (activeRoute.eta_minutes/60)) || 0)} <span className="text-xs text-slate-400">km/h</span></p>
                  </div>
                </div>

                <div>
                  <h4 className="text-xs font-bold text-slate-400 mb-3 uppercase tracking-wider">Environmental Impact</h4>
                  <div className="space-y-3">
                    <div className="flex items-center justify-between text-sm">
                      <span className="flex items-center gap-2 text-slate-300"><Leaf className="w-4 h-4 text-success" /> CO2 Emissions</span>
                      <span className="font-bold text-white">{activeRoute.co2_grams} g</span>
                    </div>
                    <div className="w-full bg-dark-700 h-1.5 rounded-full overflow-hidden">
                      <motion.div 
                        initial={{ width: 0 }}
                        animate={{ width: `${Math.min((activeRoute.co2_grams/5000)*100, 100)}%` }}
                        className="bg-success h-full"
                      />
                    </div>
                    
                    <div className="flex items-center justify-between text-sm mt-3">
                      <span className="flex items-center gap-2 text-slate-300"><Car className="w-4 h-4 text-blue-400" /> Fuel Consumed</span>
                      <span className="font-bold text-white">{activeRoute.fuel_litres} L</span>
                    </div>
                  </div>
                </div>

                <div>
                  <h4 className="text-xs font-bold text-slate-400 mb-3 uppercase tracking-wider">AI Recommendation Engine</h4>
                  <div className="bg-dark-900/60 p-3 rounded-xl border border-primary-500/20 shadow-inner">
                    <div className="flex items-center gap-3 mb-3">
                      <div className="w-12 h-12 rounded-full border-4 border-dark-600 flex items-center justify-center shrink-0 border-t-primary-500 transform -rotate-45 relative">
                        <div className="absolute inset-0 bg-primary-500/10 rounded-full animate-ping"></div>
                        <span className="text-sm font-bold text-white transform rotate-45">{activeRoute.confidence}%</span>
                      </div>
                      <p className="text-xs text-slate-300 leading-relaxed">
                        AI Confidence Score based on LSTM predictive models and real-time sensor fusion.
                      </p>
                    </div>
                    
                    <div className="space-y-2 text-xs">
                      <div className="flex items-center gap-2 text-emerald-400">
                        <CheckCircle2 className="w-4 h-4" /> 
                        <span>Highly efficient route identified</span>
                      </div>
                      <div className="flex items-center gap-2 text-blue-400">
                        <CheckCircle2 className="w-4 h-4" /> 
                        <span>{activeRoute.is_recommended ? 'Optimal AI-selected path' : 'Standard heuristic path'}</span>
                      </div>
                      {activeRoute.congestion_percent < 40 && (
                        <div className="flex items-center gap-2 text-purple-400">
                          <CheckCircle2 className="w-4 h-4" /> 
                          <span>Low congestion predicted</span>
                        </div>
                      )}
                      {activeRoute.congestion_percent >= 40 && (
                        <div className="flex items-center gap-2 text-warning">
                          <AlertTriangle className="w-4 h-4" /> 
                          <span>Moderate congestion on route</span>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <div className="glass-card p-5 border border-dark-600 h-full flex flex-col items-center justify-center text-center shadow-2xl rounded-2xl">
              <Info className="w-12 h-12 text-dark-400 mb-4" />
              <h3 className="text-lg font-bold text-white mb-2">Awaiting Computation</h3>
              <p className="text-sm text-slate-400 max-w-[200px]">Select an origin and destination to generate real-time AI analytics.</p>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
