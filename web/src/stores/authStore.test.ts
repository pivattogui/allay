import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { backendFetch } from '../lib/backend'
import { useAuthStore } from './authStore'

describe('authStore', () => {
  beforeEach(() => {
    useAuthStore.setState({
      isAuthenticated: null,
      setupRequired: null,
      token: null,
    })
    localStorage.clear()
  })

  describe('login', () => {
    it('sets token and authenticates', () => {
      useAuthStore.getState().login('test-token')

      const state = useAuthStore.getState()
      expect(state.isAuthenticated).toBe(true)
      expect(state.token).toBe('test-token')
      expect(localStorage.getItem('token')).toBe('test-token')
    })
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  describe('logout', () => {
    it('revokes the token on the server', () => {
      const fetchMock = vi.fn().mockResolvedValue(new Response(null, { status: 204 }))
      vi.stubGlobal('fetch', fetchMock)

      useAuthStore.getState().login('test-token')
      useAuthStore.getState().logout()

      const [url, init] = fetchMock.mock.calls[0]
      expect(url).toBe('/api/auth/session')
      expect(init.method).toBe('DELETE')
      expect(new Headers(init.headers).get('Authorization')).toBe('Bearer test-token')
    })

    it('clears token and deauthenticates', () => {
      vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(null, { status: 204 })))
      useAuthStore.getState().login('test-token')
      useAuthStore.getState().logout()

      const state = useAuthStore.getState()
      expect(state.isAuthenticated).toBe(false)
      expect(state.token).toBeNull()
      expect(localStorage.getItem('token')).toBeNull()
    })
  })

  describe('setSetupRequired', () => {
    it('updates setupRequired', () => {
      useAuthStore.getState().setSetupRequired(true)
      expect(useAuthStore.getState().setupRequired).toBe(true)

      useAuthStore.getState().setSetupRequired(false)
      expect(useAuthStore.getState().setupRequired).toBe(false)
    })
  })
  describe('expired session', () => {
    it('logs out when an authenticated request gets 401', async () => {
      vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(null, { status: 401 })))
      useAuthStore.getState().login('stale-token')

      await backendFetch('/api/servers', { headers: { Authorization: 'Bearer stale-token' } })

      expect(useAuthStore.getState().isAuthenticated).toBe(false)
      expect(useAuthStore.getState().token).toBeNull()
    })

    it('ignores 401 on anonymous requests such as a failed login', async () => {
      vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(null, { status: 401 })))
      useAuthStore.getState().login('valid-token')

      await backendFetch('/api/auth/login', { method: 'POST' })

      expect(useAuthStore.getState().token).toBe('valid-token')
    })
  })
})
