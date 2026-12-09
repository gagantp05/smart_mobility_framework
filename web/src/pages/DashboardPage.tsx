import React, { useState, useEffect } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import {
  AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer,
  CartesianGrid, BarChart, Bar
} from 'recharts'
import {
  Car, AlertTriangle, Activity, CloudRain, Wind, ShieldCheck, 
  Server, Database, Zap, MapPin, Target, Leaf, Radio, Clock, Route,
  TrendingUp, TrendingDown, BellRing
} from 'lucide-react'
import toast from 'react-hot-toast'
import api from '../services/api'

// -- Types --
interface SimEvent {
  type: 'info' | 'warning' | 'critical' | 'success' | 'alert' | 'error'
  msg: string
}

interface SimState {
  timestamp: string
  metrics: {
    total_vehicles: number
    avg_speed: number
    avg_congestion: number
    active_incidents: number
    aqi: number
    co2_emissions: number
  }
  system: {
    backend_health: number
    ml_health: number
    sensor_connectivity: number
    failed_signals: number
    total_signals: number
    weather: string
  }
  route_analytics: {
    fastest_route_pct: number
    time_saved_hrs: number
    traffic_opt_score: number
    fuel_efficiency: number
    eco_score: number
  }
  signals: {
    red: number
    yellow: number
    green: number
    junction_health: number
  }
  predictions: {
    high_risk_zones: string[]
    future_spikes: string[]
    ai_recommendations: string[]
    travel_delay_mins: number
  }
  weather_impact: {
    rain_impact: number
    fog_impact: number
    slowdown_probability: number
  }
  events: SimEvent[]
}

interface PredData {
  time: string
  historical: number | null
  predicted: number | null
}

interface ModelMetrics {
  [key: string]: {
    mse: number
    accuracy: number
  }
}

function getEventColor(type: string) {
  switch(type) {
    case 'critical': return 'text-red-400 bg-red-500/10 border-red-500/30'
    case 'error': return 'text-red-500 bg-red-500/10 border-red-500/30'
    case 'warning': return 'text-amber-400 bg-amber-500/10 border-amber-500/30'
    case 'alert': return 'text-orange-400 bg-orange-500/10 border-orange-500/30'
    case 'success': return 'text-emerald-400 bg-emerald-500/10 border-emerald-500/30'
    default: return 'text-blue-400 bg-blue-500/10 border-blue-500/30'
  }
}

