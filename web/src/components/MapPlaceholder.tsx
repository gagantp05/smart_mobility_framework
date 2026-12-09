import { MapPin, Layers, ZoomIn } from 'lucide-react'

interface Props {
  height?: string
}

// Locations to show on the placeholder map
const LOCATIONS = [
  { name: 'MG Road',       x: '35%', y: '42%', level: 'high'   },
  { name: 'Silk Board',    x: '55%', y: '65%', level: 'high'   },
  { name: 'Hebbal',        x: '45%', y: '22%', level: 'medium' },
  { name: 'ORR',           x: '70%', y: '45%', level: 'low'    },
  { name: 'Electronic City',x:'60%', y: '78%', level: 'low'    },
]

const LEVEL_DOT: Record<string, string> = {
  high:   'bg-danger  shadow-[0_0_8px_rgba(239,68,68,0.8)]',
  medium: 'bg-warning shadow-[0_0_8px_rgba(245,158,11,0.8)]',
  low:    'bg-success shadow-[0_0_8px_rgba(16,185,129,0.8)]',
}

export default function MapPlaceholder({ height = 'h-72' }: Props) {
  return (
    <div className={`${height} glass-card relative overflow-hidden`}>
      {/* Simulated map grid */}
      <div
        className="absolute inset-0 opacity-10"
        style={{
          backgroundImage: 'linear-gradient(rgba(6,182,212,0.6) 1px, transparent 1px), linear-gradient(90deg, rgba(6,182,212,0.6) 1px, transparent 1px)',
          backgroundSize: '40px 40px',
        }}
      />

      {/* Road lines */}
      <svg className="absolute inset-0 w-full h-full opacity-20" preserveAspectRatio="none">
        <line x1="0" y1="44%" x2="100%" y2="44%" stroke="#06b6d4" strokeWidth="2" strokeDasharray="8,4" />
        <line x1="0" y1="65%" x2="100%" y2="65%" stroke="#06b6d4" strokeWidth="2" strokeDasharray="8,4" />
        <line x1="35%" y1="0" x2="35%" y2="100%" stroke="#06b6d4" strokeWidth="2" strokeDasharray="8,4" />
        <line x1="60%" y1="0" x2="60%" y2="100%" stroke="#06b6d4" strokeWidth="2" strokeDasharray="8,4" />
        <ellipse cx="50%" cy="50%" rx="25%" ry="30%" stroke="#22d3ee" strokeWidth="1.5" fill="none" strokeDasharray="12,6" />
      </svg>

      {/* Location pins */}
      {LOCATIONS.map(loc => (
        <div
          key={loc.name}
          className="absolute -translate-x-1/2 -translate-y-1/2 group cursor-pointer"
          style={{ left: loc.x, top: loc.y }}
        >
          <div className={`w-3 h-3 rounded-full ${LEVEL_DOT[loc.level]} animate-pulse-slow`} />
          <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-1.5 bg-dark-700 border border-dark-400 rounded px-2 py-0.5 text-xs text-white whitespace-nowrap opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none">
            {loc.name}
          </div>
        </div>
      ))}

      {/* Overlay label */}
      <div className="absolute top-3 left-3 flex items-center gap-2">
        <MapPin className="w-4 h-4 text-primary-400" />
        <span className="text-xs font-semibold text-slate-300">Traffic Heatmap — Bengaluru</span>
      </div>

      {/* Controls */}
      <div className="absolute top-3 right-3 flex flex-col gap-1.5">
        <button className="w-7 h-7 bg-dark-700 border border-dark-400 rounded flex items-center justify-center text-slate-400 hover:text-white hover:border-primary-500 transition-colors">
          <ZoomIn className="w-3.5 h-3.5" />
        </button>
        <button className="w-7 h-7 bg-dark-700 border border-dark-400 rounded flex items-center justify-center text-slate-400 hover:text-white hover:border-primary-500 transition-colors">
          <Layers className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Legend */}
      <div className="absolute bottom-3 left-3 flex items-center gap-3 bg-dark-800/80 backdrop-blur-sm rounded px-2.5 py-1.5 text-xs">
        {[['low', 'Low'], ['medium', 'Moderate'], ['high', 'High']].map(([level, label]) => (
          <span key={level} className="flex items-center gap-1.5">
            <span className={`w-2 h-2 rounded-full ${LEVEL_DOT[level]}`} />
            <span className="text-slate-400">{label}</span>
          </span>
        ))}
      </div>

      {/* "Integrate with Leaflet/Mapbox" hint */}
      <div className="absolute bottom-3 right-3 text-[10px] text-slate-600 bg-dark-800/60 px-2 py-1 rounded">
        Integrate Leaflet / Mapbox for live map
      </div>
    </div>
  )
}
