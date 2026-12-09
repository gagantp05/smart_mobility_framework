import {
  ResponsiveContainer, LineChart, Line, BarChart, Bar,
  XAxis, YAxis, CartesianGrid, Tooltip, Legend, Area, AreaChart,
} from 'recharts'
import type { ChartDataPoint } from '../types'

interface Props {
  data: ChartDataPoint[]
  type?: 'line' | 'bar' | 'area'
  isLoading?: boolean
}

// Mocked data for when API isn't available
const MOCK_DATA: ChartDataPoint[] = Array.from({ length: 24 }, (_, i) => ({
  time: `${String(i).padStart(2, '0')}:00`,
  vehicles: Math.floor(300 + Math.random() * 900),
  speed: Math.floor(25 + Math.random() * 40),
  congestion: Math.floor(20 + Math.random() * 70),
}))

const TOOLTIP_STYLE = {
  contentStyle: { background: '#111c35', border: '1px solid #253760', borderRadius: '8px', fontSize: '12px' },
  labelStyle: { color: '#94a3b8' },
}

export default function TrafficChart({ data, type = 'area', isLoading }: Props) {
  const chartData = data.length > 0 ? data : MOCK_DATA

  if (isLoading) {
    return (
      <div className="h-64 bg-dark-600/40 rounded-xl animate-pulse flex items-center justify-center">
        <p className="text-slate-600 text-sm">Loading chart...</p>
      </div>
    )
  }

  const commonProps = {
    data: chartData,
    margin: { top: 5, right: 10, left: -20, bottom: 0 },
  }

  const axisProps = {
    stroke: '#253760',
    tick: { fill: '#64748b', fontSize: 11 },
  }

  return (
    <div className="h-64 w-full">
      <ResponsiveContainer width="100%" height="100%">
        {type === 'bar' ? (
          <BarChart {...commonProps}>
            <CartesianGrid strokeDasharray="3 3" stroke="#162040" />
            <XAxis dataKey="time" {...axisProps} />
            <YAxis {...axisProps} />
            <Tooltip {...TOOLTIP_STYLE} />
            <Legend wrapperStyle={{ fontSize: '11px', color: '#94a3b8' }} />
            <Bar dataKey="vehicles" name="Vehicles" fill="#06b6d4" radius={[3, 3, 0, 0]} />
            <Bar dataKey="congestion" name="Congestion %" fill="#f59e0b" radius={[3, 3, 0, 0]} />
          </BarChart>
        ) : type === 'line' ? (
          <LineChart {...commonProps}>
            <CartesianGrid strokeDasharray="3 3" stroke="#162040" />
            <XAxis dataKey="time" {...axisProps} />
            <YAxis {...axisProps} />
            <Tooltip {...TOOLTIP_STYLE} />
            <Legend wrapperStyle={{ fontSize: '11px', color: '#94a3b8' }} />
            <Line type="monotone" dataKey="vehicles"   name="Vehicles"       stroke="#06b6d4" strokeWidth={2} dot={false} />
            <Line type="monotone" dataKey="speed"      name="Avg Speed"      stroke="#10b981" strokeWidth={2} dot={false} />
            <Line type="monotone" dataKey="congestion" name="Congestion %"   stroke="#f59e0b" strokeWidth={2} dot={false} />
          </LineChart>
        ) : (
          <AreaChart {...commonProps}>
            <defs>
              <linearGradient id="vehicleGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%"  stopColor="#06b6d4" stopOpacity={0.3} />
                <stop offset="95%" stopColor="#06b6d4" stopOpacity={0}   />
              </linearGradient>
              <linearGradient id="congestionGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%"  stopColor="#f59e0b" stopOpacity={0.3} />
                <stop offset="95%" stopColor="#f59e0b" stopOpacity={0}   />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" stroke="#162040" />
            <XAxis dataKey="time" {...axisProps} />
            <YAxis {...axisProps} />
            <Tooltip {...TOOLTIP_STYLE} />
            <Legend wrapperStyle={{ fontSize: '11px', color: '#94a3b8' }} />
            <Area type="monotone" dataKey="vehicles"   name="Vehicles"     stroke="#06b6d4" fill="url(#vehicleGrad)"    strokeWidth={2} />
            <Area type="monotone" dataKey="congestion" name="Congestion %"  stroke="#f59e0b" fill="url(#congestionGrad)" strokeWidth={2} />
          </AreaChart>
        )}
      </ResponsiveContainer>
    </div>
  )
}
