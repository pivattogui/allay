import type { LucideIcon, LucideProps } from 'lucide-react'
import { cn } from '@/lib/utils'

export type IconEmphasis = 'regular' | 'medium'

interface IconProps extends Omit<LucideProps, 'ref'> {
  glyph: LucideIcon
  /** Match the weight of the adjacent text: 2px strokes beside 500, 1.5px beside 400. */
  emphasis?: IconEmphasis
}

export function Icon({ glyph: Glyph, emphasis = 'regular', className, size = 16, ...props }: IconProps) {
  return (
    <Glyph
      size={size}
      absoluteStrokeWidth
      strokeWidth={emphasis === 'medium' ? 2 : 1.5}
      aria-hidden
      focusable={false}
      className={cn('shrink-0', className)}
      {...props}
    />
  )
}
