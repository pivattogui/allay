import type { LucideIcon } from 'lucide-react'
import type { ComponentProps, ReactNode } from 'react'
import { cn } from '@/lib/utils'
import { Icon } from './icon'

export const fieldSurface = [
  'w-full min-w-0 rounded-control border border-border-strong bg-well text-14 text-text',
  'transition-colors duration-fast hover:border-muted focus-visible:border-text focus-visible:outline-1 focus-visible:outline-offset-0',
  'aria-[invalid=true]:border-bad disabled:cursor-not-allowed disabled:border-border disabled:text-faint',
]

interface InputProps extends ComponentProps<'input'> {
  leadingIcon?: LucideIcon
  /** Unit or affordance rendered inside the field's right edge, such as "MB". */
  trailing?: ReactNode
  isMono?: boolean
  fieldSize?: 'md' | 'lg'
}

export function Input({
  className,
  leadingIcon,
  trailing,
  isMono = false,
  fieldSize = 'md',
  type = 'text',
  ...props
}: InputProps) {
  const input = (
    <input
      type={type}
      className={cn(
        fieldSurface,
        fieldSize === 'lg' ? 'h-10' : 'h-9',
        'px-3',
        isMono && 'font-mono',
        leadingIcon && 'pl-9',
        trailing && 'pr-12',
        className,
      )}
      {...props}
    />
  )

  if (!leadingIcon && !trailing) return input

  return (
    <div className="relative min-w-0">
      {leadingIcon && (
        <Icon glyph={leadingIcon} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-faint" />
      )}
      {input}
      {trailing && (
        <span className="absolute inset-y-0 right-3 flex items-center font-mono text-12 text-faint">{trailing}</span>
      )}
    </div>
  )
}
