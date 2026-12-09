import { Download } from 'lucide-react'
import VehicleTable from '../components/VehicleTable'
import TrafficChart from '../components/TrafficChart'
import { useTrafficData } from '../hooks/useTrafficData'

export default function TrafficPage() {
  const { trafficList, chartData, isLoading } = useTrafficData()

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-white tracking-tight">Traffic Monitor</h1>
          <p className="text-sm text-slate-400 mt-1">Detailed real-time and historical traffic data.</p>
        </div>
        <button className="btn-secondary">
          <Download className="w-4 h-4" /> Export CSV
        </button>
      </div>

      <div className="glass-card p-5">
        <div className="flex items-center justify-between mb-6">
          <h3 className="text-lg font-semibold text-white">Traffic Flow vs Speed</h3>
          <div className="flex gap-2">
            <button className="px-3 py-1 text-xs rounded bg-primary-500/20 text-primary-400 font-medium">Line</button>
            <button className="px-3 py-1 text-xs rounded bg-dark-600 text-slate-400 hover:text-white transition-colors">Bar</button>
          </div>
        </div>
        <TrafficChart data={chartData} type="line" isLoading={isLoading} />
      </div>

      <div className="glass-card p-5">
        <div className="flex items-center justify-between mb-6">
          <h3 className="text-lg font-semibold text-white">Live Data Feed</h3>
          <input
            type="text"
            placeholder="Search location..."
            className="input-field max-w-xs"
          />
        </div>
        <VehicleTable data={trafficList} isLoading={isLoading} />
      </div>
    </div>
  )
}
