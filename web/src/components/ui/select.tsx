import * as SelectPrimitive from '@radix-ui/react-select'
import { Check, ChevronDown } from 'lucide-react'
import type { ComponentProps } from 'react'
import { cn } from '@/lib/utils'
import { menuSurface } from './dropdown-menu'
import { Icon } from './icon'
import { fieldSurface } from './input'

export const Select = SelectPrimitive.Root
export const SelectValue = SelectPrimitive.Value
export const SelectGroup = SelectPrimitive.Group

interface SelectTriggerProps extends ComponentProps<typeof SelectPrimitive.Trigger> {
  isMono?: boolean
}

export function SelectTrigger({ className, children, isMono = false, ...props }: SelectTriggerProps) {
  return (
    <SelectPrimitive.Trigger
      className={cn(
        fieldSurface,
        'flex h-9 items-center justify-between gap-2 px-3 text-left data-[placeholder]:text-faint',
        '[&>span]:min-w-0 [&>span]:truncate',
        isMono && 'font-mono',
        className,
      )}
      {...props}
    >
      {children}
      <SelectPrimitive.Icon asChild>
        <Icon
          glyph={ChevronDown}
          className="text-muted transition-transform duration-150 ease-out [[data-state=open]>&]:rotate-180"
        />
      </SelectPrimitive.Icon>
    </SelectPrimitive.Trigger>
  )
}

export function SelectContent({
  className,
  children,
  position = 'popper',
  ...props
}: ComponentProps<typeof SelectPrimitive.Content>) {
  return (
    <SelectPrimitive.Portal>
      <SelectPrimitive.Content
        position={position}
        sideOffset={4}
        className={cn(
          menuSurface,
          'max-h-[min(20rem,var(--radix-select-content-available-height))] min-w-[var(--radix-select-trigger-width)]',
          'origin-[var(--radix-select-content-transform-origin)]',
          className,
        )}
        {...props}
      >
        <SelectPrimitive.Viewport className="p-1">{children}</SelectPrimitive.Viewport>
      </SelectPrimitive.Content>
    </SelectPrimitive.Portal>
  )
}

interface SelectItemProps extends ComponentProps<typeof SelectPrimitive.Item> {
  isMono?: boolean
}

export function SelectItem({ className, children, isMono = false, ...props }: SelectItemProps) {
  return (
    <SelectPrimitive.Item
      className={cn(
        'relative flex h-8 cursor-default select-none items-center rounded-control pr-8 pl-2 text-14 text-text-2 outline-none',
        'data-[highlighted]:bg-hover data-[highlighted]:text-text data-[state=checked]:text-text',
        'data-[disabled]:pointer-events-none data-[disabled]:text-faint',
        isMono && 'font-mono',
        className,
      )}
      {...props}
    >
      <SelectPrimitive.ItemText>{children}</SelectPrimitive.ItemText>
      <SelectPrimitive.ItemIndicator className="absolute right-2 flex items-center">
        <Icon glyph={Check} emphasis="medium" />
      </SelectPrimitive.ItemIndicator>
    </SelectPrimitive.Item>
  )
}
