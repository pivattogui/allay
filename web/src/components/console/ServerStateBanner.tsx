import { CircleAlert, FileText, MemoryStick } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Icon } from '@/components/ui/icon'
import { formatClock } from '@/lib/format'
import type { LogEntry } from '@/types/server'

interface ServerStateBannerProps {
  serverState: string
  lastError?: string
  logs: LogEntry[]
  onOpenCrashReport?: () => void
  onRaiseMemory?: () => void
}

const ERROR_CLASS_PATTERNS: RegExp[] = [
  /OutOfMemoryError/,
  /BindException/,
  /CrashReport/,
  /ClassNotFoundException/,
  /NoSuchMethodError/,
  /UnsupportedClassVersionError/,
  /PermGen space/,
]

interface CrashSummary {
  exitCode: string
  /** The log line that names a known fatal error class, when one was logged. */
  exceptionLine: string | null
}

function parseCrashSummary(logs: LogEntry[], lastError: string): CrashSummary {
  // The current backend writes "exited with status N"; older releases wrote "code N".
  const codeMatch = lastError.match(/(?:code|status) (\d+)/)
  const exitCode = codeMatch ? codeMatch[1] : '?'

  const errorLogs = logs.filter((l) => l.level === 'ERROR').slice(-20)
  for (const log of errorLogs) {
    if (ERROR_CLASS_PATTERNS.some((pattern) => pattern.test(log.message))) {
      return { exitCode, exceptionLine: log.message.trim() }
    }
  }

  return { exitCode, exceptionLine: null }
}

export function ServerStateBanner({
  serverState,
  lastError,
  logs,
  onOpenCrashReport,
  onRaiseMemory,
}: ServerStateBannerProps) {
  const [elapsed, setElapsed] = useState(0)

  useEffect(() => {
    if (serverState !== 'starting') {
      setElapsed(0)
      return
    }

    setElapsed(0)
    const interval = setInterval(() => {
      setElapsed((prev) => prev + 1)
    }, 1000)

    return () => clearInterval(interval)
  }, [serverState])

  if (serverState === 'starting') {
    return (
      <div
        role="status"
        className="flex animate-rise-in items-center gap-3 rounded-card border border-border bg-raised px-5 py-3.5"
      >
        <span aria-hidden className="size-1.5 shrink-0 animate-state-pulse rounded-xs bg-muted" />
        <span className="text-14 font-medium text-text">Starting server</span>
        <span className="ml-auto font-mono text-13 text-muted tabular">{elapsed}s</span>
      </div>
    )
  }

  if (serverState === 'crashed') {
    const summary = lastError ? parseCrashSummary(logs, lastError) : null
    // The API does not report when the process died; the last line it wrote is the closest record.
    const lastLog = logs[logs.length - 1]
    const crashedAt = lastLog ? ` at ${formatClock(lastLog.timestamp)}` : ''

    return (
      <div
        role="alert"
        className="flex animate-rise-in flex-wrap items-center gap-x-6 gap-y-3 rounded-card border border-bad-border bg-bad-soft px-5 py-4"
      >
        <div className="flex min-w-0 flex-1 gap-3">
          <Icon glyph={CircleAlert} emphasis="medium" className="mt-0.5 text-bad" />
          <div className="flex min-w-0 flex-col gap-1">
            <p className="text-16 font-medium text-text">
              {summary ? `Crashed${crashedAt} with exit code ${summary.exitCode}` : `Crashed${crashedAt}`}
            </p>
            {summary?.exceptionLine && (
              <p className="break-words font-mono text-13 text-bad">{summary.exceptionLine}</p>
            )}
          </div>
        </div>
        {(onOpenCrashReport || onRaiseMemory) && (
          <div className="flex shrink-0 items-center gap-2">
            {onOpenCrashReport && (
              <Button variant="ghost" icon={FileText} onClick={onOpenCrashReport}>
                Open crash report
              </Button>
            )}
            {onRaiseMemory && (
              <Button icon={MemoryStick} onClick={onRaiseMemory}>
                Raise memory
              </Button>
            )}
          </div>
        )}
      </div>
    )
  }

  return null
}
