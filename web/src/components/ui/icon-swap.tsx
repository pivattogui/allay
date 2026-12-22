import type { LucideIcon } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Icon, type IconEmphasis } from './icon'

const layer = 'transition-[opacity,filter,scale] duration-300 ease-settle [grid-area:1/1]'
const shown = 'opacity-100 blur-0 [scale:1]'
const hidden = 'opacity-0 blur-[4px] [scale:0.25]'

interface IconSwapProps {
  icon: LucideIcon
  activeIcon: LucideIcon
  isActive: boolean
  size?: number
  emphasis?: IconEmphasis
}

/** Cross-fades between two glyphs on an infrequent state change, such as copy to copied. */
export function IconSwap({ icon, activeIcon, isActive, size, emphasis }: IconSwapProps) {
  return (
    <span aria-hidden className="grid place-items-center">
      <Icon glyph={icon} size={size} emphasis={emphasis} className={cn(layer, isActive ? hidden : shown)} />
      <Icon glyph={activeIcon} size={size} emphasis={emphasis} className={cn(layer, isActive ? shown : hidden)} />
    </span>
  )
}
