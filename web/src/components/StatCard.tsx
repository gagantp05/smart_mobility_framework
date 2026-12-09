import { ReactNode } from 'react'
import { TrendingUp, TrendingDown, Minus } from 'lucide-react'
import clsx from 'clsx'

interface StatCardProps {
  title:      string
  value:      string | number
  unit?:      string
  delta?:     number   // positive = up, negative = down
  icon:       ReactNode
  iconBg?:    string   // tailwind bg class
  isLoading?: boolean
  subtitle?:  string
}

export default function StatCard({ title, value, unit, delta, icon, iconBg = 'bg-primary-500/20', isLoading, subtitle }: StatCardProps) {
  const deltaPositive = delta !== undefined && delta > 0
  const deltaNegative = delta !== undefined && delta < 0
  const deltaZero     = delta === 0

  return (
    <div className="glass-card p-5 flex items-start gap-4 hover:border-primary-500/30 transition-all duration-300 group">
      {/* Icon */}
      <div className={clsx('w-11 h-11 rounded-xl flex items-center justify-center flex-shrink-0', iconBg, 'group-hover:scale-110 transition-transform duration-300')}>
        {icon}
      </div>

      {/* Content */}
      <div className="flex-1 min-w-0">
        <p className="text-xs text-slate-500 font-medium uppercase tracking-wider">{title}</p>

        {isLoading ? (
          <div className="h-8 mt-1 w-24 bg-dark-500 rounded animate-pulse" />
        ) : (
          <div className="flex items-baseline gap-1.5 mt-0.5">
            <span className="text-2xl font-bold text-white">{typeof value === 'number' ? value.toLocaleString() : value}</span>
            {unit && <span className="text-sm text-slate-500">{unit}</span>}
          </div>
        )}

        {/* Delta indicator */}
        {delta !== undefined && !isLoading && (
          <div className={clsx(
            'flex items-center gap-1 mt-1 text-xs font-medium',
            deltaPositive && 'text-success',
            deltaNegative && 'text-danger',
            deltaZero     && 'text-slate-500',
          )}>
            {deltaPositive && <TrendingUp  className="w-3 h-3" />}
            {deltaNegative && <TrendingDown className="w-3 h-3" />}
            {deltaZero     && <Minus        className="w-3 h-3" />}
            <span>
              {deltaPositive && '+'}
              {delta}% vs last hour
            </span>
          </div>
        )}

        {subtitle && !isLoading && (
          <p className="text-xs text-slate-600 mt-1">{subtitle}</p>
        )}
      </div>
    </div>
  )
}
