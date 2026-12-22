import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

interface RadioCardProps {
  name: string
  value: string
  checked: boolean
  onSelect: (value: string) => void
  title: ReactNode
  description?: ReactNode
  disabled?: boolean
}

/** A native radio dressed as a card, so arrow keys and form semantics come for free. */
export function RadioCard({ name, value, checked, onSelect, title, description, disabled }: RadioCardProps) {
  return (
    <label
      className={cn(
        'flex min-w-0 cursor-pointer gap-3 rounded-card border p-4 transition-colors duration-fast',
        checked ? 'border-text bg-hover' : 'border-border-strong bg-panel hover:bg-hover',
        'has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-text',
        disabled && 'cursor-not-allowed border-border text-faint hover:bg-panel',
      )}
    >
      <input
        type="radio"
        name={name}
        value={value}
        checked={checked}
        disabled={disabled}
        onChange={() => onSelect(value)}
        className="peer sr-only"
      />
      <span
        aria-hidden
        className={cn(
          'mt-0.5 grid size-[1.125rem] shrink-0 place-items-center rounded-full border',
          checked ? 'border-text' : 'border-border-strong',
        )}
      >
        {checked && <span className="size-2 rounded-full bg-text" />}
      </span>
      <span className="flex min-w-0 flex-col gap-1">
        <span className="text-14 font-medium text-text">{title}</span>
        {description && <span className="text-13 text-muted">{description}</span>}
      </span>
    </label>
  )
}
