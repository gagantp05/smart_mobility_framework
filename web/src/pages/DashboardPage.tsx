import { useState, useEffect, useMemo, FormEvent } from 'react'
import { MapContainer, TileLayer, CircleMarker, Popup } from 'react-leaflet'
import 'leaflet/dist/leaflet.css'
import {
  AlertTriangle, MapPin, ShieldAlert, Plus, X,
  Route, Ambulance, Cpu, Loader2
} from 'lucide-react'
import toast from 'react-hot-toast'
import StatCard from '../components/StatCard'
import IncidentFeed from '../components/IncidentFeed'
import { incidentService } from '../services/incidentService'
import { getNodes, GeoResult } from '../services/geoService'
import type { Incident } from '../types'

const BENGALURU_CENTER: [number, number] = [12.9716, 77.5946]

// Known Bengaluru junction coordinates for mapping incident location names to map markers
const KNOWN_COORDS: Record<string, [number, number]> = {
  'silk board':       [12.9172, 77.6228],
  'hebbal':           [13.0358, 77.5970],
  'hebbal orr':       [13.0358, 77.5970],
  'mg road':          [12.9756, 77.6097],
  'electronic city':  [12.8399, 77.6770],
  'whitefield':       [12.9698, 77.7499],
  'kr puram':         [13.0050, 77.6960],
  'marathahalli':     [12.9591, 77.6974],
  'koramangala':      [12.9352, 77.6245],
  'indiranagar':      [12.9784, 77.6408],
  'jayanagar':        [12.9250, 77.5938],
  'majestic':         [12.9767, 77.5713],
  'yeshwanthpur':     [13.0250, 77.5340],
  'outer ring road':  [12.9279, 77.6810],
}

const SEVERITY_COLOR: Record<Incident['severity'], string> = {
  critical: '#ef4444',
  high:     '#f97316',
  medium:   '#eab308',
  low:      '#10b981',
}

function resolveCoords(location: string, nodes: GeoResult[], index: number): [number, number] {
  const key = location.trim().toLowerCase()
  if (KNOWN_COORDS[key]) return KNOWN_COORDS[key]

  const matchedKnown = Object.entries(KNOWN_COORDS).find(([k]) => key.includes(k) || k.includes(key))
  if (matchedKnown) return matchedKnown[1]

  const matchedNode = nodes.find(
    n => n.name.toLowerCase() === key || key.includes(n.name.toLowerCase())
  )
  if (matchedNode) return [matchedNode.lat, matchedNode.lng]

  // Deterministic small offset around Bengaluru center for custom locations
  const angle = (index * 1.3) % (Math.PI * 2)
  return [
    BENGALURU_CENTER[0] + Math.sin(angle) * 0.025,
    BENGALURU_CENTER[1] + Math.cos(angle) * 0.025,
  ]
}

