import type { LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { Icon } from '@/components/ui/icon'
import { cn } from '@/lib/utils'

interface EmptyStateProps {
  icon: LucideIcon
  title: string
  description?: ReactNode
  actions?: ReactNode
  className?: string
}

export function EmptyState({ icon, title, description, actions, className }: EmptyStateProps) {
  return (
    <div className={cn('flex flex-col items-start gap-4 rounded-card border border-border bg-panel p-8', className)}>
      <Icon glyph={icon} size={20} className="animate-rise-in text-muted" />
      <div className="flex max-w-[38rem] animate-rise-in flex-col gap-1 [animation-delay:100ms]">
        <h3 className="text-18 font-medium text-text">{title}</h3>
        {description && <p className="text-14 text-muted">{description}</p>}
      </div>
      {actions && <div className="flex animate-rise-in flex-wrap gap-2 [animation-delay:200ms]">{actions}</div>}
    </div>
  )
}
