import type { ComponentProps } from 'react'
import { cn } from '@/lib/utils'
import { fieldSurface } from './input'

interface TextareaProps extends ComponentProps<'textarea'> {
  isMono?: boolean
}

export function Textarea({ className, isMono = false, ...props }: TextareaProps) {
  return (
    <textarea
      className={cn(
        fieldSurface,
        'min-h-16 resize-y px-3 py-2.5',
        isMono && 'font-mono text-13 leading-log',
        className,
      )}
      {...props}
    />
  )
}
