import * as DropdownMenuPrimitive from '@radix-ui/react-dropdown-menu'
import type { LucideIcon } from 'lucide-react'
import type { ComponentProps, ReactNode } from 'react'
import { cn } from '@/lib/utils'
import { Icon } from './icon'

export const menuSurface = [
  'z-50 overflow-y-auto overscroll-contain rounded-card border border-border bg-panel text-text',
  'data-[state=closed]:animate-popover-out data-[state=open]:animate-popover-in',
]

export const DropdownMenu = DropdownMenuPrimitive.Root
export const DropdownMenuTrigger = DropdownMenuPrimitive.Trigger
export const DropdownMenuGroup = DropdownMenuPrimitive.Group

export function DropdownMenuContent({
  className,
  sideOffset = 4,
  ...props
}: ComponentProps<typeof DropdownMenuPrimitive.Content>) {
  return (
    <DropdownMenuPrimitive.Portal>
      <DropdownMenuPrimitive.Content
        sideOffset={sideOffset}
        className={cn(
          menuSurface,
          'min-w-52 origin-[var(--radix-dropdown-menu-content-transform-origin)] p-1',
          className,
        )}
        {...props}
      />
    </DropdownMenuPrimitive.Portal>
  )
}

interface DropdownMenuItemProps extends ComponentProps<typeof DropdownMenuPrimitive.Item> {
  icon?: LucideIcon
  tone?: 'default' | 'danger'
  /** Short reason shown at the end of a disabled item, such as "Stop it first". */
  note?: ReactNode
}

export function DropdownMenuItem({
  className,
  icon,
  tone = 'default',
  note,
  children,
  ...props
}: DropdownMenuItemProps) {
  return (
    <DropdownMenuPrimitive.Item
      className={cn(
        'flex h-10 cursor-default select-none items-center gap-2.5 rounded-control px-3 text-14 font-medium outline-none',
        tone === 'danger'
          ? 'text-bad data-[highlighted]:bg-bad-soft data-[disabled]:text-bad/40'
          : 'text-text-2 data-[highlighted]:bg-hover data-[highlighted]:text-text data-[disabled]:text-faint',
        'data-[disabled]:pointer-events-none',
        className,
      )}
      {...props}
    >
      {icon && <Icon glyph={icon} emphasis="medium" />}
      <span className="min-w-0 flex-1 truncate">{children}</span>
      {note && <span className="text-13 font-normal text-muted">{note}</span>}
    </DropdownMenuPrimitive.Item>
  )
}

export function DropdownMenuSeparator({ className, ...props }: ComponentProps<typeof DropdownMenuPrimitive.Separator>) {
  return <DropdownMenuPrimitive.Separator className={cn('-mx-1 my-1 h-px bg-border', className)} {...props} />
}

export function DropdownMenuLabel({ className, ...props }: ComponentProps<typeof DropdownMenuPrimitive.Label>) {
  return <DropdownMenuPrimitive.Label className={cn('px-2.5 py-1.5 text-12 text-faint', className)} {...props} />
}
