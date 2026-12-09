import { useEffect, useRef, useState } from 'react'
import {
  Camera, Video, Link as LinkIcon, Play, Square,
  RotateCcw, Loader2, AlertCircle, CheckCircle2, Activity
} from 'lucide-react'
import axios from 'axios'
import toast from 'react-hot-toast'
import { detectionService } from '../services/detectionService'
import type { LiveMetrics, VideoSummary } from '../types'

type LiveSource = 'webcam' | 'video' | 'stream'
type StreamStatus = 'idle' | 'connecting' | 'running' | 'error'

const CLASS_LABELS: Array<{ key: keyof LiveMetrics['current_class_counts']; label: string }> = [
  { key: 'car',   label: 'Car'   },
  { key: 'bike',  label: 'Bike'  },
  { key: 'bus',   label: 'Bus'   },
  { key: 'truck', label: 'Truck' },
]

export default function LiveDetectionPanel() {
  const [source, setSource] = useState<LiveSource>('webcam')
  const [status, setStatus] = useState<StreamStatus>('idle')
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  const [videoFile, setVideoFile] = useState<File | null>(null)
  const [streamUrl, setStreamUrl] = useState<string>('')
  const [tracker, setTracker] = useState<'bytetrack' | 'botsort'>('bytetrack')

  const [annotatedFrame, setAnnotatedFrame] = useState<string | null>(null)
  const [metrics, setMetrics] = useState<LiveMetrics | null>(null)
  const [progress, setProgress] = useState<number>(0)
  const [summary, setSummary] = useState<VideoSummary | null>(null)

  const wsRef = useRef<WebSocket | null>(null)
  const mediaStreamRef = useRef<MediaStream | null>(null)
  const videoElRef = useRef<HTMLVideoElement | null>(null)
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const timerRef = useRef<number | null>(null)
  const videoInputRef = useRef<HTMLInputElement | null>(null)

  const cleanupResources = () => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current)
      timerRef.current = null
    }
    if (wsRef.current) {
      try {
        if (wsRef.current.readyState === WebSocket.OPEN) {
          wsRef.current.send(JSON.stringify({ type: 'stop' }))
        }
        wsRef.current.close()
      } catch {
        // ignore close errors
      }
      wsRef.current = null
    }
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach(t => t.stop())
      mediaStreamRef.current = null
    }
    if (videoElRef.current) {
      videoElRef.current.srcObject = null
    }
  }

  useEffect(() => {
    return () => cleanupResources()
  }, [])

  const handleSourceChange = (next: LiveSource) => {
    cleanupResources()
    setSource(next)
    setStatus('idle')
    setErrorMsg(null)
    setAnnotatedFrame(null)
    setMetrics(null)
    setProgress(0)
    setSummary(null)
  }

  const handleStop = () => {
    cleanupResources()
    setStatus('idle')
  }

  const handleResetCounters = () => {
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: 'reset' }))
      toast.success('Counters reset')
    }
  }

  const handleStart = async () => {
    cleanupResources()
    setErrorMsg(null)
    setAnnotatedFrame(null)
    setMetrics(null)
    setProgress(0)
    setSummary(null)
    setStatus('connecting')

    try {
      let initPayload: Record<string, unknown> = { mode: source, tracker }

      if (source === 'webcam') {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { width: { ideal: 960 }, height: { ideal: 540 } },
          audio: false,
        })
        mediaStreamRef.current = stream
        if (videoElRef.current) {
          videoElRef.current.srcObject = stream
          await videoElRef.current.play()
        }
      } else if (source === 'video') {
        if (!videoFile) {
          throw new Error('Please select a video file first.')
        }
        const uploaded = await detectionService.uploadVideo(videoFile)
        initPayload = { mode: 'video', video_id: uploaded.video_id, tracker }
      } else if (source === 'stream') {
        const trimmed = streamUrl.trim()
        if (!/^((rtsp|https?):\/\/).+/i.test(trimmed)) {
          throw new Error('Enter a valid rtsp://, http://, or https:// stream URL.')
        }
        initPayload = { mode: 'stream', stream_url: trimmed, tracker }
      }

      const ws = new WebSocket(detectionService.getLiveWsUrl())
      wsRef.current = ws

      ws.onopen = () => {
        ws.send(JSON.stringify(initPayload))
      }

      ws.onmessage = (event) => {
        const data = JSON.parse(event.data)
        if (data.type === 'started') {
          setStatus('running')
          if (source === 'webcam') {
            // Capture and send webcam frames at ~12 fps (max width 960)
            timerRef.current = window.setInterval(() => {
              const video = videoElRef.current
              const canvas = canvasRef.current
              if (!video || !canvas || video.readyState < 2) return
              if (ws.readyState !== WebSocket.OPEN) return

              const vw = video.videoWidth || 640
              const vh = video.videoHeight || 480
              const scale = vw > 960 ? 960 / vw : 1
              canvas.width = Math.round(vw * scale)
              canvas.height = Math.round(vh * scale)

              const ctx = canvas.getContext('2d')
              if (!ctx) return
              ctx.drawImage(video, 0, 0, canvas.width, canvas.height)
              const jpegB64 = canvas.toDataURL('image/jpeg', 0.75)
              ws.send(JSON.stringify({ type: 'frame', data: jpegB64 }))
            }, 85)
          }
        } else if (data.type === 'frame') {
          setAnnotatedFrame(data.annotated_frame)
          setMetrics(data.metrics ?? data)
          if (typeof data.progress === 'number') {
            setProgress(data.progress)
          }
        } else if (data.type === 'summary') {
          setSummary(data.summary)
          setProgress(100)
          cleanupResources()
          setStatus('idle')
          toast.success('Video processing complete')
        } else if (data.type === 'error') {
          setErrorMsg(data.detail || 'Live detection error')
          setStatus('error')
          setMetrics(null)
          cleanupResources()
          toast.error(data.detail || 'Live detection error')
        }
      }

      ws.onerror = () => {
        setErrorMsg('WebSocket connection failed. Ensure Backend and ML Engine are running.')
        setStatus('error')
        setMetrics(null)
        cleanupResources()
      }

      ws.onclose = (ev) => {
        if (timerRef.current !== null) {
          window.clearInterval(timerRef.current)
          timerRef.current = null
        }
        if (ev.code !== 1000 && ev.reason) {
          setErrorMsg(ev.reason)
          setStatus('error')
        }
      }
    } catch (err) {
      let msg = 'Failed to start live detection.'
      if (axios.isAxiosError(err)) {
        msg = err.response?.data?.detail || err.message
      } else if (err instanceof Error) {
        msg = err.message
      }
      setErrorMsg(msg)
      setStatus('error')
      setMetrics(null)
      cleanupResources()
      toast.error(msg)
    }
  }

  const isRunningOrConnecting = status === 'running' || status === 'connecting'

  return (
    <div className="space-y-6">
      {/* Hidden elements for webcam capture */}
      <video ref={videoElRef} className="hidden" muted playsInline />
      <canvas ref={canvasRef} className="hidden" />

      {/* Controls Bar */}
      <div className="glass-card p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => handleSourceChange('webcam')}
            className={`px-3.5 py-2 rounded-lg text-sm font-medium flex items-center gap-2 border transition-colors ${
              source === 'webcam'
                ? 'bg-primary-500/20 text-primary-300 border-primary-500/40'
                : 'bg-dark-700 text-slate-400 border-dark-400/40 hover:text-white'
            }`}
          >
            <Camera className="w-4 h-4" /> Webcam
          </button>
          <button
            type="button"
            onClick={() => handleSourceChange('video')}
            className={`px-3.5 py-2 rounded-lg text-sm font-medium flex items-center gap-2 border transition-colors ${
              source === 'video'
                ? 'bg-primary-500/20 text-primary-300 border-primary-500/40'
                : 'bg-dark-700 text-slate-400 border-dark-400/40 hover:text-white'
            }`}
          >
            <Video className="w-4 h-4" /> Upload Video
          </button>
          <button
            type="button"
            onClick={() => handleSourceChange('stream')}
            className={`px-3.5 py-2 rounded-lg text-sm font-medium flex items-center gap-2 border transition-colors ${
              source === 'stream'
                ? 'bg-primary-500/20 text-primary-300 border-primary-500/40'
                : 'bg-dark-700 text-slate-400 border-dark-400/40 hover:text-white'
            }`}
          >
            <LinkIcon className="w-4 h-4" /> Stream URL
          </button>

          <select
            value={tracker}
            onChange={(e) => setTracker(e.target.value as 'bytetrack' | 'botsort')}
            disabled={isRunningOrConnecting}
            className="bg-dark-700 border border-dark-400/40 text-sm rounded-lg px-3 py-2 text-slate-200"
            title="Tracker algorithm"
          >
            <option value="bytetrack">ByteTrack</option>
            <option value="botsort">BoT-SORT</option>
          </select>
        </div>

        <div className="flex items-center gap-2">
          {status === 'running' && (
            <button
              type="button"
              onClick={handleResetCounters}
              className="btn-secondary text-sm"
            >
              <RotateCcw className="w-4 h-4" /> Reset counters
            </button>
          )}
          {isRunningOrConnecting ? (
            <button type="button" onClick={handleStop} className="px-4 py-2 rounded-lg text-sm font-semibold bg-danger hover:bg-red-600 text-white flex items-center gap-2">
              <Square className="w-4 h-4" /> Stop
            </button>
          ) : (
            <button type="button" onClick={handleStart} className="btn-primary text-sm">
              <Play className="w-4 h-4" /> Start
            </button>
          )}
        </div>
      </div>

      {/* Source-specific inputs */}
      {source === 'video' && (
        <div className="glass-card p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <input
            ref={videoInputRef}
            type="file"
            accept=".mp4,.avi,.mov,.mkv,.webm,video/*"
            onChange={(e) => setVideoFile(e.target.files?.[0] ?? null)}
            className="hidden"
          />
          <div className="text-sm text-slate-300">
            {videoFile ? (
              <span>Selected: <strong className="text-white">{videoFile.name}</strong> ({(videoFile.size / (1024 * 1024)).toFixed(1)} MB)</span>
            ) : (
              <span className="text-slate-400">Choose a video file (MP4, AVI, MOV, MKV, WEBM — max 200 MB)</span>
            )}
          </div>
          <button
            type="button"
            onClick={() => videoInputRef.current?.click()}
            disabled={isRunningOrConnecting}
            className="btn-secondary text-sm self-start sm:self-auto"
          >
            Select Video
          </button>
        </div>
      )}

      {source === 'stream' && (
        <div className="glass-card p-4">
          <label className="block text-xs text-slate-400 mb-1.5">RTSP / HTTP Stream URL</label>
          <input
            type="url"
            value={streamUrl}
            onChange={(e) => setStreamUrl(e.target.value)}
            disabled={isRunningOrConnecting}
            placeholder="rtsp://... or http(s)://..."
            className="input-field w-full"
          />
        </div>
      )}

      {/* Video Progress Bar */}
      {source === 'video' && (isRunningOrConnecting || progress > 0) && (
        <div className="glass-card p-3 space-y-1.5">
          <div className="flex justify-between text-xs text-slate-400">
            <span>Video Progress</span>
            <span className="text-primary-400 font-mono">{progress.toFixed(1)}%</span>
          </div>
          <div className="w-full bg-dark-700 h-2 rounded-full overflow-hidden">
            <div
              className="bg-primary-500 h-full transition-all duration-200"
              style={{ width: `${Math.min(100, progress)}%` }}
            />
          </div>
        </div>
      )}

      {/* Main Feed + Live Stats */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 glass-card p-4 flex flex-col justify-between min-h-[380px]">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-semibold text-white flex items-center gap-2">
              <Activity className="w-4 h-4 text-primary-400" /> Live Annotated Feed
            </h3>
            <span className={`text-xs px-2.5 py-0.5 rounded-full border ${
              status === 'running' ? 'bg-success/10 text-success border-success/30' :
              status === 'connecting' ? 'bg-primary-500/10 text-primary-300 border-primary-500/30' :
              status === 'error' ? 'bg-danger/10 text-danger border-danger/30' :
              'bg-dark-700 text-slate-400 border-dark-400/40'
            }`}>
              {status === 'running' ? 'Running' :
               status === 'connecting' ? 'Connecting...' :
               status === 'error' ? 'Error' : 'Idle'}
            </span>
          </div>

          <div className="flex-1 flex items-center justify-center rounded-xl bg-dark-900 border border-dark-400/30 overflow-hidden min-h-[320px]">
            {status === 'connecting' && !annotatedFrame ? (
              <div className="flex flex-col items-center text-slate-400 p-6">
                <Loader2 className="w-8 h-8 animate-spin text-primary-400 mb-3" />
                <p className="text-sm">Starting YOLOv8 tracker...</p>
              </div>
            ) : status === 'error' && errorMsg ? (
              <div className="flex flex-col items-center text-center p-6 text-danger space-y-2">
                <AlertCircle className="w-8 h-8" />
                <p className="text-sm font-semibold text-white">Stream Error</p>
                <p className="text-xs text-slate-300 max-w-md">{errorMsg}</p>
              </div>
            ) : annotatedFrame ? (
              <img
                src={`data:image/jpeg;base64,${annotatedFrame}`}
                alt="Live tracked vehicle feed"
                className="w-full max-h-[420px] object-contain"
              />
            ) : (
              <p className="text-sm text-slate-500">Select a source and press Start to begin tracking</p>
            )}
          </div>
        </div>

        {/* Live Stats Panel */}
        <div className="lg:col-span-5 glass-card p-5 space-y-4">
          <h3 className="text-base font-semibold text-white">Live Tracking Metrics</h3>

          {status === 'error' && errorMsg ? (
            <div className="p-4 rounded-xl bg-danger/10 border border-danger/30 text-xs text-slate-300">
              {errorMsg}
            </div>
          ) : metrics ? (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div className="bg-dark-800 p-3.5 rounded-xl border border-dark-400/40">
                  <p className="text-[11px] text-slate-500 uppercase">Vehicles in Frame</p>
                  <p className="text-2xl font-bold text-white mt-0.5">{metrics.current_in_frame}</p>
                </div>
                <div className="bg-dark-800 p-3.5 rounded-xl border border-dark-400/40">
                  <p className="text-[11px] text-slate-500 uppercase">Total Unique Vehicles</p>
                  <p className="text-2xl font-bold text-primary-400 mt-0.5">{metrics.unique_total}</p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="bg-dark-800/60 p-3 rounded-lg border border-dark-400/30 flex justify-between items-center">
                  <span className="text-xs text-slate-400">Line In</span>
                  <span className="font-mono text-sm font-bold text-success">{metrics.line_crossings.in}</span>
                </div>
                <div className="bg-dark-800/60 p-3 rounded-lg border border-dark-400/30 flex justify-between items-center">
                  <span className="text-xs text-slate-400">Line Out</span>
                  <span className="font-mono text-sm font-bold text-warning">{metrics.line_crossings.out}</span>
                </div>
              </div>

              <div className="space-y-2">
                <p className="text-xs font-medium text-slate-400 uppercase tracking-wider">Per-Class Counts (In Frame / Unique)</p>
                {CLASS_LABELS.map(({ key, label }) => (
                  <div key={key} className="flex items-center justify-between bg-dark-700/50 px-3 py-2 rounded-lg border border-dark-400/40 text-sm">
                    <span className="text-slate-300">{label}</span>
                    <span className="font-mono text-white">
                      {metrics.current_class_counts[key]} <span className="text-slate-500">/</span>{' '}
                      <span className="text-primary-400">{metrics.unique_class_counts[key]}</span>
                    </span>
                  </div>
                ))}
              </div>

              <div className="pt-3 border-t border-dark-400/40 grid grid-cols-2 gap-2 text-xs text-slate-400">
                <div>FPS: <span className="text-white font-mono">{metrics.fps}</span></div>
                <div>Latency: <span className="text-white font-mono">{metrics.inference_time_ms} ms</span></div>
                <div>Model: <span className="text-white">{metrics.model_name}</span></div>
                <div>Device: <span className="text-primary-400 uppercase">{metrics.device}</span></div>
              </div>
            </div>
          ) : (
            <div className="h-[260px] flex items-center justify-center text-sm text-slate-500 border border-dashed border-dark-400/40 rounded-xl">
              Waiting for live frames...
            </div>
          )}

          {/* Final Video Summary Card */}
          {summary && (
            <div className="p-4 rounded-xl bg-primary-500/10 border border-primary-500/30 space-y-2">
              <div className="flex items-center gap-2 text-primary-300 text-sm font-semibold">
                <CheckCircle2 className="w-4 h-4" /> Final Video Summary
              </div>
              <div className="grid grid-cols-2 gap-2 text-xs text-slate-300">
                <div>Unique Vehicles: <strong className="text-white">{summary.unique_total}</strong></div>
                <div>Avg FPS: <strong className="text-white">{summary.avg_fps}</strong></div>
                <div>Duration: <strong className="text-white">{summary.duration}s</strong></div>
                <div>Crossings: <strong className="text-white">{summary.line_crossings.in} in / {summary.line_crossings.out} out</strong></div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

