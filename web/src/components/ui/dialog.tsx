import * as DialogPrimitive from '@radix-ui/react-dialog'
import { type LucideIcon, X } from 'lucide-react'
import type { ComponentProps, ReactNode } from 'react'
import { cn } from '@/lib/utils'
import { Icon } from './icon'

export const Dialog = DialogPrimitive.Root
export const DialogTrigger = DialogPrimitive.Trigger
export const DialogClose = DialogPrimitive.Close

interface DialogContentProps extends ComponentProps<typeof DialogPrimitive.Content> {
  width?: 'xs' | 'sm' | 'md' | 'lg'
}

const widths = {
  xs: 'max-w-[27.5rem]',
  sm: 'max-w-[30rem]',
  md: 'max-w-[32.5rem]',
  lg: 'max-w-[40rem]',
} as const

export function DialogContent({ className, children, width = 'sm', ...props }: DialogContentProps) {
  return (
    <DialogPrimitive.Portal>
      <DialogPrimitive.Overlay className="fixed inset-0 z-50 overscroll-contain bg-black/70 data-[state=closed]:animate-overlay-out data-[state=open]:animate-overlay-in" />
      <DialogPrimitive.Content
        className={cn(
          // Centered with auto margins, not a translate, so the enter scale grows from the true center.
          'fixed inset-0 z-50 m-auto flex h-fit max-h-[calc(100dvh-2rem)] w-[calc(100vw-2rem)] flex-col',
          'overflow-y-auto overscroll-contain rounded-panel border border-border-strong/60 bg-panel text-text',
          'data-[state=closed]:animate-dialog-out data-[state=open]:animate-dialog-in',
          widths[width],
          className,
        )}
        {...props}
      >
        {children}
        <DialogPrimitive.Close
          className="absolute top-5 right-5 grid size-7 place-items-center rounded-control text-muted transition-colors duration-fast hover:bg-hover hover:text-text"
          aria-label="Close"
        >
          <Icon glyph={X} emphasis="medium" />
        </DialogPrimitive.Close>
      </DialogPrimitive.Content>
    </DialogPrimitive.Portal>
  )
}

interface DialogHeaderProps {
  icon?: LucideIcon
  tone?: 'default' | 'danger'
  className?: string
  children: ReactNode
}

export function DialogHeader({ icon, tone = 'default', className, children }: DialogHeaderProps) {
  return (
    <div className={cn('flex gap-3 pt-5 pr-8 pl-6', className)}>
      {icon && (
        <Icon
          glyph={icon}
          size={20}
          emphasis="medium"
          className={cn('mt-0.5', tone === 'danger' ? 'text-bad' : 'text-text-2')}
        />
      )}
      <div className={cn('flex min-w-0 flex-1 flex-col', icon ? 'gap-3' : 'gap-2')}>{children}</div>
    </div>
  )
}

export function DialogTitle({ className, ...props }: ComponentProps<typeof DialogPrimitive.Title>) {
  return <DialogPrimitive.Title className={cn('pr-8 text-18 font-medium text-text', className)} {...props} />
}

export function DialogDescription({ className, ...props }: ComponentProps<typeof DialogPrimitive.Description>) {
  return <DialogPrimitive.Description className={cn('text-14 leading-[1.5] text-muted', className)} {...props} />
}

export function DialogBody({ className, ...props }: ComponentProps<'div'>) {
  return <div className={cn('flex flex-col gap-4 px-6 pt-5 pb-6', className)} {...props} />
}

export function DialogFooter({ className, ...props }: ComponentProps<'div'>) {
  return (
    <div
      className={cn('flex flex-wrap items-center justify-end gap-2 border-t border-border px-6 py-4', className)}
      {...props}
    />
  )
}
