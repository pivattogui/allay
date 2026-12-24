import { Play, RefreshCw, Square } from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import { ServerActionsMenu } from '@/components/server/ServerActionsMenu'
import { Button } from '@/components/ui/button'
import { StateChip } from '@/components/ui/chip'
import { Skeleton } from '@/components/ui/skeleton'
import { Table, TableBody, TableCell, TableHead, TableHeaderCell, TableRow } from '@/components/ui/table'
import { useNow } from '@/hooks/useNow'
import { useServerLifecycle } from '@/hooks/useServerLifecycle'
import { formatMemoryMb, formatServerType, formatUptime } from '@/lib/format'
import { serverPath } from '@/lib/serverRoutes'
import { serverDisplayState } from '@/lib/serverState'
import { cn } from '@/lib/utils'
import type { Server } from '@/types/server'

// Widths follow the design's 1280px table; the last data column takes the rest.
const columns = [
  { label: 'Server', width: 'w-[16.25rem]' },
  { label: 'State', width: 'w-[7.5rem]' },
  { label: 'Software', width: 'w-[11.25rem]' },
  { label: 'Port', width: 'w-[6.25rem]' },
  { label: 'Memory', width: 'w-[6.875rem]' },
  { label: 'Players', width: 'w-[7.5rem]' },
  { label: 'Uptime', width: undefined },
] as const

interface ServersTableProps {
  servers: Server[]
  /** When the list was fetched, so uptime can keep counting between polls. */
  fetchedAt: number
}

export function ServersTable({ servers, fetchedAt }: ServersTableProps) {
  const now = useNow()
  const secondsSinceFetch = Math.max(0, (now - fetchedAt) / 1000)

  return (
    <Table className="min-w-[60rem]">
      <TableHead>
        <tr>
          {columns.map((column) => (
            <TableHeaderCell key={column.label} className={column.width}>
              {column.label}
            </TableHeaderCell>
          ))}
          <TableHeaderCell>
            <span className="sr-only">Actions</span>
          </TableHeaderCell>
        </tr>
      </TableHead>
      <TableBody>
        {servers.map((server) => (
          <ServerRow key={server.id} server={server} secondsSinceFetch={secondsSinceFetch} />
        ))}
      </TableBody>
    </Table>
  )
}

function ServerRow({ server, secondsSinceFetch }: { server: Server; secondsSinceFetch: number }) {
  const navigate = useNavigate()
  const lifecycle = useServerLifecycle(server)
  const { uptime } = server.status
  const isRunning = server.status.state === 'running'

  return (
    <TableRow
      onClick={() => navigate(serverPath(server.id))}
      className="cursor-pointer transition-colors duration-fast hover:bg-hover"
    >
      <TableCell className="max-w-72">
        <Link
          to={serverPath(server.id)}
          className="block truncate rounded-xs font-medium text-text"
          onClick={(event) => event.stopPropagation()}
        >
          {server.name}
        </Link>
      </TableCell>
      <TableCell>
        <StateChip state={serverDisplayState(server)} />
      </TableCell>
      <TableCell className="whitespace-nowrap font-mono text-13 text-text-2">
        {formatServerType(server.type)} {server.version}
      </TableCell>
      <TableCell className="font-mono text-13 text-text-2 tabular">{server.port}</TableCell>
      <TableCell className="whitespace-nowrap font-mono text-13 text-text-2">
        {formatMemoryMb(server.ramMaxMb)}
      </TableCell>
      <TableCell className="font-mono text-13 text-faint">
        <span aria-hidden="true">—</span>
        <span className="sr-only">Not reported</span>
      </TableCell>
      <TableCell className="whitespace-nowrap font-mono text-13 text-text-2 tabular">
        {isRunning && uptime !== undefined ? (
          formatUptime(uptime + secondsSinceFetch)
        ) : (
          <span className="text-faint">—</span>
        )}
      </TableCell>
      <TableCell className="w-px" onClick={(event) => event.stopPropagation()}>
        <div className="flex items-center justify-end gap-2">
          <LifecycleButton lifecycle={lifecycle} server={server} />
          <ServerActionsMenu server={server} variant="ghost" />
        </div>
      </TableCell>
    </TableRow>
  )
}

function LifecycleButton({ lifecycle, server }: { lifecycle: ReturnType<typeof useServerLifecycle>; server: Server }) {
  const serverName = server.name

  if (server.install) return null

  if (lifecycle.isTransitioning) {
    return (
      <Button icon={RefreshCw} disabled aria-label={`${serverName} is changing state`}>
        {server.status.state === 'stopping' ? 'Stopping' : 'Starting'}
      </Button>
    )
  }

  if (lifecycle.isRunning) {
    return (
      <Button
        icon={Square}
        onClick={lifecycle.stop}
        isLoading={lifecycle.pendingAction === 'stop'}
        aria-label={`Stop ${serverName}`}
      >
        Stop
      </Button>
    )
  }

  return (
    <Button
      icon={Play}
      onClick={lifecycle.start}
      isLoading={lifecycle.pendingAction === 'start'}
      aria-label={`Start ${serverName}`}
    >
      Start
    </Button>
  )
}

// Same column tracks as the table, so the page does not shift when rows arrive.
const skeletonColumns =
  'grid grid-cols-[16.25rem_7.5rem_11.25rem_6.25rem_6.875rem_7.5rem_minmax(0,1fr)_4.5rem] items-center px-5'

export function ServersTableSkeleton() {
  return (
    <div role="status" aria-label="Loading servers" className="relative w-full min-w-0 overflow-x-auto">
      <div className="min-w-[60rem] overflow-hidden rounded-card border border-border bg-panel">
        <div className={cn(skeletonColumns, 'h-[2.375rem] border-b border-border')}>
          {[56, 38, 60, 34, 50].map((width) => (
            <Skeleton key={width} className="h-2.5" style={{ width }} />
          ))}
        </div>
        {['first', 'second', 'third'].map((row, index) => (
          <div key={row} className={cn(skeletonColumns, 'h-[3.5625rem]', index < 2 && 'border-b border-border')}>
            {[132, 60, 104, 45, 37, 49, 68].map((width) => (
              <Skeleton key={width} className="h-3.5" style={{ width }} />
            ))}
            <Skeleton className="h-3.5 w-[4.25rem] justify-self-end" />
          </div>
        ))}
      </div>
    </div>
  )
}
