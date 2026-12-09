import api from './api'
import type { DetectionLog } from '../types'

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
  async processImage(file: File): Promise<DetectionLog> {
    const formData = new FormData()
    formData.append('file', file)
    const res = await api.post<DetectionLog>('/detection/process', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    })
    return res.data
  },

  /**
   * Get detection statistics summary
   */
  async getDetectionStats() {
    const res = await api.get('/detection/stats')
    return res.data
  },
}
