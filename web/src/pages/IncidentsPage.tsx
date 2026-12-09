import { useState, useEffect } from 'react'
import { Plus } from 'lucide-react'
import IncidentFeed from '../components/IncidentFeed'
import { incidentService } from '../services/incidentService'
import type { Incident } from '../types'
import toast from 'react-hot-toast'

export default function IncidentsPage() {
  const [incidents, setIncidents] = useState<Incident[]>([])
  const [isLoading, setIsLoading] = useState(true)

  useEffect(() => {
    fetchIncidents()
  }, [])

  const fetchIncidents = async () => {
    try {
      const data = await incidentService.getIncidents()
      setIncidents(data)
    } catch (err) {
      console.error('Failed to load incidents', err)
      // Fallback to mock data handled by the component
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-white tracking-tight">Incident Management</h1>
          <p className="text-sm text-slate-400 mt-1">Track and manage traffic disruptions and events.</p>
        </div>
        <button 
          className="btn-primary"
          onClick={() => toast('Incident reporting form coming soon!', { icon: '🚧' })}
        >
          <Plus className="w-4 h-4" /> Report Incident
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 glass-card p-5">
          <div className="flex items-center justify-between mb-6">
            <h3 className="text-lg font-semibold text-white">Active Incidents Feed</h3>
            <div className="flex gap-2">
              <select className="bg-dark-600 border border-dark-400 text-sm rounded-lg px-3 py-1.5 text-slate-300">
                <option>All Severities</option>
                <option>Critical</option>
                <option>High</option>
              </select>
              <select className="bg-dark-600 border border-dark-400 text-sm rounded-lg px-3 py-1.5 text-slate-300">
                <option>Open</option>
                <option>Resolved</option>
              </select>
            </div>
          </div>
          <IncidentFeed incidents={incidents} isLoading={isLoading} />
        </div>

        <div className="lg:col-span-1 space-y-6">
          <div className="glass-card p-5">
            <h3 className="text-lg font-semibold text-white mb-4">Summary</h3>
            <div className="space-y-4">
              <div className="flex justify-between items-center p-3 bg-dark-800 rounded-lg border border-dark-400">
                <span className="text-slate-400 text-sm">Critical</span>
                <span className="w-6 h-6 rounded-full bg-red-500/20 text-red-400 flex items-center justify-center text-xs font-bold border border-red-500/30">1</span>
              </div>
              <div className="flex justify-between items-center p-3 bg-dark-800 rounded-lg border border-dark-400">
                <span className="text-slate-400 text-sm">High</span>
                <span className="w-6 h-6 rounded-full bg-danger/20 text-danger flex items-center justify-center text-xs font-bold border border-danger/30">1</span>
              </div>
              <div className="flex justify-between items-center p-3 bg-dark-800 rounded-lg border border-dark-400">
                <span className="text-slate-400 text-sm">Medium</span>
                <span className="w-6 h-6 rounded-full bg-warning/20 text-warning flex items-center justify-center text-xs font-bold border border-warning/30">1</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
