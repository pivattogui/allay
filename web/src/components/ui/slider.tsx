import * as SliderPrimitive from '@radix-ui/react-slider'
import type { ComponentProps } from 'react'
import { cn } from '@/lib/utils'

interface SliderProps extends ComponentProps<typeof SliderPrimitive.Root> {
  /** One accessible name per thumb, in value order. */
  thumbLabels: string[]
}

export function Slider({ className, thumbLabels, ...props }: SliderProps) {
  return (
    <SliderPrimitive.Root
      className={cn(
        'relative flex h-5 w-full touch-none select-none items-center data-[disabled]:opacity-50',
        className,
      )}
      {...props}
    >
      <SliderPrimitive.Track className="relative h-0.5 grow overflow-hidden rounded-full bg-border-strong">
        <SliderPrimitive.Range className="absolute h-full bg-text" />
      </SliderPrimitive.Track>
      {thumbLabels.map((label) => (
        <SliderPrimitive.Thumb
          key={label}
          aria-label={label}
          className={cn(
            'block size-4 cursor-grab rounded-full border-[3px] border-black bg-text outline outline-1 outline-text transition-colors duration-fast',
            'hover:bg-text-2 active:cursor-grabbing focus-visible:outline-2 focus-visible:outline-offset-2',
          )}
        />
      ))}
    </SliderPrimitive.Root>
  )
}
