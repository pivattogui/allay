import { toast } from 'sonner'
import type { Server } from '@/types/server'
import { useUIStore } from '../stores'
import { useDeleteServer, useKillServer, useRestartServer, useStartServer, useStopServer } from './useServerActions'

const errorToast = (error: Error) => toast.error(error.message)

/** Lifecycle actions for one server, with the state checks every surface shares. */
export function useServerLifecycle(server: Server) {
  const startServer = useStartServer()
  const stopServer = useStopServer()
  const restartServer = useRestartServer()
  const killServer = useKillServer()
  const deleteServer = useDeleteServer()
  const pendingAction = useUIStore((state) => state.pendingActions[server.id])

  const state = server.status.state
  const isTransitioning = state === 'starting' || state === 'stopping'
  // The install holds the server until it ends; a failed one can only be retried or deleted.
  const isInstalling = server.install?.state === 'installing'
  const isInstalled = !server.install

  return {
    pendingAction,
    isRunning: state === 'running',
    isTransitioning,
    isInstalling,
    canStart: isInstalled && (state === 'stopped' || state === 'crashed'),
    /** A Java process exists that a kill could end. */
    canKill: state !== 'stopped' && state !== 'crashed',
    canDelete: !isInstalling && (state === 'stopped' || state === 'crashed'),
    start: () => startServer.mutate(server.id, { onError: errorToast }),
    stop: () => stopServer.mutate(server.id, { onError: errorToast }),
    restart: () => restartServer.mutate(server.id, { onError: errorToast }),
    kill: () => killServer.mutate(server.id, { onError: errorToast }),
    remove: (options?: { onSuccess?: () => void }) =>
      deleteServer.mutate(server.id, { onError: errorToast, onSuccess: options?.onSuccess }),
    isDeleting: deleteServer.isPending,
  }
}
