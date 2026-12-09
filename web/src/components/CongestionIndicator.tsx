import clsx from 'clsx'

type Level = 'low' | 'medium' | 'high' | 'critical'

const LEVEL_CONFIG: Record<Level, { label: string; color: string; bg: string; bar: string; value: number }> = {
  low:      { label: 'Low',      color: 'text-success', bg: 'bg-success/10 border-success/20', bar: 'bg-success',         value: 25 },
  medium:   { label: 'Moderate', color: 'text-warning', bg: 'bg-warning/10 border-warning/20', bar: 'bg-warning',         value: 55 },
  high:     { label: 'High',     color: 'text-danger',  bg: 'bg-danger/10  border-danger/20',  bar: 'bg-danger',          value: 80 },
  critical: { label: 'Critical', color: 'text-red-400', bg: 'bg-red-500/10 border-red-500/20', bar: 'bg-red-500 animate-pulse', value: 100 },
}

interface Props {
  level: Level
  score?: number   // 0-100 override
  location?: string
  compact?: boolean
}

export default function CongestionIndicator({ level, score, location, compact }: Props) {
  const cfg  = LEVEL_CONFIG[level]
  const fill = score ?? cfg.value

  if (compact) {
    return (
      <span className={clsx('status-badge border', cfg.bg, cfg.color)}>
        <span className={clsx('w-1.5 h-1.5 rounded-full', cfg.bar)} />
        {cfg.label}
      </span>
    )
  }

  return (
    <div className="glass-card p-4">
      <div className="flex items-center justify-between mb-3">
        <div>
          <p className="text-xs text-slate-500 uppercase tracking-wider">Congestion Level</p>
          {location && <p className="text-sm text-slate-300 font-medium mt-0.5">{location}</p>}
        </div>
        <span className={clsx('status-badge border text-sm font-semibold', cfg.bg, cfg.color)}>
          <span className={clsx('w-2 h-2 rounded-full', cfg.bar)} />
          {cfg.label}
        </span>
      </div>

      {/* Progress bar */}
      <div className="h-2 bg-dark-500 rounded-full overflow-hidden">
        <div
          className={clsx('h-full rounded-full transition-all duration-700', cfg.bar)}
          style={{ width: `${fill}%` }}
        />
      </div>
      <div className="flex justify-between mt-1.5">
        <span className="text-xs text-slate-600">0</span>
        <span className={clsx('text-xs font-mono font-medium', cfg.color)}>{fill}%</span>
        <span className="text-xs text-slate-600">100</span>
      </div>
    </div>
  )
}
