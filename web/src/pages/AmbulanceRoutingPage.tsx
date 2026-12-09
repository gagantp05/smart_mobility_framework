import { Ambulance, Route, AlertTriangle, ArrowRight } from 'lucide-react'
import { Link } from 'react-router-dom'

export default function AmbulanceRoutingPage() {
  return (
    <div className="space-y-6 animate-fade-in">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white tracking-tight flex items-center gap-2.5">
            <Ambulance className="w-6 h-6 text-primary-400" />
            Ambulance Routing
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            Automatic emergency corridor routing and jam-avoidance rerouting for Bengaluru.
          </p>
        </div>
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-primary-300 bg-primary-500/10 border border-primary-500/30 px-3 py-1.5 rounded-full self-start sm:self-auto">
          Module Ready for Integration
        </span>
      </div>

      <div className="glass-card p-6 border border-dark-400/30 space-y-6">
        <div className="flex items-start gap-4">
          <div className="w-12 h-12 rounded-xl bg-primary-500/20 border border-primary-500/30 flex items-center justify-center flex-shrink-0">
            <Ambulance className="w-6 h-6 text-primary-400" />
          </div>
          <div>
            <h2 className="text-lg font-semibold text-white">Emergency Auto-Reroute Engine</h2>
            <p className="text-sm text-slate-400 mt-1 leading-relaxed">
              This workspace will reuse the Bengaluru road graph engine (Dijkstra &amp; A*) and live incident/traffic
              data to detect congestion spikes ahead of an ambulance and automatically compute an alternate clear route.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="p-4 rounded-xl bg-dark-800/60 border border-dark-400/30 space-y-1.5">
            <div className="flex items-center gap-2 text-primary-400 text-sm font-semibold">
              <Route className="w-4 h-4" />
              Graph Engine
            </div>
            <p className="text-xs text-slate-400">
              Reuses <code className="text-slate-300">graph.py</code> and <code className="text-slate-300">/api/routes/plan</code> for fastest emergency pathfinding.
            </p>
          </div>

          <div className="p-4 rounded-xl bg-dark-800/60 border border-dark-400/30 space-y-1.5">
            <div className="flex items-center gap-2 text-warning text-sm font-semibold">
              <AlertTriangle className="w-4 h-4" />
              Jam &amp; Incident Detection
            </div>
            <p className="text-xs text-slate-400">
              Monitors active incidents via <code className="text-slate-300">/api/incidents</code> and segment congestion to avoid blocked junctions.
            </p>
          </div>

          <div className="p-4 rounded-xl bg-dark-800/60 border border-dark-400/30 space-y-1.5">
            <div className="flex items-center gap-2 text-success text-sm font-semibold">
              <Ambulance className="w-4 h-4" />
              Dynamic Rerouting
            </div>
            <p className="text-xs text-slate-400">
              Automatically triggers route recalculation when heavy traffic or an accident is detected on the active path.
            </p>
          </div>
        </div>

        <div className="pt-2 flex flex-wrap gap-3">
          <Link to="/journey" className="btn-primary text-sm inline-flex items-center gap-2">
            Open Journey Planner <ArrowRight className="w-4 h-4" />
          </Link>
          <Link
            to="/dashboard"
            className="px-4 py-2 rounded-lg text-sm font-medium text-slate-300 bg-dark-700 hover:bg-dark-600 border border-dark-400/40 transition-colors"
          >
            View Live Incidents
          </Link>
        </div>
      </div>
    </div>
  )
}
