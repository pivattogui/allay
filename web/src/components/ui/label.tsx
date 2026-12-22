import * as LabelPrimitive from '@radix-ui/react-label'
import type { ComponentProps, ReactNode } from 'react'
import { cn } from '@/lib/utils'

export function Label({ className, ...props }: ComponentProps<typeof LabelPrimitive.Root>) {
  return (
    <LabelPrimitive.Root
      className={cn('text-13 font-medium text-text-2 peer-disabled:cursor-not-allowed', className)}
      {...props}
    />
  )
}

interface FieldProps {
  label: ReactNode
  htmlFor?: string
  hint?: ReactNode
  hintId?: string
  error?: ReactNode
  errorId?: string
  className?: string
  children: ReactNode
}

/** Label, control and the one line under it: a rule hint, or an error that replaces it. */
export function Field({ label, htmlFor, hint, hintId, error, errorId, className, children }: FieldProps) {
  return (
    <div className={cn('flex min-w-0 flex-col gap-1.5', className)}>
      <Label htmlFor={htmlFor}>{label}</Label>
      {children}
      {error ? (
        <p id={errorId} className="text-12 text-bad">
          {error}
        </p>
      ) : (
        hint && (
          <p id={hintId} className="text-12 text-faint">
            {hint}
          </p>
        )
      )}
    </div>
  )
}
