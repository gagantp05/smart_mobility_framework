import { BarChart3 } from 'lucide-react'
import TrafficChart from '../components/TrafficChart'
import { useTrafficData } from '../hooks/useTrafficData'

export default function AnalyticsPage() {
  const { chartData, isLoading } = useTrafficData()

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-white tracking-tight">Analytics & Reports</h1>
          <p className="text-sm text-slate-400 mt-1">Deep dive into traffic patterns and predictions.</p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="glass-card p-5">
          <h3 className="text-lg font-semibold text-white mb-6">Weekly Volume Trend</h3>
          <TrafficChart data={chartData} type="bar" isLoading={isLoading} />
        </div>
        
        <div className="glass-card p-5">
          <h3 className="text-lg font-semibold text-white mb-6">Congestion Distribution</h3>
          <TrafficChart data={chartData} type="area" isLoading={isLoading} />
        </div>
      </div>

      <div className="glass-card p-10 flex flex-col items-center justify-center text-center border-dashed border-2">
        <div className="w-16 h-16 bg-dark-600 rounded-full flex items-center justify-center mb-4">
          <BarChart3 className="w-8 h-8 text-primary-500" />
        </div>
        <h3 className="text-xl font-bold text-white mb-2">Advanced ML Predictions</h3>
        <p className="text-slate-400 max-w-md">
          Predictive modeling for traffic forecasting is currently running in the background. Full reports will be available soon.
        </p>
      </div>
    </div>
  )
}