export default function DashboardPage() {
  const [sim, setSim] = useState<SimState | null>(null)
  const [predChart, setPredChart] = useState<PredData[]>([])
  const [modelMetrics, setModelMetrics] = useState<ModelMetrics | null>(null)
  const [signalOpt, setSignalOpt] = useState<any[]>([])
  const [accidentRisks, setAccidentRisks] = useState<any[]>([])
  const [routeRecs, setRouteRecs] = useState<any[]>([])
  const [isRetraining, setIsRetraining] = useState(false)
  
  const fetchSim = async () => {
    try {
      const res = await api.get('/traffic/dashboard-live')
      setSim(res.data)
    } catch { /* */ }
  }

  const fetchPred = async () => {
    try {
      const res = await api.get('/traffic/prediction-chart')
      setPredChart(res.data)
      
      const metricsRes = await api.get('/prediction/compare-models')
      if (metricsRes.data && !metricsRes.data.error) {
        setModelMetrics(metricsRes.data)
      }
      
      const sigRes = await api.get('/prediction/signal-optimization')
      setSignalOpt(sigRes.data || [])
      
      const accRes = await api.get('/prediction/accident-risk')
      setAccidentRisks(accRes.data || [])
      
      const recRes = await api.get('/prediction/recommend-route')
      setRouteRecs(recRes.data || [])
    } catch { /* */ }
  }

  const handleRetrain = async () => {
    setIsRetraining(true)
    const toastId = toast.loading('Retraining AI Engine with live simulated data...')
    try {
      await api.post('/prediction/retrain')
      toast.success('AI Engine retrained successfully!', { id: toastId })
      fetchPred()
    } catch {
      toast.error('Failed to retrain AI Engine', { id: toastId })
    } finally {
      setIsRetraining(false)
    }
  }

  useEffect(() => {
    fetchSim()
    fetchPred()
    const liveInterval = setInterval(fetchSim, 2000)
    const predInterval = setInterval(fetchPred, 60000)
    return () => {
      clearInterval(liveInterval)
      clearInterval(predInterval)
    }
  }, [])

  if (!sim) {
    return (
      <div className="flex h-screen items-center justify-center">
        <div className="w-8 h-8 border-4 border-primary-500 border-t-transparent rounded-full animate-spin shadow-glow-cyan"></div>
      </div>
    )
  }

  const { metrics, system, events, route_analytics, signals, predictions, weather_impact } = sim

  return (
    <div className="space-y-6 animate-fade-in pb-10">
      
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-black text-white tracking-tight flex items-center gap-3">
            <Radio className="w-8 h-8 text-primary-500 animate-pulse-glow" /> AI Command Center
          </h1>
          <p className="text-sm text-slate-400 mt-1 uppercase tracking-widest font-bold">Real-time metropolitan traffic intelligence</p>
        </div>
        
        <div className="flex items-center gap-4">
          <button 
            onClick={handleRetrain} 
            disabled={isRetraining}
            className="px-3 py-1.5 bg-purple-500/10 border border-purple-500/30 rounded-lg text-xs font-bold text-purple-400 hover:bg-purple-500/20 transition-all shadow-glow-purple disabled:opacity-50 flex items-center gap-2"
          >
            {isRetraining ? <div className="w-3 h-3 border-2 border-purple-400 border-t-transparent rounded-full animate-spin"></div> : <Target className="w-3 h-3" />}
            {isRetraining ? 'RETRAINING...' : 'RETRAIN AI ENGINE'}
          </button>
          <div className="flex items-center gap-4 bg-dark-800 rounded-lg p-2 border border-dark-600 shadow-inner">
          <div className="flex flex-col items-end">
            <span className="text-[10px] text-slate-500 uppercase tracking-wider font-bold">Sim Time</span>
            <span className="text-sm text-primary-400 font-mono">{new Date(sim.timestamp).toLocaleTimeString()}</span>
          </div>
          <div className="w-px h-8 bg-dark-600"></div>
          <div className="flex flex-col items-end">
            <span className="text-[10px] text-slate-500 uppercase tracking-wider font-bold">Status</span>
            <span className="text-sm text-emerald-400 font-bold flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span> ONLINE
            </span>
          </div>
        </div>
      </div>
    </div>


      {/* Main KPI Ribbon (7 Items) */}
      <div className="grid grid-cols-2 md:grid-cols-4 xl:grid-cols-7 gap-3">
        {[
          { title: "Active Vehicles", val: metrics.total_vehicles, icon: Car, color: "text-blue-400", bg: "bg-blue-500/20", unit: "" },
          { title: "Avg Speed", val: metrics.avg_speed, icon: Zap, color: "text-emerald-400", bg: "bg-emerald-500/20", unit: "km/h" },
          { title: "Network Congestion", val: metrics.avg_congestion, icon: Activity, color: metrics.avg_congestion > 70 ? "text-red-400" : "text-amber-400", bg: metrics.avg_congestion > 70 ? "bg-red-500/20" : "bg-amber-500/20", unit: "%" },
          { title: "Active Incidents", val: metrics.active_incidents, icon: AlertTriangle, color: metrics.active_incidents > 2 ? "text-red-500 animate-pulse-glow" : "text-amber-500", bg: metrics.active_incidents > 2 ? "bg-red-500/20" : "bg-amber-500/20", unit: "" },
          { title: "Route Efficiency", val: route_analytics.traffic_opt_score, icon: Route, color: "text-purple-400", bg: "bg-purple-500/20", unit: "%" },
          { title: "Eco Score", val: route_analytics.eco_score, icon: Leaf, color: "text-emerald-400", bg: "bg-emerald-500/20", unit: "/100" },
          { title: "AQI Index", val: metrics.aqi, icon: CloudRain, color: metrics.aqi > 100 ? "text-orange-400" : "text-sky-400", bg: metrics.aqi > 100 ? "bg-orange-500/20" : "bg-sky-500/20", unit: "" },
        ].map((kpi, i) => (
          <div key={i} className="glass-card p-4 relative overflow-hidden group border-dark-600">
            <div className="absolute top-0 right-0 w-16 h-16 bg-white opacity-[0.02] rounded-bl-full group-hover:scale-110 transition-transform"></div>
            <div className="flex justify-between items-start mb-2">
              <h3 className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">{kpi.title}</h3>
              <div className={`p-1.5 rounded-lg ${kpi.bg}`}>
                <kpi.icon className={`w-3.5 h-3.5 ${kpi.color}`} />
              </div>
            </div>
            <p className="text-2xl font-black text-white flex items-baseline gap-1">
              {kpi.val} <span className="text-xs text-slate-500">{kpi.unit}</span>
            </p>
          </div>
        ))}
      </div>

      {/* Grid Row 2: AI Chart & Control Feed */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        
        {/* AI Prediction Chart */}
        <div className="xl:col-span-2 glass-card p-6 border-primary-500/30 shadow-glow-cyan relative overflow-hidden">
          <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-primary-600 via-cyan-400 to-transparent"></div>
          <div className="flex items-center justify-between mb-6">
            <div>
              <h3 className="text-lg font-bold text-white flex items-center gap-2">
                <Target className="w-5 h-5 text-primary-400" /> AI Traffic Prediction Engine
              </h3>
              <p className="text-xs text-slate-400 mt-1">Real-time congestion forecasting and historical analysis</p>
            </div>
            <span className="px-2.5 py-1 rounded bg-primary-500/10 border border-primary-500/30 text-[10px] font-bold text-primary-400 uppercase animate-pulse">Model Active</span>
          </div>
          
          <div className="h-[250px] w-full mt-4">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={predChart} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                <defs>
                  <linearGradient id="histGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.4}/>
                    <stop offset="95%" stopColor="#3b82f6" stopOpacity={0}/>
                  </linearGradient>
                  <linearGradient id="predGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#8b5cf6" stopOpacity={0.4}/>
                    <stop offset="95%" stopColor="#8b5cf6" stopOpacity={0}/>
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" vertical={false} />
                <XAxis dataKey="time" stroke="#64748b" fontSize={10} tickLine={false} axisLine={false} />
                <YAxis stroke="#64748b" fontSize={10} tickLine={false} axisLine={false} domain={[0, 100]} tickFormatter={v => `${v}%`} />
                <Tooltip 
                  contentStyle={{ background: '#0f172a', border: '1px solid #1e293b', borderRadius: '8px' }}
                  itemStyle={{ fontSize: '12px', fontWeight: 'bold' }}
                  labelStyle={{ color: '#94a3b8', fontSize: '10px' }}
                />
                <Area type="monotone" dataKey="historical" stroke="#3b82f6" strokeWidth={3} fill="url(#histGrad)" name="Historical" isAnimationActive={false} />
                <Area type="monotone" dataKey="predicted" stroke="#8b5cf6" strokeWidth={3} strokeDasharray="5 5" fill="url(#predGrad)" name="AI Predicted" isAnimationActive={false} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Live Event Stream */}
        <div className="glass-card p-0 flex flex-col h-full overflow-hidden border border-dark-600">
          <div className="p-4 border-b border-dark-600 bg-dark-800/80 flex justify-between items-center">
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <Radio className="w-4 h-4 text-warning" /> City Event Feed
            </h3>
            <span className="relative flex h-2 w-2">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-warning opacity-75"></span>
              <span className="relative inline-flex rounded-full h-2 w-2 bg-warning"></span>
            </span>
          </div>
          <div className="flex-1 overflow-hidden relative p-4 bg-dark-900/50 min-h-[250px]">
            <div className="space-y-3">
              <AnimatePresence>
                {events.map((ev, i) => (
                  <motion.div
                    key={ev.msg + i}
                    initial={{ opacity: 0, x: 20 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, scale: 0.9 }}
                    className={`p-3 rounded-lg border text-sm flex gap-3 items-start ${getEventColor(ev.type)} shadow-sm bg-opacity-20 backdrop-blur-md`}
                  >
                    <div className="w-1.5 h-1.5 rounded-full bg-current mt-1.5 shrink-0 animate-pulse"></div>
                    <span className="text-slate-100 font-medium">{ev.msg}</span>
                  </motion.div>
                ))}
              </AnimatePresence>
            </div>
            <div className="absolute bottom-0 left-0 right-0 h-16 bg-gradient-to-t from-dark-900 to-transparent pointer-events-none"></div>
          </div>
        </div>
      </div>

      {/* Grid Row 2.5: ML Visualization Panel */}
      {modelMetrics && (
        <div className="glass-card p-6 border-purple-500/30 shadow-glow-purple relative overflow-hidden">
          <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-purple-600 via-pink-400 to-transparent"></div>
          <div className="flex items-center justify-between mb-6">
            <div>
              <h3 className="text-lg font-bold text-white flex items-center gap-2">
                <Database className="w-5 h-5 text-purple-400" /> ML Visualization Panel
              </h3>
              <p className="text-xs text-slate-400 mt-1">Live training accuracy and prediction confidence across models</p>
            </div>
          </div>
          
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            {Object.entries(modelMetrics).map(([name, metrics]) => (
              <div key={name} className="bg-dark-800/80 p-4 rounded-xl border border-dark-600">
                <h4 className="text-xs font-bold text-slate-300 uppercase tracking-wide mb-3 flex items-center gap-2">
                  <Activity className={`w-4 h-4 ${name === 'lstm' ? 'text-pink-400 animate-pulse' : 'text-blue-400'}`} />
                  {name.replace('_', ' ')}
                </h4>
                <div className="space-y-3">
                  <div>
                    <div className="flex justify-between text-[10px] text-slate-400 font-bold uppercase mb-1">
                      <span>Accuracy</span>
                      <span className={metrics.accuracy > 85 ? 'text-emerald-400' : 'text-amber-400'}>{metrics.accuracy}%</span>
                    </div>
                    <div className="w-full bg-dark-700 h-1.5 rounded-full overflow-hidden">
                      <motion.div initial={{ width: 0 }} animate={{ width: `${metrics.accuracy}%` }} className={`h-full ${metrics.accuracy > 85 ? 'bg-emerald-500' : 'bg-amber-500'}`} />
                    </div>
                  </div>
                  <div>
                    <div className="flex justify-between text-[10px] text-slate-400 font-bold uppercase mb-1">
                      <span>MSE (Loss)</span>
                      <span className="text-white">{metrics.mse}</span>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Grid Row 3: Analytics Panels */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-6">
        
        {/* Environment & Pollution */}
        <div className="glass-card p-5 border border-dark-600 relative overflow-hidden group">
          <div className="absolute -right-10 -top-10 w-32 h-32 bg-emerald-500/10 rounded-full blur-3xl group-hover:bg-emerald-500/20 transition-all"></div>
          <h3 className="text-sm font-bold text-white flex items-center gap-2 mb-5">
            <Leaf className="w-4 h-4 text-emerald-400" /> Environment Analytics
          </h3>
          <div className="space-y-4">
            <div>
              <div className="flex justify-between items-end mb-2">
                <span className="text-xs text-slate-400 font-bold uppercase">City AQI</span>
                <span className={`text-xl font-black ${metrics.aqi > 100 ? 'text-orange-400' : 'text-emerald-400'}`}>{metrics.aqi}</span>
              </div>
              <div className="h-2 w-full bg-dark-700 rounded-full overflow-hidden flex relative">
                <div className="h-full bg-emerald-500" style={{ width: '33%' }}></div>
                <div className="h-full bg-yellow-500" style={{ width: '33%' }}></div>
                <div className="h-full bg-red-500" style={{ width: '34%' }}></div>
                <div className="absolute h-4 w-1 bg-white top-[-4px] transition-all duration-1000 shadow-[0_0_5px_rgba(255,255,255,0.8)]" style={{ left: `${Math.min((metrics.aqi/300)*100, 100)}%` }}></div>
              </div>
            </div>
            <div className="bg-dark-800/80 p-3 rounded-lg border border-dark-600 flex justify-between items-center">
              <div>
                <p className="text-[10px] text-slate-500 font-bold uppercase mb-0.5">CO₂ Emissions</p>
                <p className="text-lg font-bold text-white">{metrics.co2_emissions} <span className="text-xs text-slate-400 font-normal">T/hr</span></p>
              </div>
              <div className="w-8 h-8 rounded-full bg-dark-700 flex items-center justify-center">
                <CloudRain className="w-4 h-4 text-slate-400" />
              </div>
            </div>
          </div>
        </div>

        {/* Smart Signal Monitoring */}
        <div className="glass-card p-5 border border-dark-600 relative overflow-hidden">
          <h3 className="text-sm font-bold text-white flex items-center gap-2 mb-5">
            <Target className="w-4 h-4 text-primary-400" /> Smart Signal Mon
          </h3>
          <div className="flex justify-between items-center mb-4">
            <div className="flex gap-2">
              {/* Traffic Lights */}
              <div className="bg-dark-800 p-1.5 rounded-full border border-dark-600 flex flex-col gap-1.5">
                <div className={`w-3 h-3 rounded-full ${signals.red > 0 ? 'bg-red-500 shadow-[0_0_8px_rgba(239,68,68,0.8)]' : 'bg-red-900/30'}`}></div>
                <div className={`w-3 h-3 rounded-full ${signals.yellow > 0 ? 'bg-yellow-500 shadow-[0_0_8px_rgba(234,179,8,0.8)]' : 'bg-yellow-900/30'}`}></div>
                <div className={`w-3 h-3 rounded-full ${signals.green > 0 ? 'bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.8)]' : 'bg-emerald-900/30'}`}></div>
              </div>
              <div className="flex flex-col justify-between text-xs font-bold text-slate-400 py-1">
                <span className="text-red-400">{signals.red}</span>
                <span className="text-yellow-400">{signals.yellow}</span>
                <span className="text-emerald-400">{signals.green}</span>
              </div>
            </div>
            
            <div className="text-right">
              <p className="text-[10px] text-slate-500 font-bold uppercase mb-1">Junction Health</p>
              <p className="text-2xl font-black text-white">{signals.junction_health}%</p>
            </div>
          </div>
          <div className="bg-dark-800/80 p-2.5 rounded-lg border border-dark-600">
            {signalOpt.length > 0 ? (
              <div className="flex justify-between items-center">
                <div>
                  <p className="text-[10px] text-slate-500 font-bold uppercase mb-1">AI Optimized Signal</p>
                  <p className="text-sm font-bold text-emerald-400">{signalOpt[0].junction}</p>
                </div>
                <div className="text-right">
                  <p className="text-xs text-white"><span className="text-emerald-400 font-bold">{signalOpt[0].recommended_green_sec}s</span> green</p>
                  <p className="text-[10px] text-slate-400">Est. {signalOpt[0].time_saved_est}s saved</p>
                </div>
              </div>
            ) : (
              <>
                <p className="text-[10px] text-slate-500 font-bold uppercase mb-1">Failed Units</p>
                <p className={`text-sm font-bold ${system.failed_signals > 0 ? 'text-red-400 animate-pulse' : 'text-emerald-400'}`}>
                  {system.failed_signals > 0 ? `${system.failed_signals} Requires Maintenance` : 'All Systems Operational'}
                </p>
              </>
            )}
          </div>
        </div>

        {/* AI Predictions */}
        <div className="glass-card p-5 border border-dark-600">
          <h3 className="text-sm font-bold text-white flex items-center gap-2 mb-4">
            <Activity className="w-4 h-4 text-purple-400" /> AI Insights
          </h3>
          <div className="space-y-3">
            <div>
              <p className="text-[10px] text-slate-500 font-bold uppercase mb-1">High Risk Zones</p>
              <div className="flex flex-wrap gap-1.5">
                {predictions.high_risk_zones.map(z => (
                  <span key={z} className="px-2 py-0.5 bg-red-500/10 border border-red-500/20 rounded text-[10px] text-red-400 font-medium">{z}</span>
                ))}
              </div>
            </div>
            <div>
              <p className="text-[10px] text-slate-500 font-bold uppercase mb-1">AI Route Recommendations</p>
              <div className="flex flex-col gap-2 mt-2">
                {routeRecs.slice(0, 2).map((r, i) => (
                  <div key={i} className="bg-dark-800 p-2 rounded border border-dark-600 flex justify-between items-center">
                    <div>
                      <span className="text-xs text-white block">{r.route_name}</span>
                      <span className="text-[10px] text-purple-400">{r.recommendation}</span>
                    </div>
                    <div className="text-right">
                      <span className="text-xs font-bold text-emerald-400 block">{r.estimated_time_mins} mins</span>
                      <span className="text-[10px] text-slate-400">{r.ai_confidence_percent}% confidence</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Route Efficiency */}
        <div className="glass-card p-5 border border-dark-600">
          <h3 className="text-sm font-bold text-white flex items-center gap-2 mb-4">
            <TrendingUp className="w-4 h-4 text-blue-400" /> Journey Analytics
          </h3>
          <div className="space-y-4">
            <div>
              <div className="flex justify-between text-xs mb-1">
                <span className="text-slate-400">Fastest Route %</span>
                <span className="text-white font-bold">{route_analytics.fastest_route_pct}%</span>
              </div>
              <div className="w-full bg-dark-700 h-1.5 rounded-full overflow-hidden">
                <div className="h-full bg-blue-500" style={{ width: `${route_analytics.fastest_route_pct}%` }}></div>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div className="bg-dark-800/80 p-2.5 rounded-lg border border-dark-600 text-center">
                <p className="text-[10px] text-slate-500 font-bold uppercase mb-0.5">Time Saved</p>
                <p className="text-sm font-bold text-emerald-400">{route_analytics.time_saved_hrs}h</p>
              </div>
              <div className="bg-dark-800/80 p-2.5 rounded-lg border border-dark-600 text-center">
                <p className="text-[10px] text-slate-500 font-bold uppercase mb-0.5">Avg Efficiency</p>
                <p className="text-sm font-bold text-primary-400">{route_analytics.fuel_efficiency} <span className="text-[10px]">km/l</span></p>
              </div>
            </div>
          </div>
        </div>

      </div>

      {/* Grid Row 4: System & Weather */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        
        {/* System Health */}
        <div className="glass-card p-5 border border-dark-600">
          <h3 className="text-sm font-bold text-white flex items-center gap-2 mb-4">
            <Server className="w-4 h-4 text-primary-400" /> Infrastructure
          </h3>
          <div className="space-y-3">
            {[
              { label: 'Backend APIs', val: system.backend_health, icon: Database },
              { label: 'ML Prediction Engine', val: system.ml_health, icon: Target },
              { label: 'Sensor Network', val: system.sensor_connectivity, icon: Radio },
            ].map((sys, i) => (
              <div key={i}>
                <div className="flex justify-between text-xs mb-1.5">
                  <span className="text-slate-300 flex items-center gap-1.5"><sys.icon className="w-3.5 h-3.5 text-slate-500" /> {sys.label}</span>
                  <span className={`font-bold ${sys.val < 90 ? 'text-warning animate-pulse' : 'text-success'}`}>{sys.val}%</span>
                </div>
                <div className="w-full bg-dark-700 h-1.5 rounded-full overflow-hidden">
                  <motion.div 
                    initial={{ width: 0 }}
                    animate={{ width: `${sys.val}%` }}
                    className={`h-full ${sys.val < 90 ? 'bg-warning' : 'bg-success'}`}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Weather Intelligence */}
        <div className="glass-card p-5 border border-dark-600">
          <h3 className="text-sm font-bold text-white flex items-center gap-2 mb-4">
            <CloudRain className="w-4 h-4 text-sky-400" /> Weather Intelligence
          </h3>
          <div className="flex gap-4 items-center">
            <div className="bg-dark-800/80 p-4 rounded-xl border border-dark-600 flex flex-col items-center justify-center flex-1">
              {system.weather === 'Clear' ? <Wind className="w-8 h-8 text-sky-400 mb-2" /> : <CloudRain className="w-8 h-8 text-blue-500 mb-2" />}
              <p className="text-sm font-bold text-white">{system.weather}</p>
            </div>
            <div className="flex-1 space-y-3">
              <div>
                <div className="flex justify-between text-[10px] text-slate-400 font-bold uppercase mb-1">
                  <span>Rain Impact</span>
                  <span>{weather_impact.rain_impact}%</span>
                </div>
                <div className="w-full bg-dark-700 h-1 rounded-full"><div className="h-full bg-blue-500 rounded-full" style={{ width: `${weather_impact.rain_impact}%` }}></div></div>
              </div>
              <div>
                <div className="flex justify-between text-[10px] text-slate-400 font-bold uppercase mb-1">
                  <span>Slowdown Prob.</span>
                  <span className="text-warning">{weather_impact.slowdown_probability}%</span>
                </div>
                <div className="w-full bg-dark-700 h-1 rounded-full"><div className="h-full bg-warning rounded-full" style={{ width: `${weather_impact.slowdown_probability}%` }}></div></div>
              </div>
            </div>
          </div>
        </div>

        {/* Control Center Alerts */}
        <div className="glass-card p-5 border border-red-500/30 bg-red-500/5 relative overflow-hidden">
          <div className="absolute top-0 right-0 p-3 opacity-10">
            <BellRing className="w-24 h-24 text-red-500" />
          </div>
          <h3 className="text-sm font-bold text-red-400 flex items-center gap-2 mb-4 relative z-10">
            <ShieldCheck className="w-4 h-4" /> Emergency Panel
          </h3>
          <div className="space-y-3 relative z-10">
            {accidentRisks.slice(0, 2).map((risk, i) => (
              <div key={i} className="bg-dark-900/60 border border-red-500/20 p-2.5 rounded-lg flex items-start gap-2.5">
                <AlertTriangle className={`w-4 h-4 shrink-0 mt-0.5 ${risk.severity === 'High' ? 'text-red-500 animate-pulse' : 'text-orange-400'}`} />
                <div>
                  <p className="text-xs text-slate-200 font-bold">{risk.location} - {risk.severity} Risk</p>
                  <p className="text-[10px] text-slate-400 mt-0.5">{risk.ai_warning}</p>
                </div>
              </div>
            ))}
            <div className="flex items-center justify-between mt-4 border-t border-red-500/20 pt-3">
              <span className="text-[10px] text-slate-400 font-bold uppercase">Citywide Risk Trend</span>
              <span className="text-sm font-black text-red-400">Elevated</span>
            </div>
          </div>
        </div>

      </div>

    </div>
  )
}
