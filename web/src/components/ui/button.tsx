import { Slot, Slottable } from '@radix-ui/react-slot'
import { cva, type VariantProps } from 'class-variance-authority'
import { LoaderCircle, type LucideIcon } from 'lucide-react'
import type { ComponentProps } from 'react'
import { cn } from '@/lib/utils'
import { Icon } from './icon'

const buttonVariants = cva(
  [
    'relative inline-flex shrink-0 select-none items-center justify-center gap-2 whitespace-nowrap rounded-control border',
    'text-14 font-medium leading-none transition-[color,background-color,border-color,scale] duration-150 ease-out',
    // `:not(:disabled)` rather than `enabled:`, which never matches the anchor an `asChild` button renders.
    '[&:not(:disabled):active]:[scale:0.96]',
    'disabled:cursor-not-allowed aria-busy:cursor-progress',
  ],
  {
    variants: {
      variant: {
        primary: [
          'border-text bg-text text-black hover:border-text-2 hover:bg-text-2 active:border-muted active:bg-muted',
          'disabled:border-border disabled:bg-panel disabled:text-faint',
        ],
        secondary: [
          'border-border-strong bg-panel text-text hover:bg-hover active:bg-raised',
          'disabled:border-border disabled:bg-panel disabled:text-faint',
        ],
        ghost: [
          'border-transparent text-text-2 hover:bg-hover hover:text-text active:bg-raised',
          'disabled:bg-transparent disabled:text-faint',
        ],
        danger: [
          'border-bad bg-bad text-on-bad hover:border-bad/85 hover:bg-bad/85 active:bg-bad/70',
          'disabled:border-border disabled:bg-panel disabled:text-faint',
        ],
        'danger-ghost': [
          'border-transparent text-bad hover:bg-bad-soft active:bg-bad-soft/70',
          'disabled:bg-transparent disabled:text-faint',
        ],
      },
      size: {
        md: 'h-8 px-3',
        lg: 'h-9 px-4',
        xl: 'h-10 px-5',
        icon: 'size-8 px-0',
      },
    },
    defaultVariants: {
      variant: 'secondary',
      size: 'md',
    },
  },
)

// An icon sits closer to the edge than text does: 2px less padding on that side.
const leadingIconPadding = {
  md: 'pl-2.5',
  lg: 'pl-3.5',
  xl: 'pl-[1.125rem]',
  icon: '',
} as const

export interface ButtonProps extends ComponentProps<'button'>, VariantProps<typeof buttonVariants> {
  asChild?: boolean
  icon?: LucideIcon
  isLoading?: boolean
}

export function Button({
  className,
  variant,
  size = 'md',
  asChild = false,
  icon,
  isLoading = false,
  disabled,
  children,
  ...props
}: ButtonProps) {
  const Comp = asChild ? Slot : 'button'
  const resolvedSize = size ?? 'md'
  const glyph = isLoading ? LoaderCircle : icon
  const isIconOnly = resolvedSize === 'icon'

  return (
    <Comp
      className={cn(
        buttonVariants({ variant, size: resolvedSize }),
        glyph && !isIconOnly && leadingIconPadding[resolvedSize],
        className,
      )}
      disabled={asChild ? undefined : disabled || isLoading}
      aria-busy={isLoading || undefined}
      {...props}
    >
      {glyph && <Icon glyph={glyph} emphasis="medium" className={cn(isLoading && 'animate-spin')} />}
      <Slottable>{children}</Slottable>
    </Comp>
  )
}

export { buttonVariants }
