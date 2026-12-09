import { useState, useRef } from 'react'
import { Upload, Cpu, Image as ImageIcon, Loader2, AlertCircle, Radio } from 'lucide-react'
import axios from 'axios'
import { detectionService } from '../services/detectionService'
import LiveDetectionPanel from '../components/LiveDetectionPanel'
import type { DetectionResult } from '../types'
import toast from 'react-hot-toast'

const CLASS_LABELS: Array<{ key: keyof DetectionResult['class_counts']; label: string }> = [
  { key: 'car',   label: 'Car'   },
  { key: 'bike',  label: 'Bike'  },
  { key: 'bus',   label: 'Bus'   },
  { key: 'truck', label: 'Truck' },
]

export default function DetectionPage() {
  const [mode, setMode] = useState<'image' | 'live'>('image')
  const [selectedFile, setSelectedFile] = useState<File | null>(null)
  const [previewUrl, setPreviewUrl] = useState<string | null>(null)
  const [isProcessing, setIsProcessing] = useState(false)
  const [result, setResult] = useState<DetectionResult | null>(null)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  const fileInputRef = useRef<HTMLInputElement>(null)

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (file) {
      setSelectedFile(file)
      setPreviewUrl(URL.createObjectURL(file))
      setResult(null)
      setErrorMsg(null)
    }
  }

  const handleClear = () => {
    setSelectedFile(null)
    setPreviewUrl(null)
    setResult(null)
    setErrorMsg(null)
    if (fileInputRef.current) {
      fileInputRef.current.value = ''
    }
  }

  const handleProcess = async () => {
    if (!selectedFile) return

    // Clear previous results and errors before starting a new detection run
    setResult(null)
    setErrorMsg(null)
    setIsProcessing(true)

    try {
      const res = await detectionService.processImage(selectedFile)
      setResult(res)
      toast.success(`Detected ${res.total_vehicles} vehicles`)
    } catch (err) {
      console.error(err)
      let message = 'Failed to process image. Make sure Backend and ML Engine are running.'
      if (axios.isAxiosError(err)) {
        const detail = err.response?.data?.detail
        if (typeof detail === 'string' && detail.trim()) {
          message = detail
        }
      }
      setErrorMsg(message)
      toast.error(message)
    } finally {
      setIsProcessing(false)
    }
  }

  const annotatedSrc = result?.annotated_image
    ? `data:image/jpeg;base64,${result.annotated_image}`
    : null

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white tracking-tight">YOLOv8 Vehicle Detection</h1>
          <p className="text-sm text-slate-400 mt-1">
            {mode === 'image'
              ? 'Upload a traffic image to count exact vehicles with bounding-box verification.'
              : 'Real-time vehicle detection and multi-object tracking from webcam, video, or stream.'}
          </p>
        </div>

        {/* Mode Switch */}
        <div className="inline-flex bg-dark-800 p-1 rounded-xl border border-dark-400/40 self-start sm:self-auto">
          <button
            type="button"
            onClick={() => setMode('image')}
            className={`px-4 py-1.5 rounded-lg text-sm font-medium flex items-center gap-2 transition-colors ${
              mode === 'image'
                ? 'bg-primary-500/20 text-primary-300 border border-primary-500/40'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <ImageIcon className="w-4 h-4" /> Image
          </button>
          <button
            type="button"
            onClick={() => setMode('live')}
            className={`px-4 py-1.5 rounded-lg text-sm font-medium flex items-center gap-2 transition-colors ${
              mode === 'live'
                ? 'bg-primary-500/20 text-primary-300 border border-primary-500/40'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <Radio className="w-4 h-4" /> Live / Video
          </button>
        </div>
      </div>

      {mode === 'live' ? (
        <LiveDetectionPanel />
      ) : (
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Upload & Annotated Image Section */}
        <div className="glass-card p-6 flex flex-col items-center justify-center min-h-[420px] border-dashed border-2 hover:border-primary-500/50 transition-colors">
          <input
            type="file"
            ref={fileInputRef}
            className="hidden"
            accept="image/jpeg,image/png,image/webp,image/bmp"
            onChange={handleFileChange}
          />

          {previewUrl ? (
            <div className="relative w-full flex flex-col items-center space-y-4">
              {annotatedSrc ? (
                <div className="w-full space-y-2">
                  <div className="flex items-center justify-between text-xs text-slate-400">
                    <span>Annotated Detection Output</span>
                    <span className="text-primary-400 font-medium">
                      {result?.total_vehicles} vehicles boxed
                    </span>
                  </div>
                  <img
                    src={annotatedSrc}
                    alt="Annotated detection result"
                    className="w-full max-h-[360px] object-contain rounded-lg border border-primary-500/30 bg-dark-900"
                  />
                </div>
              ) : (
                <img
                  src={previewUrl}
                  alt="Uploaded preview"
                  className="w-full max-h-[360px] object-contain rounded-lg border border-dark-400/40 bg-dark-900"
                />
              )}

              <div className="flex gap-3">
                <button
                  className="btn-secondary"
                  onClick={handleClear}
                  disabled={isProcessing}
                >
                  Clear
                </button>
                <button
                  className="btn-primary"
                  onClick={handleProcess}
                  disabled={isProcessing}
                >
                  {isProcessing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Cpu className="w-4 h-4" />}
                  {isProcessing ? 'Processing...' : 'Run Detection'}
                </button>
              </div>
            </div>
          ) : (
            <div className="text-center">
              <div className="w-16 h-16 bg-dark-600 rounded-full flex items-center justify-center mx-auto mb-4 text-slate-400">
                <ImageIcon className="w-8 h-8" />
              </div>
              <p className="text-slate-300 font-medium mb-1">Upload a road or highway image</p>
              <p className="text-slate-500 text-sm mb-6">Supports JPG, PNG, WEBP, BMP (Max 10MB)</p>
              <button className="btn-secondary" onClick={() => fileInputRef.current?.click()}>
                <Upload className="w-4 h-4" /> Browse Files
              </button>
            </div>
          )}
        </div>

        {/* Results Section */}
        <div className="glass-card p-6">
          <h3 className="text-lg font-semibold text-white mb-6 flex items-center gap-2">
            <Cpu className="w-5 h-5 text-primary-400" /> Analysis Results
          </h3>

          {isProcessing ? (
            <div className="h-[280px] flex flex-col items-center justify-center text-slate-400">
              <Loader2 className="w-8 h-8 animate-spin text-primary-500 mb-4" />
              <p className="text-sm">Running YOLOv8 inference...</p>
            </div>
          ) : errorMsg ? (
            <div className="h-[280px] flex flex-col items-center justify-center text-center p-6 rounded-xl bg-danger/10 border border-danger/30 space-y-3">
              <AlertCircle className="w-8 h-8 text-danger" />
              <div>
                <p className="text-sm font-semibold text-white">Detection Failed</p>
                <p className="text-xs text-slate-300 mt-1 max-w-md">{errorMsg}</p>
              </div>
            </div>
          ) : result ? (
            <div className="space-y-6 animate-slide-in">
              <div className="grid grid-cols-2 gap-4">
                <div className="bg-dark-800 p-4 rounded-xl border border-dark-400">
                  <p className="text-xs text-slate-500 uppercase tracking-wider mb-1">Total Vehicles</p>
                  <p className="text-3xl font-bold text-white">{result.total_vehicles}</p>
                </div>
                <div className="bg-dark-800 p-4 rounded-xl border border-dark-400">
                  <p className="text-xs text-slate-500 uppercase tracking-wider mb-1">Inference Time</p>
                  <p className="text-3xl font-bold text-primary-400">
                    {result.inference_time_ms}{' '}
                    <span className="text-sm font-normal text-slate-500">ms</span>
                  </p>
                </div>
              </div>

              <div>
                <p className="text-sm font-medium text-slate-300 mb-3">Vehicle Classes Detected</p>
                <div className="space-y-2">
                  {CLASS_LABELS.map(({ key, label }) => (
                    <div
                      key={key}
                      className="flex items-center justify-between bg-dark-700/50 p-2.5 rounded-lg border border-dark-400/50"
                    >
                      <span className="text-slate-300 text-sm">{label}</span>
                      <span className="font-mono text-white bg-dark-800 px-2.5 py-0.5 rounded text-sm">
                        {result.class_counts[key] ?? 0}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-between text-xs text-slate-400 pt-4 border-t border-dark-400/50">
                <span>Avg Confidence: {(result.avg_confidence * 100).toFixed(1)}%</span>
                <span>
                  Model: <span className="text-slate-200 font-medium">{result.model_name}</span> (imgsz={result.imgsz})
                </span>
              </div>
            </div>
          ) : (
            <div className="h-[280px] flex flex-col items-center justify-center text-slate-500 border border-dark-400/50 rounded-xl bg-dark-800/50 border-dashed">
              <p>Upload an image and click Run Detection to see results</p>
            </div>
          )}
        </div>
      </div>
      )}
    </div>
  )
}
