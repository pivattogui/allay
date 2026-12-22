import type { LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Icon } from '@/components/ui/icon'
import { Tooltip } from '@/components/ui/tooltip'
import { cn } from '@/lib/utils'

interface NavItemProps {
  to: string
  label: string
  icon?: LucideIcon
  /** Replaces the icon, such as a server's state mark. */
  leading?: ReactNode
  trailing?: ReactNode
  isActive?: boolean
  isCollapsed?: boolean
  onNavigate?: () => void
}

export function NavItem({ to, label, icon, leading, trailing, isActive, isCollapsed, onNavigate }: NavItemProps) {
  const link = (
    <Link
      to={to}
      onClick={onNavigate}
      aria-current={isActive ? 'page' : undefined}
      aria-label={isCollapsed ? label : undefined}
      className={cn(
        'group/nav relative flex h-8 min-w-0 items-center gap-2.5 rounded-control px-2.5 text-13 font-medium transition-colors duration-fast',
        isActive ? 'bg-hover text-text' : 'text-muted hover:bg-hover hover:text-text',
        isCollapsed && 'justify-center px-0',
      )}
    >
      {isActive && <span aria-hidden className="absolute top-2 left-0 h-4 w-0.5 rounded-xs bg-text" />}
      {leading ?? (icon && <Icon glyph={icon} emphasis="medium" className={isActive ? 'text-text' : 'text-faint'} />)}
      {!isCollapsed && <span className="min-w-0 flex-1 truncate">{label}</span>}
      {!isCollapsed && trailing}
    </Link>
  )

  if (!isCollapsed) return link

  return (
    <Tooltip content={label} side="right">
      {link}
    </Tooltip>
  )
}
