import { ChevronRight } from 'lucide-react'
import { type ReactNode, type Ref, useId } from 'react'
import { Icon } from '@/components/ui/icon'
import { cn } from '@/lib/utils'

interface AdvancedSettingsProps {
  isOpen: boolean
  onOpenChange: (isOpen: boolean) => void
  /** The current values in one line, so the defaults are visible without opening. */
  summary: string
  panelRef?: Ref<HTMLDivElement>
  children: ReactNode
}

export function AdvancedSettings({ isOpen, onOpenChange, summary, panelRef, children }: AdvancedSettingsProps) {
  const panelId = useId()

  return (
    <section className="flex flex-col gap-6">
      {/* Collapsed, the form footer's divider already closes the row; a second one would frame empty space. */}
      <h2 className={cn(isOpen && 'border-b border-border pb-3')}>
        <button
          type="button"
          aria-expanded={isOpen}
          aria-controls={panelId}
          onClick={() => onOpenChange(!isOpen)}
          className="flex w-full flex-col items-start gap-1 rounded-xs text-left sm:flex-row sm:items-center sm:justify-between sm:gap-6"
        >
          <span className="flex items-center gap-1.5 text-18 font-medium text-text">
            <Icon
              glyph={ChevronRight}
              size={16}
              emphasis="medium"
              className={cn(
                'text-muted transition-transform duration-150 ease-out motion-reduce:transition-none',
                isOpen && 'rotate-90',
              )}
            />
            Advanced settings
          </span>
          {!isOpen && (
            <span className="min-w-0 max-w-full truncate pl-[1.375rem] text-13 text-muted sm:pl-0">{summary}</span>
          )}
        </button>
      </h2>
      <div ref={panelRef} id={panelId} className={isOpen ? 'flex flex-col gap-7' : 'hidden'}>
        {children}
      </div>
    </section>
  )
}
