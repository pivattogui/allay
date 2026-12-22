import { cn } from '@/lib/utils'

interface ProgressProps {
  value: number
  label: string
  className?: string
}

export function Progress({ value, label, className }: ProgressProps) {
  const clamped = Math.min(100, Math.max(0, value))
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={clamped}
      className={cn('h-1 w-full overflow-hidden rounded-full bg-border', className)}
    >
      <div className="h-full bg-text transition-[width] duration-150" style={{ width: `${clamped}%` }} />
    </div>
  )
}
