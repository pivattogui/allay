import type { ReactNode } from 'react'
import { Lattice } from '@/components/texture/Lattice'
import { cn } from '@/lib/utils'

/** Horizontal padding inside the content panel: 72px on wide screens. */
export const pageGutter = 'px-5 md:px-10 xl:px-[4.5rem]'

const HEADER_LATTICE_SEED = 7

interface PageProps {
  /** The lattice band behind the header. Off for full-bleed textured screens. */
  hasHeaderTexture?: boolean
  className?: string
  children: ReactNode
}

export function Page({ hasHeaderTexture = true, className, children }: PageProps) {
  return (
    <div className={cn('relative isolate flex min-h-full flex-col', className)}>
      {hasHeaderTexture && (
        <Lattice variant="header" seed={HEADER_LATTICE_SEED} className="inset-x-0 top-0 -z-10 h-[300px]" />
      )}
      {children}
    </div>
  )
}

interface PageHeaderProps {
  title: ReactNode
  description?: ReactNode
  actions?: ReactNode
  className?: string
}

export function PageHeader({ title, description, actions, className }: PageHeaderProps) {
  return (
    <header
      className={cn(
        'flex flex-wrap items-start justify-between gap-x-6 gap-y-4 pt-8 pb-[2.125rem]',
        pageGutter,
        className,
      )}
    >
      <div className="flex min-w-0 flex-col gap-3.5">
        <h1 className="text-32 font-medium text-text">{title}</h1>
        {description}
      </div>
      {actions && <div className="flex shrink-0 items-center gap-2 pt-2">{actions}</div>}
    </header>
  )
}
