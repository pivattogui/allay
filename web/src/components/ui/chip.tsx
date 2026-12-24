import type { ReactNode } from 'react'
import type { ServerDisplayState } from '@/lib/serverState'
import { cn } from '@/lib/utils'

export type ChipTone = 'neutral' | 'pending' | 'ok' | 'bad'

const tones: Record<ChipTone, string> = {
  neutral: 'border-border-strong bg-panel text-text-2',
  // In-progress states are the only neutral chips allowed to look different.
  pending: 'border-border bg-raised text-text',
  ok: 'border-ok-border bg-ok-soft text-ok',
  bad: 'border-bad-border bg-bad-soft text-bad',
}

interface ChipProps {
  tone?: ChipTone
  className?: string
  children: ReactNode
}

export function Chip({ tone = 'neutral', className, children }: ChipProps) {
  return (
    <span
      className={cn(
        'inline-flex h-[1.375rem] shrink-0 items-center whitespace-nowrap rounded-chip border px-2 text-12 font-medium leading-none',
        tones[tone],
        className,
      )}
    >
      {children}
    </span>
  )
}

type ServerState = ServerDisplayState

const stateTone: Record<ServerState, ChipTone> = {
  running: 'ok',
  crashed: 'bad',
  starting: 'pending',
  stopping: 'pending',
  stopped: 'neutral',
  installing: 'pending',
  'install-failed': 'bad',
}

export const stateLabel: Record<ServerState, string> = {
  running: 'Running',
  crashed: 'Crashed',
  starting: 'Starting',
  stopping: 'Stopping',
  stopped: 'Stopped',
  installing: 'Installing',
  'install-failed': 'Install failed',
}

export function StateChip({ state, className }: { state: ServerState; className?: string }) {
  return (
    <Chip tone={stateTone[state]} className={className}>
      {stateLabel[state]}
    </Chip>
  )
}

// In-progress states pulse: the process is working and the mark will change on its own.
const stateMarkStyle: Record<ServerState, string> = {
  running: 'bg-ok',
  crashed: 'bg-bad',
  starting: 'bg-muted animate-state-pulse',
  stopping: 'bg-muted animate-state-pulse',
  stopped: 'bg-border-strong',
  installing: 'bg-muted animate-state-pulse',
  'install-failed': 'bg-bad',
}

/** The 6px square beside a server name. Never shown without the state in words nearby. */
export function StateMark({ state, className }: { state: ServerState; className?: string }) {
  return (
    <span
      aria-hidden
      className={cn(
        'size-1.5 shrink-0 rounded-xs transition-colors duration-300 ease-out',
        stateMarkStyle[state],
        className,
      )}
    />
  )
}
