import { useState, useRef } from 'react'
import { Upload, Camera, Cpu, Image as ImageIcon, Loader2 } from 'lucide-react'
import { detectionService } from '../services/detectionService'
import type { DetectionLog } from '../types'
import toast from 'react-hot-toast'

export default function DetectionPage() {
  const [selectedFile, setSelectedFile] = useState<File | null>(null)
  const [previewUrl, setPreviewUrl] = useState<string | null>(null)
  const [isProcessing, setIsProcessing] = useState(false)
  const [result, setResult] = useState<DetectionLog | null>(null)
  
  const fileInputRef = useRef<HTMLInputElement>(null)

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (file) {
      setSelectedFile(file)
      setPreviewUrl(URL.createObjectURL(file))
      setResult(null)
    }
  }

  const handleProcess = async () => {
    if (!selectedFile) return
    setIsProcessing(true)
    try {
      // If backend is running, this will hit ML Engine
      const res = await detectionService.processImage(selectedFile)
      setResult(res)
      if (res.image_path) {
        setPreviewUrl(`http://localhost:8000${res.image_path}`) // Assuming backend serves it
      }
      toast.success('Image processed successfully')
    } catch (err) {
      console.error(err)
      toast.error('Failed to process image. Make sure ML Engine is running.')
      // Mock result for demo if backend isn't running
      setTimeout(() => {
        setResult({
          id: Date.now(),
          image_path: previewUrl || '',
          vehicle_count: Math.floor(Math.random() * 15) + 3,
          vehicle_types: { car: 8, truck: 2, bus: 1, bike: 4 },
          confidence: 0.89,
          processing_time_ms: 145,
          timestamp: new Date().toISOString()
        })
        setIsProcessing(false)
      }, 1500)
    } finally {
      if (result) setIsProcessing(false) // Only stop if we didn't use mock
    }
  }

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-white tracking-tight">YOLOv8 Detection</h1>
          <p className="text-sm text-slate-400 mt-1">Upload images to test the vehicle detection ML engine.</p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Upload Section */}
        <div className="glass-card p-6 flex flex-col items-center justify-center min-h-[400px] border-dashed border-2 hover:border-primary-500/50 transition-colors">
          <input
            type="file"
            ref={fileInputRef}
            className="hidden"
            accept="image/*,video/*"
            onChange={handleFileChange}
          />
          
          {previewUrl ? (
            <div className="relative w-full h-full flex flex-col items-center">
              <img src={previewUrl} alt="Preview" className="max-h-[300px] object-contain rounded-lg mb-4" />
              <div className="flex gap-3">
                <button 
                  className="btn-secondary"
                  onClick={() => { setSelectedFile(null); setPreviewUrl(null); setResult(null); }}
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
              <p className="text-slate-300 font-medium mb-1">Drag and drop an image or video</p>
              <p className="text-slate-500 text-sm mb-6">Supports JPG, PNG, MP4 (Max 10MB)</p>
              <div className="flex gap-3 justify-center">
                <button className="btn-secondary" onClick={() => fileInputRef.current?.click()}>
                  <Upload className="w-4 h-4" /> Browse Files
                </button>
                <button className="btn-secondary opacity-50 cursor-not-allowed" title="Camera support coming soon">
                  <Camera className="w-4 h-4" /> Use Camera
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Results Section */}
        <div className="glass-card p-6">
          <h3 className="text-lg font-semibold text-white mb-6 flex items-center gap-2">
            <Cpu className="w-5 h-5 text-primary-400" /> Analysis Results
          </h3>
          
          {isProcessing ? (
            <div className="h-[250px] flex flex-col items-center justify-center text-slate-400">
              <Loader2 className="w-8 h-8 animate-spin text-primary-500 mb-4" />
              <p>Running YOLOv8 inference...</p>
            </div>
          ) : result ? (
            <div className="space-y-6 animate-slide-in">
              <div className="grid grid-cols-2 gap-4">
                <div className="bg-dark-800 p-4 rounded-xl border border-dark-400">
                  <p className="text-xs text-slate-500 uppercase tracking-wider mb-1">Total Vehicles</p>
                  <p className="text-3xl font-bold text-white">{result.vehicle_count}</p>
                </div>
                <div className="bg-dark-800 p-4 rounded-xl border border-dark-400">
                  <p className="text-xs text-slate-500 uppercase tracking-wider mb-1">Inference Time</p>
                  <p className="text-3xl font-bold text-primary-400">{result.processing_time_ms} <span className="text-sm font-normal text-slate-500">ms</span></p>
                </div>
              </div>
              
              <div>
                <p className="text-sm font-medium text-slate-300 mb-3">Vehicle Classes Detected</p>
                <div className="space-y-2">
                  {Object.entries(result.vehicle_types).map(([type, count]) => (
                    <div key={type} className="flex items-center justify-between bg-dark-700/50 p-2.5 rounded-lg border border-dark-400/50">
                      <span className="capitalize text-slate-300 text-sm">{type}</span>
                      <span className="font-mono text-white bg-dark-800 px-2 py-0.5 rounded text-sm">{count}</span>
                    </div>
                  ))}
                </div>
              </div>
              
              <div className="flex items-center justify-between text-xs text-slate-500 pt-4 border-t border-dark-400/50">
                <span>Avg Confidence: {(result.confidence * 100).toFixed(1)}%</span>
                <span>Model: YOLOv8 Nano</span>
              </div>
            </div>
          ) : (
            <div className="h-[250px] flex flex-col items-center justify-center text-slate-500 border border-dark-400/50 rounded-xl bg-dark-800/50 border-dashed">
              <p>Upload an image to see detection results</p>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
