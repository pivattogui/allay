import type { Server, ServerStatus } from '@/types/server'

/** What a server is doing, as the panel shows it: its process state, or its modpack install. */
export type ServerDisplayState = ServerStatus['state'] | 'installing' | 'install-failed'

export function serverDisplayState(server: Pick<Server, 'status' | 'install'>): ServerDisplayState {
  if (server.install?.state === 'installing') return 'installing'
  if (server.install?.state === 'failed') return 'install-failed'
  return server.status.state
}
