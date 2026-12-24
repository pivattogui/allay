import * as DropdownMenuPrimitive from '@radix-ui/react-dropdown-menu'
import { Check, ChevronsUpDown, Plus, Search } from 'lucide-react'
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { StateChip, StateMark } from '@/components/ui/chip'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Icon } from '@/components/ui/icon'
import { Tooltip } from '@/components/ui/tooltip'
import { formatServerType } from '@/lib/format'
import { serverDisplayState } from '@/lib/serverState'
import { cn } from '@/lib/utils'
import type { Server } from '@/types/server'

interface ServerSwitcherProps {
  current: Server
  servers: Server[]
  section: string
  isCollapsed?: boolean
  onNavigate?: () => void
}

export function ServerSwitcher({ current, servers, section, isCollapsed, onNavigate }: ServerSwitcherProps) {
  const navigate = useNavigate()
  const [query, setQuery] = useState('')
  const normalizedQuery = query.trim().toLowerCase()
  const matches = servers.filter((server) => server.name.toLowerCase().includes(normalizedQuery))

  const go = (path: string) => {
    setQuery('')
    navigate(path)
    onNavigate?.()
  }

  const trigger = (
    <DropdownMenuTrigger
      aria-label={`Switch server, current: ${current.name}`}
      className={cn(
        'flex w-full min-w-0 items-center gap-2 rounded-switcher border border-border bg-panel text-left transition-colors duration-fast hover:bg-hover',
        'data-[state=open]:border-border-strong',
        isCollapsed ? 'size-10 justify-center' : 'px-3.5 py-[0.4375rem]',
      )}
    >
      <StateMark state={serverDisplayState(current)} />
      {!isCollapsed && (
        <>
          <span className="flex min-w-0 flex-1 flex-col gap-0.5">
            <span className="truncate text-14 font-medium text-text">{current.name}</span>
            <span className="truncate font-mono text-12 text-faint">
              {formatServerType(current.type)} {current.version}
            </span>
          </span>
          <Icon glyph={ChevronsUpDown} emphasis="medium" className="text-faint" />
        </>
      )}
    </DropdownMenuTrigger>
  )

  return (
    <DropdownMenu onOpenChange={(isOpen) => !isOpen && setQuery('')}>
      {isCollapsed ? (
        <Tooltip content={current.name} side="right">
          {trigger}
        </Tooltip>
      ) : (
        trigger
      )}
      <DropdownMenuContent align="start" className="w-[22.5rem] max-w-[calc(100vw-1rem)] p-0">
        <div className="px-2 pt-2 pb-1.5">
          <label className="relative block">
            <span className="sr-only">Find a server</span>
            <Icon glyph={Search} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-faint" />
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              // The menu's typeahead would otherwise swallow the keystrokes.
              onKeyDown={(event) => event.key !== 'Escape' && event.key !== 'ArrowDown' && event.stopPropagation()}
              placeholder="Find a server"
              className="h-9 w-full rounded-control border border-border-strong bg-well pr-3 pl-9 text-14 text-text focus-visible:border-text focus-visible:outline-offset-0"
            />
          </label>
        </div>
        <div className="max-h-72 overflow-y-auto overscroll-contain px-1 pb-1">
          {matches.map((server) => (
            <DropdownMenuPrimitive.Item
              key={server.id}
              onSelect={() => go(`/servers/${server.id}/${section}`)}
              data-current={server.id === current.id || undefined}
              className="flex h-10 cursor-default items-center gap-2 rounded-control pr-4 pl-3 text-14 font-medium text-text-2 outline-none data-[current]:bg-hover data-[current]:text-text data-[highlighted]:bg-hover data-[highlighted]:text-text"
            >
              <span className="min-w-0 truncate">{server.name}</span>
              {server.id === current.id && <Icon glyph={Check} emphasis="medium" className="text-text" />}
              <StateChip state={serverDisplayState(server)} className="ml-auto" />
            </DropdownMenuPrimitive.Item>
          ))}
          {matches.length === 0 && <p className="px-2.5 py-3 text-13 text-faint">No server matches “{query}”.</p>}
        </div>
        <DropdownMenuSeparator className="mx-0 my-0" />
        <div className="p-1">
          <DropdownMenuPrimitive.Item
            onSelect={() => go('/servers/new')}
            className="flex h-10 cursor-default items-center gap-2.5 rounded-control px-2.5 text-14 font-medium text-text-2 outline-none data-[highlighted]:bg-hover data-[highlighted]:text-text"
          >
            <Icon glyph={Plus} emphasis="medium" />
            New server
          </DropdownMenuPrimitive.Item>
        </div>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
