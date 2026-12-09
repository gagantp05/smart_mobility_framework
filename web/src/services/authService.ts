import api from './api'
import type { AuthResponse } from '../types'

export const authService = {
  /**
   * Login with email + password
   */
  async login(email: string, password: string): Promise<AuthResponse> {
    const formData = new URLSearchParams()

    formData.append('username', email)
    formData.append('password', password)

    const res = await api.post<AuthResponse>(
      '/auth/login',
      formData,
      {
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
        },
      }
    )

    return res.data
  },

  /**
   * Register new user
   */
  async register(
    name: string,
    email: string,
    password: string
  ): Promise<AuthResponse> {
    const res = await api.post<AuthResponse>(
      '/auth/register',
      {
        name,
        email,
        password,
      }
    )

    return res.data
  },

  /**
   * Get current user
   */
  async getMe() {
    const res = await api.get('/auth/me')
    return res.data
  },
}