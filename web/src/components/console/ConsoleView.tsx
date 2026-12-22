import { Send } from 'lucide-react'
import { type FormEvent, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import { ReadingsStrip } from '@/components/console/ReadingsStrip'
import { ServerStateBanner } from '@/components/console/ServerStateBanner'
import { Button } from '@/components/ui/button'
import { Chip } from '@/components/ui/chip'
import { useNow } from '@/hooks/useNow'
import { type LogEntry, type ServerMetrics, useWebSocket } from '@/hooks/useWebSocket'
import { sendCommand as sendCommandApi } from '@/lib/api'
import { formatClock } from '@/lib/format'
import { serverPath } from '@/lib/serverRoutes'
import { cn } from '@/lib/utils'

const MAX_LOG_LINES = 500
const MAX_METRIC_SAMPLES = 60
/** Level used for commands the operator sent from this console. */
const OPERATOR_LEVEL = '>'

interface ConsoleViewProps {
  serverId: string
  serverState: string
  lastError?: string
  uptimeSeconds?: number
  /** When `uptimeSeconds` was read, so the reading keeps counting between polls. */
  uptimeReadAt: number
}

// The buffer drops lines from the front, so array positions are not stable keys.
type KeyedLogEntry = LogEntry & { key: number }

export function ConsoleView({ serverId, serverState, lastError, uptimeSeconds, uptimeReadAt }: ConsoleViewProps) {
  const navigate = useNavigate()
  const isRunning = serverState === 'running'
  const [logs, setLogs] = useState<KeyedLogEntry[]>([])
  const nextLogKey = useRef(0)
  const [metricsHistory, setMetricsHistory] = useState<ServerMetrics[]>([])
  const now = useNow()

  const appendLog = useCallback((log: LogEntry) => {
    nextLogKey.current += 1
    const keyedLog = { ...log, key: nextLogKey.current }
    setLogs((prev) => [...prev, keyedLog].slice(-MAX_LOG_LINES))
  }, [])

  const handleMetrics = useCallback((m: ServerMetrics) => {
    setMetricsHistory((prev) => [...prev, m].slice(-MAX_METRIC_SAMPLES))
  }, [])

  const { connected } = useWebSocket({
    serverId,
    channels: ['logs', 'metrics'],
    onLog: appendLog,
    onMetrics: handleMetrics,
  })

  const uptime =
    isRunning && uptimeSeconds !== undefined ? uptimeSeconds + Math.max(0, (now - uptimeReadAt) / 1000) : null

  return (
    <div className="flex min-h-[32rem] flex-1 flex-col gap-4">
      {isRunning && <ReadingsStrip history={metricsHistory.slice(-30)} uptimeSeconds={uptime} />}
      <ServerStateBanner
        serverState={serverState}
        lastError={lastError}
        logs={logs}
        onOpenCrashReport={() => navigate(`${serverPath(serverId, 'files')}?path=crash-reports`)}
        onRaiseMemory={() => navigate(`${serverPath(serverId, 'settings')}?section=resources`)}
      />
      <section
        aria-label="Console"
        className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-card border border-border bg-well"
      >
        <div className="flex h-11 shrink-0 items-center justify-between gap-4 border-b border-border px-5">
          <h2 className="text-13 font-medium text-muted">Output</h2>
          <ConnectionChip serverState={serverState} isConnected={connected} />
        </div>
        <LogOutput logs={logs} serverState={serverState} />
        <CommandBar
          serverId={serverId}
          isRunning={isRunning}
          onSent={(command) =>
            appendLog({ timestamp: new Date().toISOString(), level: OPERATOR_LEVEL, message: command })
          }
        />
      </section>
    </div>
  )
}

function ConnectionChip({ serverState, isConnected }: { serverState: string; isConnected: boolean }) {
  if (serverState === 'crashed' || serverState === 'stopped') return <Chip>Process ended</Chip>
  if (!isConnected) return <Chip tone="bad">Disconnected</Chip>
  return <Chip tone="ok">Connected</Chip>
}

const levelStyles: Record<string, { level: string; message: string }> = {
  ERROR: { level: 'text-bad', message: 'text-bad' },
  WARN: { level: 'text-text', message: 'text-text' },
  [OPERATOR_LEVEL]: { level: 'text-text', message: 'font-bold text-text' },
}
const defaultLevelStyle = { level: 'text-faint', message: 'text-text-2' }

function LogOutput({ logs, serverState }: { logs: KeyedLogEntry[]; serverState: string }) {
  const containerRef = useRef<HTMLDivElement>(null)
  const isPinnedToBottom = useRef(true)

  const handleScroll = () => {
    const container = containerRef.current
    if (!container) return
    isPinnedToBottom.current = container.scrollHeight - container.scrollTop - container.clientHeight < 48
  }

  // Follow new lines only while the reader is already at the bottom.
  // biome-ignore lint/correctness/useExhaustiveDependencies: runs on every new batch of lines
  useLayoutEffect(() => {
    const container = containerRef.current
    if (container && isPinnedToBottom.current) container.scrollTop = container.scrollHeight
  }, [logs])

  const isIdle = serverState === 'stopped' || serverState === 'stopping'
  if (logs.length === 0) {
    return (
      <div className="flex min-h-40 flex-1 items-center justify-center px-5 font-mono text-13 text-faint">
        {isIdle ? 'Server is not running' : 'Waiting for logs…'}
      </div>
    )
  }

  return (
    <div
      ref={containerRef}
      onScroll={handleScroll}
      role="log"
      aria-live="off"
      aria-label="Server output"
      // biome-ignore lint/a11y/noNoninteractiveTabindex: keyboard users need to focus the region to scroll it
      tabIndex={0}
      className="min-h-40 flex-1 overflow-y-auto overscroll-contain px-5 py-4 font-mono text-13 leading-log"
    >
      {logs.map((log) => {
        const style = levelStyles[log.level.toUpperCase()] ?? defaultLevelStyle
        return (
          <div key={log.key} className="grid grid-cols-[5.25rem_3.75rem_minmax(0,1fr)]">
            <span className="text-faint tabular">{formatClock(log.timestamp)}</span>
            <span className={cn('uppercase', style.level)}>{log.level}</span>
            <span className={cn('whitespace-pre-wrap break-words', style.message)}>{log.message}</span>
          </div>
        )
      })}
    </div>
  )
}

interface CommandBarProps {
  serverId: string
  isRunning: boolean
  onSent: (command: string) => void
}

function CommandBar({ serverId, isRunning, onSent }: CommandBarProps) {
  const [command, setCommand] = useState('')
  const [isSending, setIsSending] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (!isRunning) setCommand('')
  }, [isRunning])

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault()
    const trimmed = command.trim()
    if (!trimmed) return

    setIsSending(true)
    try {
      await sendCommandApi(serverId, trimmed)
      onSent(trimmed)
      setCommand('')
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Failed to send command')
    } finally {
      setIsSending(false)
      inputRef.current?.focus()
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="flex h-14 shrink-0 items-center gap-3 border-t border-border pr-2.5 pl-5 has-[input:focus-visible]:outline has-[input:focus-visible]:outline-2 has-[input:focus-visible]:-outline-offset-2 has-[input:focus-visible]:outline-text"
    >
      <span aria-hidden className={cn('font-mono text-14', isRunning ? 'text-text' : 'text-faint')}>
        &gt;
      </span>
      <label htmlFor="console-command" className="sr-only">
        Command
      </label>
      <input
        ref={inputRef}
        id="console-command"
        value={command}
        onChange={(event) => setCommand(event.target.value)}
        placeholder={isRunning ? 'Type a command, for example list or say Hello' : 'Start the server to send commands'}
        disabled={!isRunning}
        readOnly={isSending}
        autoComplete="off"
        spellCheck={false}
        className="h-full min-w-0 flex-1 bg-transparent font-mono text-14 text-text focus-visible:outline-none disabled:cursor-not-allowed"
      />
      <Button type="submit" icon={Send} disabled={!isRunning || !command.trim()} isLoading={isSending}>
        Send
      </Button>
    </form>
  )
}
