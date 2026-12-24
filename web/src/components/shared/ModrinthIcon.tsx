import { Puzzle } from 'lucide-react'
import { useState } from 'react'
import { Icon } from '@/components/ui/icon'
import { cn } from '@/lib/utils'

interface ModrinthIconProps {
  iconUrl: string | null | undefined
  size?: 'md' | 'lg'
}

/** A Modrinth project icon, or a neutral tile when there is none. Decorative: the name sits beside it. */
export function ModrinthIcon({ iconUrl, size = 'md' }: ModrinthIconProps) {
  const [hasFailed, setHasFailed] = useState(false)
  const box = size === 'lg' ? 'size-10' : 'size-8'

  if (!iconUrl || hasFailed) {
    return (
      <span
        aria-hidden
        className={cn('grid shrink-0 place-items-center rounded-control border border-border bg-well', box)}
      >
        <Icon glyph={Puzzle} className="text-faint" />
      </span>
    )
  }

  return (
    <img
      src={iconUrl}
      alt=""
      loading="lazy"
      // Keeps the panel's URL out of Modrinth's CDN logs.
      referrerPolicy="no-referrer"
      onError={() => setHasFailed(true)}
      className={cn('shrink-0 rounded-control border border-border bg-well object-cover', box)}
    />
  )
}
