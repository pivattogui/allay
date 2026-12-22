import { CircleAlert, RotateCw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Icon } from '@/components/ui/icon'
import { cn } from '@/lib/utils'

interface ErrorStateProps {
  title: string
  description?: string
  onRetry?: () => void
  isRetrying?: boolean
  className?: string
}

export function ErrorState({ title, description, onRetry, isRetrying, className }: ErrorStateProps) {
  return (
    <div
      role="alert"
      className={cn(
        'flex flex-wrap items-start gap-3 rounded-card border border-bad-border bg-bad-soft p-4',
        className,
      )}
    >
      <Icon glyph={CircleAlert} emphasis="medium" className="mt-0.5 text-bad" />
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <p className="text-14 font-medium text-text">{title}</p>
        {description && <p className="text-13 text-text-2">{description}</p>}
      </div>
      {onRetry && (
        <Button icon={RotateCw} onClick={onRetry} isLoading={isRetrying}>
          Try again
        </Button>
      )}
    </div>
  )
}
