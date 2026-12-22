import * as SwitchPrimitive from '@radix-ui/react-switch'
import type { ComponentProps } from 'react'
import { cn } from '@/lib/utils'

export function Switch({ className, ...props }: ComponentProps<typeof SwitchPrimitive.Root>) {
  return (
    <SwitchPrimitive.Root
      className={cn(
        'group inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full border transition-colors duration-fast',
        'border-border-strong bg-well hover:border-muted',
        'data-[state=checked]:border-text data-[state=checked]:bg-text',
        'disabled:cursor-not-allowed disabled:border-border disabled:bg-panel',
        className,
      )}
      {...props}
    >
      <SwitchPrimitive.Thumb
        className={cn(
          'block size-3.5 translate-x-0.5 rounded-full bg-border-strong transition-[transform,background-color] duration-200 ease-settle',
          'data-[state=checked]:translate-x-[1.0625rem] data-[state=checked]:bg-black',
          'group-disabled:bg-border',
        )}
      />
    </SwitchPrimitive.Root>
  )
}
