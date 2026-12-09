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
   * Check ML Engine health status
   */
  async getHealth(): Promise<{ status: string; ml_engine?: Record<string, unknown> }> {
    const res = await api.get('/detection/health')
    return res.data
  },
}
