import { cn } from '@/lib/utils'

const SEGMENT_COUNT = 15

interface MeterProps {
  /** 0..1 */
  ratio: number
  label: string
  valueText: string
  className?: string
}

/** Console readings: 15 blocks of 6×12px, filled in text, empty in border. */
export function BlockMeter({ ratio, label, valueText, className }: MeterProps) {
  const clamped = Math.min(1, Math.max(0, ratio))
  const filled = clamped > 0 ? Math.max(1, Math.round(clamped * SEGMENT_COUNT)) : 0

  return (
    // biome-ignore lint/a11y/useSemanticElements: a native <meter> cannot draw discrete blocks
    <div
      role="meter"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(clamped * 100)}
      aria-valuetext={valueText}
      className={cn('flex shrink-0 gap-0.5', className)}
    >
      {Array.from({ length: SEGMENT_COUNT }, (_, index) => (
        <span
          // biome-ignore lint/suspicious/noArrayIndexKey: fixed segments, never reordered
          key={index}
          className={cn('h-3 w-1.5 rounded-xs', index < filled ? 'bg-text' : 'bg-border')}
        />
      ))}
    </div>
  )
}

/** Sidebar footer: a quiet 3px bar. */
export function BarMeter({ ratio, label, valueText, className }: MeterProps) {
  const clamped = Math.min(1, Math.max(0, ratio))

  return (
    // biome-ignore lint/a11y/useSemanticElements: native <meter> styling differs per browser engine
    <div
      role="meter"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(clamped * 100)}
      aria-valuetext={valueText}
      className={cn('h-[3px] w-full overflow-hidden rounded-full bg-border', className)}
    >
      <div className="h-full rounded-full bg-muted" style={{ width: `${clamped * 100}%` }} />
    </div>
  )
}
