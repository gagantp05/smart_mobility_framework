import { Menu, Bell, RefreshCw, Sun, Moon } from 'lucide-react'
import { useTheme } from '../contexts/ThemeContext'
import { useAuth } from '../hooks/useAuth'
import { useState } from 'react'
import { format } from 'date-fns'

interface Props {
  onMenuToggle: () => void
}

export default function Navbar({ onMenuToggle }: Props) {
  const { isDark, toggleTheme } = useTheme()
  const { user } = useAuth()
  const [isRefreshing, setIsRefreshing] = useState(false)

  const handleRefresh = () => {
    setIsRefreshing(true)
    window.location.reload()
  }

  return (
    <header className="h-16 bg-dark-800/80 backdrop-blur-sm border-b border-dark-400/30 flex items-center px-4 gap-4 sticky top-0 z-20">
      {/* Hamburger */}
      <button
        onClick={onMenuToggle}
        className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-dark-600 transition-colors"
        aria-label="Toggle sidebar"
      >
        <Menu className="w-5 h-5" />
      </button>

      {/* Page title area — filled by each page via breadcrumb */}
      <div className="flex-1">
        <p className="text-xs text-slate-500">{format(new Date(), 'EEEE, MMMM d · HH:mm')}</p>
      </div>

      {/* Status chip */}
      <div className="hidden sm:flex items-center gap-1.5 text-xs text-success bg-success/10 border border-success/20 px-2.5 py-1 rounded-full">
        <span className="w-1.5 h-1.5 rounded-full bg-success animate-pulse-slow" />
        System Online
      </div>

      {/* Refresh */}
      <button
        onClick={handleRefresh}
        className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-dark-600 transition-colors"
        aria-label="Refresh data"
      >
        <RefreshCw className={`w-4 h-4 ${isRefreshing ? 'animate-spin' : ''}`} />
      </button>

      {/* Notifications */}
      <button className="relative p-2 rounded-lg text-slate-400 hover:text-white hover:bg-dark-600 transition-colors" aria-label="Notifications">
        <Bell className="w-4 h-4" />
        <span className="absolute top-1.5 right-1.5 w-1.5 h-1.5 rounded-full bg-danger" />
      </button>

      {/* Theme toggle */}
      <button
        onClick={toggleTheme}
        className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-dark-600 transition-colors"
        aria-label="Toggle theme"
      >
        {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
      </button>

      {/* Avatar */}
      <div className="w-8 h-8 rounded-full bg-primary-500/30 border border-primary-500/40 flex items-center justify-center text-primary-300 text-sm font-bold cursor-pointer">
        {user?.name?.charAt(0).toUpperCase() ?? 'U'}
      </div>
    </header>
  )
}
