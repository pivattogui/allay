import { BarMeter } from '@/components/ui/meter'
import { useHostUsage } from '@/hooks/useHostUsage'
import { gigabytes } from '@/lib/format'

export function UsageSummary() {
  const usage = useHostUsage()
  const allocatedText =
    usage.totalRamMb !== null
      ? `${gigabytes(usage.allocatedMb)} of ${gigabytes(usage.totalRamMb)} GB`
      : `${gigabytes(usage.allocatedMb)} GB`

  return (
    <section aria-label="Host usage" className="mb-1 flex flex-col gap-2 px-3">
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-12 font-medium text-muted">Memory</span>
        <span className="font-mono text-12 text-faint">{allocatedText}</span>
      </div>
      {usage.totalRamMb !== null && (
        <BarMeter
          ratio={usage.allocatedMb / usage.totalRamMb}
          label="Memory allocated to servers"
          valueText={allocatedText}
        />
      )}
      <p className="text-12 text-faint">
        {usage.serverCount === 0 ? 'No servers yet' : `${usage.runningCount} of ${usage.serverCount} servers running`}
      </p>
    </section>
  )
}
