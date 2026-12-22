import type { ReactNode } from 'react'
import { BlockMeter } from '@/components/ui/meter'
import { Skeleton } from '@/components/ui/skeleton'
import { SparkLine } from '@/components/ui/sparkline'
import { formatUptime, gigabytes } from '@/lib/format'
import type { ServerMetrics } from '@/stores'

interface ReadingsStripProps {
  history: ServerMetrics[]
  uptimeSeconds: number | null
}

export function ReadingsStrip({ history, uptimeSeconds }: ReadingsStripProps) {
  const latest = history[history.length - 1]

  return (
    <section
      aria-label="Live readings"
      className="grid grid-cols-2 overflow-hidden rounded-card border border-border bg-panel lg:grid-cols-[repeat(4,minmax(0,1fr))]"
    >
      <Reading label="CPU">
        {latest ? (
          <>
            <Value amount={latest.cpuPercent.toFixed(1)} unit="%" />
            <SparkLine
              data={history.map((point) => point.cpuPercent)}
              label={`CPU over the last ${history.length} samples`}
              className="hidden min-[1600px]:block"
            />
          </>
        ) : (
          <ValueSkeleton />
        )}
      </Reading>
      <Reading label="Memory">
        {latest ? (
          <>
            <Value amount={gigabytes(latest.ramUsedMb)} unit={`GB of ${gigabytes(latest.ramMaxMb)} GB`} />
            <BlockMeter
              ratio={latest.ramMaxMb > 0 ? latest.ramUsedMb / latest.ramMaxMb : 0}
              label="Memory in use"
              valueText={`${gigabytes(latest.ramUsedMb)} of ${gigabytes(latest.ramMaxMb)} GB`}
              className="hidden min-[1600px]:flex"
            />
          </>
        ) : (
          <ValueSkeleton />
        )}
      </Reading>
      <Reading label="Players">
        {latest ? (
          <>
            <Value amount={String(latest.playerCount)} unit={`of ${latest.playerMax}`} />
            <BlockMeter
              ratio={latest.playerMax > 0 ? latest.playerCount / latest.playerMax : 0}
              label="Players online"
              valueText={`${latest.playerCount} of ${latest.playerMax}`}
              className="hidden min-[1600px]:flex"
            />
          </>
        ) : (
          <ValueSkeleton />
        )}
      </Reading>
      <Reading label="Uptime">
        {uptimeSeconds !== null ? <Value amount={formatUptime(uptimeSeconds)} /> : <ValueSkeleton />}
      </Reading>
    </section>
  )
}

function Reading({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-0.5 border-border px-5 pt-3.5 pb-[1.125rem] [&:not(:first-child)]:border-l max-lg:[&:nth-child(3)]:border-l-0 max-lg:[&:nth-child(n+3)]:border-t">
      <span className="text-13 font-medium text-muted">{label}</span>
      <div className="flex min-h-[1.75rem] items-center justify-between gap-4">{children}</div>
    </div>
  )
}

function Value({ amount, unit }: { amount: string; unit?: string }) {
  return (
    <p className="flex min-w-0 items-baseline gap-2 whitespace-nowrap font-mono">
      <span className="text-22 text-text tabular">{amount}</span>
      {unit && <span className="truncate text-13 text-muted">{unit}</span>}
    </p>
  )
}

function ValueSkeleton() {
  return <Skeleton className="h-6 w-24" />
}
