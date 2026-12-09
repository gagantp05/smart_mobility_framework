import { NavLink, useNavigate } from 'react-router-dom'
import {
  LayoutDashboard, Activity, Cpu, AlertTriangle,
  BarChart3, ChevronLeft, ChevronRight, LogOut, Zap, Route, Map
} from 'lucide-react'
import { useAuth } from '../hooks/useAuth'
import clsx from 'clsx'

const NAV_ITEMS = [
  { to: '/dashboard',  icon: LayoutDashboard, label: 'Dashboard'        },
  { to: '/traffic',    icon: Activity,         label: 'Traffic'          },
  { to: '/detection',  icon: Cpu,              label: 'Detection'        },
  { to: '/incidents',  icon: AlertTriangle,    label: 'Incidents'        },
  { to: '/analytics',  icon: BarChart3,        label: 'Analytics'        },
  { to: '/map',        icon: Map,              label: 'Live Map'         },
  { to: '/journey',    icon: Route,            label: 'Journey Planner'  },
]

interface Props {
  isOpen: boolean
  onToggle: () => void
}

export default function Sidebar({ isOpen, onToggle }: Props) {
  const { user, logout } = useAuth()
  const navigate = useNavigate()

  const handleLogout = () => {
    logout()
    navigate('/login')
  }

  return (
    <aside
      className={clsx(
        'flex flex-col h-full bg-dark-800 border-r border-dark-400/30',
        'transition-all duration-300 ease-in-out relative',
        isOpen ? 'w-60' : 'w-16',
      )}
    >
      {/* Logo */}
      <div className="flex items-center gap-3 px-4 py-5 border-b border-dark-400/30 min-h-[72px]">
        <div className="flex-shrink-0 w-8 h-8 rounded-lg bg-primary-500/20 border border-primary-500/40 flex items-center justify-center shadow-glow-cyan">
          <Zap className="w-4 h-4 text-primary-400" />
        </div>
        {isOpen && (
          <div className="overflow-hidden">
            <p className="text-sm font-bold text-white truncate leading-tight">Smart Mobility</p>
            <p className="text-xs text-slate-500 truncate">Traffic Intelligence</p>
          </div>
        )}
      </div>

      {/* Toggle button */}
      <button
        onClick={onToggle}
        className="absolute -right-3 top-[84px] w-6 h-6 rounded-full bg-dark-600 border border-dark-400
                   flex items-center justify-center text-slate-400 hover:text-white z-10
                   transition-colors shadow-md"
      >
        {isOpen ? <ChevronLeft className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
      </button>

      {/* Navigation */}
      <nav className="flex-1 px-2 py-4 space-y-1 overflow-y-auto">
        {isOpen && (
          <p className="text-[10px] uppercase tracking-widest text-slate-600 px-3 pb-2">Navigation</p>
        )}
        {NAV_ITEMS.map(({ to, icon: Icon, label }) => (
          <NavLink
            key={to}
            to={to}
            className={({ isActive }) =>
              clsx('nav-link', isActive && 'active', !isOpen && 'justify-center px-0')
            }
            title={!isOpen ? label : undefined}
          >
            <Icon className="w-4 h-4 flex-shrink-0" />
            {isOpen && <span className="truncate">{label}</span>}
          </NavLink>
        ))}
      </nav>

      {/* User profile + logout */}
      <div className="p-2 border-t border-dark-400/30">
        {isOpen && user && (
          <div className="flex items-center gap-2.5 px-3 py-2 mb-1">
            <div className="w-7 h-7 rounded-full bg-primary-500/30 flex items-center justify-center text-primary-300 text-xs font-bold flex-shrink-0">
              {user.name.charAt(0).toUpperCase()}
            </div>
            <div className="min-w-0">
              <p className="text-xs font-semibold text-white truncate">{user.name}</p>
              <p className="text-[10px] text-slate-500 truncate">{user.role}</p>
            </div>
          </div>
        )}
        <button
          onClick={handleLogout}
          className={clsx(
            'nav-link w-full text-danger hover:text-red-400 hover:bg-red-500/10',
            !isOpen && 'justify-center px-0',
          )}
          title={!isOpen ? 'Logout' : undefined}
        >
          <LogOut className="w-4 h-4 flex-shrink-0" />
          {isOpen && <span>Logout</span>}
        </button>
      </div>
    </aside>
  )
}
