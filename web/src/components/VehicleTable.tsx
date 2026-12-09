import { format } from 'date-fns'
import CongestionIndicator from './CongestionIndicator'
import type { TrafficData } from '../types'

interface Props {
  data: TrafficData[]
  isLoading?: boolean
}

const MOCK_ROWS: TrafficData[] = [
  { id: 1, location: 'MG Road Junction',    vehicle_count: 342, speed_avg: 28, congestion_level: 'high',   timestamp: new Date().toISOString() },
  { id: 2, location: 'Outer Ring Road',     vehicle_count: 189, speed_avg: 52, congestion_level: 'low',    timestamp: new Date().toISOString() },
  { id: 3, location: 'Silk Board Flyover',  vehicle_count: 511, speed_avg: 12, congestion_level: 'high',   timestamp: new Date().toISOString() },
  { id: 4, location: 'Hebbal Interchange',  vehicle_count: 267, speed_avg: 38, congestion_level: 'medium', timestamp: new Date().toISOString() },
  { id: 5, location: 'Electronic City',     vehicle_count: 145, speed_avg: 61, congestion_level: 'low',    timestamp: new Date().toISOString() },
]

export default function VehicleTable({ data, isLoading }: Props) {
  const rows = data.length > 0 ? data : MOCK_ROWS

  return (
    <div className="overflow-x-auto">
      <table className="data-table">
        <thead>
          <tr>
            <th>#</th>
            <th>Location</th>
            <th>Vehicles</th>
            <th>Avg Speed</th>
            <th>Congestion</th>
            <th>Time</th>
          </tr>
        </thead>
        <tbody>
          {isLoading
            ? Array.from({ length: 5 }).map((_, i) => (
                <tr key={i}>
                  {Array.from({ length: 6 }).map((__, j) => (
                    <td key={j}>
                      <div className="h-4 bg-dark-500 rounded animate-pulse w-20" />
                    </td>
                  ))}
                </tr>
              ))
            : rows.map((row, i) => (
                <tr key={row.id}>
                  <td className="text-slate-600 font-mono text-xs">{String(i + 1).padStart(2, '0')}</td>
                  <td className="text-slate-200 font-medium">{row.location}</td>
                  <td className="font-mono text-primary-400 font-semibold">{row.vehicle_count.toLocaleString()}</td>
                  <td className="font-mono text-slate-300">{row.speed_avg} km/h</td>
                  <td>
                    <CongestionIndicator level={row.congestion_level} compact />
                  </td>
                  <td className="text-slate-500 text-xs">
                    {format(new Date(row.timestamp), 'HH:mm:ss')}
                  </td>
                </tr>
              ))}
        </tbody>
      </table>
    </div>
  )
}
