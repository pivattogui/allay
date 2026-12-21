const configuredBackendOrigin = import.meta.env.VITE_BACKEND_URL ?? ''

export function buildBackendUrl(backendOrigin: string, path: string): string {
  return `${backendOrigin.replace(/\/+$/, '')}${path}`
}

export function buildBackendSocketUrl(backendOrigin: string): string {
  if (!backendOrigin) return '/socket'

  const socketUrl = new URL('/socket', backendOrigin)
  socketUrl.protocol = socketUrl.protocol === 'https:' ? 'wss:' : 'ws:'
  return socketUrl.toString()
}

export function backendUrl(path: string): string {
  return buildBackendUrl(configuredBackendOrigin, path)
}

let unauthorizedHandler: (() => void) | null = null
let authTokenProvider: () => string | null = () => null

// The auth store registers its token getter and 401 handler here instead of
// being imported: the store itself calls the API, and importing it back from
// the API layer creates a module cycle that breaks route code splitting.
export function setUnauthorizedHandler(handler: (() => void) | null): void {
  unauthorizedHandler = handler
}

export function setAuthTokenProvider(provider: () => string | null): void {
  authTokenProvider = provider
}

export function currentAuthToken(): string | null {
  return authTokenProvider()
}

// A 401 on a request that carried a token means the session expired or was
// revoked; anonymous 401s (a wrong password on login) are left to the caller.
export async function backendFetch(path: string, init?: RequestInit): Promise<Response> {
  const response = await globalThis.fetch(backendUrl(path), init)
  if (response.status === 401 && new Headers(init?.headers).has('Authorization')) {
    unauthorizedHandler?.()
  }
  return response
}

export function backendSocketUrl(): string {
  return buildBackendSocketUrl(configuredBackendOrigin)
}