export default function DashboardPage() {
  const [incidents, setIncidents] = useState<Incident[]>([])
  const [nodes, setNodes] = useState<GeoResult[]>([])
  const [isLoading, setIsLoading] = useState(true)

  // Report Incident modal state
  const [showModal, setShowModal] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [formData, setFormData] = useState({
    type: 'Accident',
    severity: 'high' as Incident['severity'],
    location: 'Silk Board',
    description: '',
  })

  const mapTilerKey = import.meta.env.VITE_MAPTILER_API_KEY
  const tileUrl = mapTilerKey
    ? `https://api.maptiler.com/maps/dataviz-dark/256/{z}/{x}/{y}.png?key=${mapTilerKey}`
    : 'https://tile.openstreetmap.org/{z}/{x}/{y}.png'

  const fetchDashboardData = async () => {
    try {
      const [incData, nodeData] = await Promise.all([
        incidentService.getIncidents({ limit: 50 }),
        getNodes(),
      ])
      setIncidents(incData)
      setNodes(nodeData)
    } catch (err) {
      console.error('Failed to load dashboard data:', err)
      toast.error('Failed to load incidents from backend')
    } finally {
      setIsLoading(false)
    }
  }

  useEffect(() => {
    fetchDashboardData()
  }, [])

  const activeIncidents = useMemo(
    () => incidents.filter(inc => inc.status !== 'resolved'),
    [incidents]
  )

  const totalAccidents = useMemo(
    () => incidents.filter(inc => inc.type.toLowerCase().includes('accident')).length,
    [incidents]
  )

  const activeLocationsAffected = useMemo(
    () => new Set(activeIncidents.map(inc => inc.location.trim().toLowerCase())).size,
    [activeIncidents]
  )

  const mapMarkers = useMemo(
    () =>
      activeIncidents.map((inc, idx) => ({
        incident: inc,
        coords: resolveCoords(inc.location, nodes, idx),
        color: SEVERITY_COLOR[inc.severity] ?? '#06b6d4',
      })),
    [activeIncidents, nodes]
  )

  const handleReportSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (!formData.location.trim() || !formData.description.trim()) {
      toast.error('Please fill in location and description')
      return
    }
    setIsSubmitting(true)
    try {
      await incidentService.createIncident({
        type: formData.type,
        severity: formData.severity,
        location: formData.location.trim(),
        description: formData.description.trim(),
      })
      toast.success('Incident reported successfully')
      setShowModal(false)
      setFormData({ type: 'Accident', severity: 'high', location: 'Silk Board', description: '' })
      await fetchDashboardData()
    } catch (err) {
      console.error('Failed to report incident:', err)
      toast.error('Failed to save incident')
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Header + Report Incident action */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white tracking-tight">Bengaluru Traffic Command</h1>
          <p className="text-sm text-slate-400 mt-1">
            Live incident overview, route optimization, and vehicle counting.
          </p>
        </div>
        <button
          onClick={() => setShowModal(true)}
          className="btn-primary self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" /> Report Incident
        </button>
      </div>

      {/* Problem statement banner */}
      <div className="glass-card p-5 border border-primary-500/20 space-y-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-primary-400">
            Problem we are solving
          </p>
          <p className="text-sm sm:text-base text-slate-200 mt-1">
            Bengaluru traffic: slow trips, ambulances stuck in jams, and no quick way to count vehicles on the road.
          </p>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div className="p-3.5 rounded-xl bg-dark-800/70 border border-dark-400/30 flex items-start gap-3">
            <Route className="w-5 h-5 text-primary-400 flex-shrink-0 mt-0.5" />
            <div>
              <h3 className="text-sm font-semibold text-white">Fastest/Shortest Route</h3>
              <p className="text-xs text-slate-400 mt-0.5">Dijkstra &amp; A* pathfinding across Bengaluru junctions.</p>
            </div>
          </div>
          <div className="p-3.5 rounded-xl bg-dark-800/70 border border-dark-400/30 flex items-start gap-3">
            <Ambulance className="w-5 h-5 text-primary-400 flex-shrink-0 mt-0.5" />
            <div>
              <h3 className="text-sm font-semibold text-white">Ambulance Auto-Reroute</h3>
              <p className="text-xs text-slate-400 mt-0.5">Automatic jam avoidance around active road incidents.</p>
            </div>
          </div>
          <div className="p-3.5 rounded-xl bg-dark-800/70 border border-dark-400/30 flex items-start gap-3">
            <Cpu className="w-5 h-5 text-primary-400 flex-shrink-0 mt-0.5" />
            <div>
              <h3 className="text-sm font-semibold text-white">Exact Vehicle Count</h3>
              <p className="text-xs text-slate-400 mt-0.5">YOLOv8 image detection for instant road vehicle counts.</p>
            </div>
          </div>
        </div>
      </div>

      {/* Top 3 Stat Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <StatCard
          title="Total Accidents"
          value={totalAccidents}
          icon={<ShieldAlert className="w-5 h-5 text-danger" />}
          iconBg="bg-danger/15 border border-danger/30"
          isLoading={isLoading}
          subtitle="Reported collision events"
        />
        <StatCard
          title="Active Incidents"
          value={activeIncidents.length}
          icon={<AlertTriangle className="w-5 h-5 text-warning" />}
          iconBg="bg-warning/15 border border-warning/30"
          isLoading={isLoading}
          subtitle="Open & investigating"
        />
        <StatCard
          title="Active Locations Affected"
          value={activeLocationsAffected}
          icon={<MapPin className="w-5 h-5 text-primary-400" />}
          iconBg="bg-primary-500/15 border border-primary-500/30"
          isLoading={isLoading}
          subtitle="Distinct Bengaluru junctions"
        />
      </div>

      {/* Main area: Bengaluru Map + Incident List */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 glass-card p-4 flex flex-col">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-base font-semibold text-white">Bengaluru Active Incidents Map</h2>
            <div className="flex items-center gap-3 text-[11px] text-slate-400">
              <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-full bg-red-500" /> Critical</span>
              <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-full bg-orange-500" /> High</span>
              <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-full bg-yellow-500" /> Medium</span>
              <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-full bg-emerald-500" /> Low</span>
            </div>
          </div>

          <div className="h-[420px] w-full rounded-xl overflow-hidden border border-dark-400/30">
            <MapContainer
              center={BENGALURU_CENTER}
              zoom={12}
              className="w-full h-full"
              preferCanvas
            >
              <TileLayer
                attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OSM</a> contributors'
                url={tileUrl}
                maxZoom={mapTilerKey ? 20 : 19}
                className={mapTilerKey ? '' : 'dark-osm-tiles'}
              />
              {mapMarkers.map(({ incident, coords, color }) => (
                <CircleMarker
                  key={incident.id}
                  center={coords}
                  radius={9}
                  pathOptions={{
                    color: '#ffffff',
                    weight: 2,
                    fillColor: color,
                    fillOpacity: 0.85,
                  }}
                >
                  <Popup>
                    <div className="text-xs space-y-1 min-w-[160px]">
                      <div className="font-bold text-slate-900">{incident.type}</div>
                      <div><span className="font-semibold">Location:</span> {incident.location}</div>
                      <div><span className="font-semibold">Severity:</span> <span className="capitalize">{incident.severity}</span></div>
                      <div><span className="font-semibold">Status:</span> <span className="capitalize">{incident.status}</span></div>
                      {incident.description && (
                        <div className="text-slate-600 pt-1">{incident.description}</div>
                      )}
                    </div>
                  </Popup>
                </CircleMarker>
              ))}
            </MapContainer>
          </div>
        </div>

        <div className="lg:col-span-5 glass-card p-4 flex flex-col">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-base font-semibold text-white">Accident &amp; Incident Feed</h2>
            <span className="text-xs text-slate-500">{incidents.length} total</span>
          </div>
          <div className="flex-1 max-h-[420px] overflow-y-auto pr-1">
            <IncidentFeed incidents={incidents} isLoading={isLoading} />
          </div>
        </div>
      </div>

      {/* Report Incident Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="glass-card w-full max-w-md p-6 border border-dark-400/50 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-white">Report Incident</h3>
              <button
                onClick={() => setShowModal(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-dark-600"
                aria-label="Close modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleReportSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-400 mb-1">Incident Type</label>
                <select
                  value={formData.type}
                  onChange={e => setFormData(f => ({ ...f, type: e.target.value }))}
                  className="input-field w-full"
                >
                  <option value="Accident">Accident</option>
                  <option value="Heavy Traffic">Heavy Traffic</option>
                  <option value="Signal Fault">Signal Fault</option>
                  <option value="Road Work">Road Work</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-400 mb-1">Severity</label>
                <select
                  value={formData.severity}
                  onChange={e => setFormData(f => ({ ...f, severity: e.target.value as Incident['severity'] }))}
                  className="input-field w-full"
                >
                  <option value="low">Low</option>
                  <option value="medium">Medium</option>
                  <option value="high">High</option>
                  <option value="critical">Critical</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-400 mb-1">Location</label>
                <input
                  type="text"
                  value={formData.location}
                  onChange={e => setFormData(f => ({ ...f, location: e.target.value }))}
                  placeholder="e.g., Silk Board, Hebbal, MG Road"
                  className="input-field w-full"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-400 mb-1">Description</label>
                <textarea
                  value={formData.description}
                  onChange={e => setFormData(f => ({ ...f, description: e.target.value }))}
                  placeholder="Describe the incident or lane blockage..."
                  rows={3}
                  className="input-field w-full resize-none"
                  required
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="px-4 py-2 rounded-lg text-sm text-slate-300 bg-dark-700 hover:bg-dark-600 border border-dark-400/40"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="btn-primary text-sm"
                >
                  {isSubmitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
                  {isSubmitting ? 'Saving...' : 'Submit Incident'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
