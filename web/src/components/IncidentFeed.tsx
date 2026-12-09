import { AlertTriangle, Clock } from 'lucide-react'
import { format } from 'date-fns'
import clsx from 'clsx'
import type { Incident } from '../types'

interface Props {
  incidents: Incident[]
  isLoading?: boolean
}

const SEVERITY_CONFIG = {
  low:      { color: 'text-success', bg: 'bg-success/10 border-success/20' },
  medium:   { color: 'text-warning', bg: 'bg-warning/10 border-warning/20' },
  high:     { color: 'text-danger',  bg: 'bg-danger/10  border-danger/20'  },
  critical: { color: 'text-red-400', bg: 'bg-red-500/10 border-red-500/20' },
}

const MOCK_INCIDENTS: Incident[] = [
  { id: 1, type: 'Accident',      severity: 'high',     location: 'Silk Board',   description: '2-vehicle collision, right lane blocked', status: 'investigating', timestamp: new Date(Date.now() - 300000).toISOString() },
  { id: 2, type: 'Road Work',     severity: 'medium',   location: 'Hebbal ORR',   description: 'Lane narrowing due to construction',      status: 'open',          timestamp: new Date(Date.now() - 900000).toISOString() },
  { id: 3, type: 'Heavy Traffic', severity: 'low',      location: 'MG Road',      description: 'Peak hour congestion clearing slowly',    status: 'open',          timestamp: new Date(Date.now() - 1800000).toISOString() },
  { id: 4, type: 'Signal Fault',  severity: 'critical', location: 'Marathahalli', description: 'Traffic signal malfunctioning',           status: 'investigating', timestamp: new Date(Date.now() - 120000).toISOString() },
]

export default function IncidentFeed({ incidents, isLoading }: Props) {
  const rows = incidents.length > 0 ? incidents : MOCK_INCIDENTS

  return (
    <div className="space-y-2">
      {isLoading
        ? Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-16 bg-dark-600/40 rounded-lg animate-pulse" />
          ))
        : rows.map(inc => {
            const cfg = SEVERITY_CONFIG[inc.severity]
            return (
              <div key={inc.id} className="flex items-start gap-3 p-3 rounded-lg bg-dark-700/40 border border-dark-400/30 hover:border-dark-300/40 transition-colors group">
                <div className={clsx('mt-0.5 w-7 h-7 rounded-lg flex items-center justify-center border flex-shrink-0', cfg.bg)}>
                  <AlertTriangle className={clsx('w-3.5 h-3.5', cfg.color)} />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-sm font-semibold text-white">{inc.type}</span>
                    <span className={clsx('status-badge border text-[10px]', cfg.bg, cfg.color)}>{inc.severity}</span>
                    <span className="text-xs bg-dark-600 text-slate-400 px-1.5 py-0.5 rounded capitalize">{inc.status}</span>
                  </div>
                  <p className="text-xs text-slate-400 mt-0.5 truncate">{inc.location} — {inc.description}</p>
                  <div className="flex items-center gap-1 mt-1 text-[10px] text-slate-600">
                    <Clock className="w-3 h-3" />
                    {format(new Date(inc.timestamp), 'HH:mm')}
                  </div>
                </div>
              </div>
            )
          })}
    </div>
  )
}
