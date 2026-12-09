import api from './api'
import type { DetectionLog, DetectionResult } from '../types'

export const detectionService = {
  /**
   * Get the latest detection results
   */
  async getLatestDetections(limit: number = 10): Promise<DetectionLog[]> {
    const res = await api.get<DetectionLog[]>('/detection/latest', { params: { limit } })
    return res.data
  },

  /**
   * Process an image file for vehicle detection
   * Sends multipart form data to the backend which relays to ML engine
   */
  async processImage(file: File, highAccuracy?: boolean): Promise<DetectionResult> {
    const formData = new FormData()
    formData.append('file', file)
    const params = highAccuracy !== undefined ? { high_accuracy: highAccuracy } : undefined
    const res = await api.post<DetectionResult>('/detection/process', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
      params,
      timeout: 120000,
    })
    return res.data
  },

  /**
   * Upload a video file for /detection/live streaming
   */
  async uploadVideo(file: File): Promise<{ video_id: string; filename: string; size_bytes: number }> {
    const formData = new FormData()
    formData.append('file', file)
    const res = await api.post('/detection/video', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
      timeout: 120000,
    })
    return res.data
  },

  /**
   * Build authenticated WebSocket URL for /detection/live
   */
  getLiveWsUrl(): string {
    const base = import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:8080/api'
    const wsBase = base.replace(/^http/, 'ws')
    const token = localStorage.getItem('access_token') ?? ''
    return `${wsBase}/detection/live?token=${encodeURIComponent(token)}`
  },

  /**
   * Check ML Engine health status
   */
  async getHealth(): Promise<{ status: string; ml_engine?: Record<string, unknown> }> {
    const res = await api.get('/detection/health')
    return res.data
  },
}
