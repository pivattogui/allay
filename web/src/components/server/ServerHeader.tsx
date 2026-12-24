import { Check, Copy, Play, RefreshCw, RotateCw, Square } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { pageGutter } from '@/components/layout/Page'
import { Button } from '@/components/ui/button'
import { StateChip } from '@/components/ui/chip'
import { IconSwap } from '@/components/ui/icon-swap'
import { Tooltip } from '@/components/ui/tooltip'
import { useServerLifecycle } from '@/hooks/useServerLifecycle'
import { formatMemoryMb, formatServerType } from '@/lib/format'
import { serverDisplayState } from '@/lib/serverState'
import { cn } from '@/lib/utils'
import type { Server } from '@/types/server'
import { ServerActionsMenu } from './ServerActionsMenu'

interface ServerHeaderProps {
  server: Server
  /** Start is the view's one filled action only where the page has none of its own. */
  isStartPrimary: boolean
}

export function ServerHeader({ server, isStartPrimary }: ServerHeaderProps) {
  const navigate = useNavigate()
  const lifecycle = useServerLifecycle(server)

  return (
    <header
      className={cn(
        'flex flex-wrap items-start justify-between gap-x-6 gap-y-4 border-b border-border pt-6 pb-[1.4375rem]',
        pageGutter,
      )}
    >
      <div className="flex min-w-0 flex-col gap-1">
        <div className="flex min-w-0 items-center gap-4">
          <h1 className="min-w-0 truncate text-32 font-medium text-text">{server.name}</h1>
          <StateChip state={serverDisplayState(server)} className="mt-1" />
        </div>
        <ul
          aria-label="Server details"
          className="flex flex-wrap items-center gap-x-6 gap-y-1 font-mono text-13 text-muted"
        >
          <li>
            {formatServerType(server.type)} {server.version}
          </li>
          <li>port {server.port}</li>
          <li>{formatMemoryMb(server.ramMaxMb)} max</li>
          <li>
            <JoinAddress port={server.port} />
          </li>
        </ul>
      </div>

      <div className="flex shrink-0 items-center gap-2 pt-0.5">
        {lifecycle.isTransitioning && (
          <Button icon={RefreshCw} disabled>
            {server.status.state === 'stopping' ? 'Stopping' : 'Starting'}
          </Button>
        )}
        {lifecycle.isRunning && (
          <>
            <Button icon={RotateCw} onClick={lifecycle.restart} isLoading={lifecycle.pendingAction === 'restart'}>
              Restart
            </Button>
            <Button icon={Square} onClick={lifecycle.stop} isLoading={lifecycle.pendingAction === 'stop'}>
              Stop
            </Button>
          </>
        )}
        {lifecycle.canStart && (
          <Button
            variant={isStartPrimary ? 'primary' : 'secondary'}
            icon={Play}
            onClick={lifecycle.start}
            isLoading={lifecycle.pendingAction === 'start'}
          >
            Start
          </Button>
        )}
        <ServerActionsMenu server={server} onDeleted={() => navigate('/servers')} />
      </div>
    </header>
  )
}

function JoinAddress({ port }: { port: number }) {
  const address = `${window.location.hostname}:${port}`
  const [isCopied, setIsCopied] = useState(false)

  useEffect(() => {
    if (!isCopied) return
    const timer = setTimeout(() => setIsCopied(false), 1500)
    return () => clearTimeout(timer)
  }, [isCopied])

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(address)
      setIsCopied(true)
    } catch {
      // Clipboard access needs a secure context; the address stays selectable.
    }
  }

  return (
    <span className="flex min-w-0 items-center gap-1.5 text-text-2">
      <span className="truncate select-all">{address}</span>
      <Tooltip content={isCopied ? 'Copied' : 'Copy join address'}>
        <button
          type="button"
          onClick={copy}
          aria-label={isCopied ? 'Join address copied' : 'Copy join address'}
          className="grid size-6 place-items-center rounded-chip text-muted transition-colors duration-fast hover:bg-hover hover:text-text"
        >
          <IconSwap icon={Copy} activeIcon={Check} isActive={isCopied} size={14} />
        </button>
      </Tooltip>
    </span>
  )
}
