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
      <Icon glyph={icon} size={20} className="text-muted" />
      <div className="flex max-w-[38rem] flex-col gap-1">
        <h3 className="text-18 font-medium text-text">{title}</h3>
        {description && <p className="text-14 text-muted">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  )
}
