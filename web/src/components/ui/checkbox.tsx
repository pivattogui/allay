import * as CheckboxPrimitive from '@radix-ui/react-checkbox'
import { Check } from 'lucide-react'
import type { ComponentProps } from 'react'
import { cn } from '@/lib/utils'
import { Icon } from './icon'

export function Checkbox({ className, ...props }: ComponentProps<typeof CheckboxPrimitive.Root>) {
  return (
    <CheckboxPrimitive.Root
      className={cn(
        'peer grid size-[1.125rem] shrink-0 place-items-center rounded-xs border border-border-strong bg-well',
        'transition-colors duration-fast hover:border-muted',
        'data-[state=checked]:border-text data-[state=checked]:bg-text data-[state=checked]:text-black',
        'disabled:cursor-not-allowed disabled:border-border',
        className,
      )}
      {...props}
    >
      <CheckboxPrimitive.Indicator>
        <Icon glyph={Check} emphasis="medium" size={14} />
      </CheckboxPrimitive.Indicator>
    </CheckboxPrimitive.Root>
  )
}
