import { Component, ReactNode, ErrorInfo } from 'react'
import { AlertOctagon, RefreshCw } from 'lucide-react'

interface Props   { children: ReactNode }
interface State   { hasError: boolean; message: string }

export default class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false, message: '' }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, message: error.message }
  }

  componentDidCatch(_error: Error, info: ErrorInfo) {
    console.error('ErrorBoundary caught:', info)
  }

  render() {
    if (!this.state.hasError) return this.props.children
    return (
      <div className="flex flex-col items-center justify-center min-h-[200px] gap-4 p-8 glass-card">
        <AlertOctagon className="w-12 h-12 text-danger" />
        <div className="text-center">
          <p className="text-white font-semibold">Something went wrong</p>
          <p className="text-slate-500 text-sm mt-1">{this.state.message}</p>
        </div>
        <button className="btn-secondary" onClick={() => this.setState({ hasError: false, message: '' })}>
          <RefreshCw className="w-4 h-4" /> Try Again
        </button>
      </div>
    )
  }
}
