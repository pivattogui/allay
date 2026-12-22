import { cn } from '@/lib/utils'

interface AllayMarkProps {
  size?: number
  className?: string
}

/** The isometric cube logo, drawn in the current text color. */
export function AllayMark({ size = 20, className }: AllayMarkProps) {
  return (
    <svg
      viewBox="0 0 32 32"
      width={size}
      height={size}
      aria-hidden="true"
      focusable={false}
      className={cn('shrink-0 fill-current text-text', className)}
    >
      <path d="M16 4L28 11L16 18L4 11Z" />
      <path d="M4 11L16 18V28L4 21Z" fillOpacity={0.7} />
      <path d="M28 11L16 18V28L28 21Z" fillOpacity={0.45} />
    </svg>
  )
}
