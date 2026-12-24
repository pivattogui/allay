import { Archive, ChevronLeft, Folder, PanelLeft, Plus, Puzzle, Server, Settings, Terminal } from 'lucide-react'
import { Link, useLocation } from 'react-router-dom'
import { AllayMark } from '@/components/brand/AllayMark'
import { StateMark } from '@/components/ui/chip'
import { Icon } from '@/components/ui/icon'
import { Tooltip } from '@/components/ui/tooltip'
import { useServers } from '@/hooks/useServers'
import { matchServerPath, type ServerSection, serverPath } from '@/lib/serverRoutes'
import { hasPlugins } from '@/lib/serverSoftware'
import { type ServerDisplayState, serverDisplayState } from '@/lib/serverState'
import { cn } from '@/lib/utils'
import type { Server as ServerRecord } from '@/types/server'
import { AccountMenu } from './AccountMenu'
import { NavItem } from './NavItem'
import { ServerSwitcher } from './ServerSwitcher'
import { UsageSummary } from './UsageSummary'

const sectionLinks: { section: ServerSection; label: string; icon: typeof Archive }[] = [
  { section: 'console', label: 'Console', icon: Terminal },
  { section: 'plugins', label: 'Plugins', icon: Puzzle },
  { section: 'backups', label: 'Backups', icon: Archive },
  { section: 'files', label: 'Files', icon: Folder },
  { section: 'settings', label: 'Settings', icon: Settings },
]

interface SidebarProps {
  isCollapsed?: boolean
  onToggleCollapsed?: () => void
  /** Called after any navigation, so the mobile sheet can close. */
  onNavigate?: () => void
}

export function Sidebar({ isCollapsed = false, onToggleCollapsed, onNavigate }: SidebarProps) {
  const { pathname } = useLocation()
  const { data: servers = [] } = useServers()
  const serverMatch = matchServerPath(pathname)
  const currentServer = serverMatch ? servers.find((server) => server.id === serverMatch.id) : undefined

  return (
    <div className="flex h-full min-h-0 flex-col gap-5 px-3 pt-4 pb-3">
      <div className={cn('flex items-center gap-2 px-2', isCollapsed && 'flex-col gap-3 px-0')}>
        <Link
          to="/servers"
          onClick={onNavigate}
          className="flex min-w-0 items-center gap-2 rounded-control py-1"
          aria-label="Allay, all servers"
        >
          <AllayMark />
          {!isCollapsed && <span className="text-16 font-medium text-text">Allay</span>}
        </Link>
        {onToggleCollapsed && (
          <Tooltip content={isCollapsed ? 'Expand sidebar' : 'Collapse sidebar'} side="right">
            <button
              type="button"
              onClick={onToggleCollapsed}
              aria-label={isCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              aria-expanded={!isCollapsed}
              className={cn(
                'grid size-7 place-items-center rounded-control text-faint transition-colors duration-fast hover:bg-hover hover:text-text',
                !isCollapsed && 'ml-auto',
              )}
            >
              <Icon glyph={PanelLeft} />
            </button>
          </Tooltip>
        )}
      </div>

      <nav aria-label="Main" className="flex min-h-0 flex-1 flex-col gap-0.5 overflow-y-auto">
        {serverMatch && currentServer ? (
          <ServerNav
            server={currentServer}
            servers={servers}
            section={serverMatch.section}
            isCollapsed={isCollapsed}
            onNavigate={onNavigate}
          />
        ) : (
          <GlobalNav pathname={pathname} servers={servers} isCollapsed={isCollapsed} onNavigate={onNavigate} />
        )}
      </nav>

      <div className="flex flex-col gap-3">
        {!isCollapsed && <UsageSummary />}
        <div className="h-px bg-border" />
        <AccountMenu isCollapsed={isCollapsed} />
      </div>
    </div>
  )
}

interface GlobalNavProps {
  pathname: string
  servers: ServerRecord[]
  isCollapsed: boolean
  onNavigate?: () => void
}

function GlobalNav({ pathname, servers, isCollapsed, onNavigate }: GlobalNavProps) {
  return (
    <>
      <NavItem
        to="/servers"
        label="Servers"
        icon={Server}
        isActive={pathname === '/servers'}
        isCollapsed={isCollapsed}
        onNavigate={onNavigate}
      />
      {servers.length > 0 && (
        <div className="mt-3 flex flex-col gap-0.5">
          {!isCollapsed && <p className="px-3 pb-1.5 text-12 text-faint">Your servers</p>}
          {servers.map((server) => (
            <NavItem
              key={server.id}
              to={serverPath(server.id)}
              label={server.name}
              leading={<StateMark state={serverDisplayState(server)} className={isCollapsed ? undefined : 'ml-1'} />}
              trailing={<SidebarStateWord state={serverDisplayState(server)} />}
              isCollapsed={isCollapsed}
              onNavigate={onNavigate}
            />
          ))}
        </div>
      )}
      <div className="mt-1.5">
        <NavItem
          to="/servers/new"
          label="New server"
          icon={Plus}
          isActive={pathname === '/servers/new'}
          isCollapsed={isCollapsed}
          onNavigate={onNavigate}
        />
      </div>
    </>
  )
}

const failedStates: ServerDisplayState[] = ['crashed', 'install-failed']

function SidebarStateWord({ state }: { state: ServerDisplayState }) {
  return (
    <span
      className={cn(
        'font-mono text-12',
        failedStates.includes(state) ? 'text-bad' : 'text-faint group-hover/nav:text-muted',
      )}
    >
      {state === 'install-failed' ? 'failed' : state}
    </span>
  )
}

interface ServerNavProps {
  server: ServerRecord
  servers: ServerRecord[]
  section: ServerSection
  isCollapsed: boolean
  onNavigate?: () => void
}

function ServerNav({ server, servers, section, isCollapsed, onNavigate }: ServerNavProps) {
  return (
    <>
      <NavItem to="/servers" label="All servers" icon={ChevronLeft} isCollapsed={isCollapsed} onNavigate={onNavigate} />
      <div className="mt-3 mb-4">
        <ServerSwitcher
          current={server}
          servers={servers}
          section={section}
          isCollapsed={isCollapsed}
          onNavigate={onNavigate}
        />
      </div>
      {sectionLinks
        .filter((link) => link.section !== 'plugins' || hasPlugins(server.type))
        .map((link) => (
          <NavItem
            key={link.section}
            to={serverPath(server.id, link.section)}
            label={link.label}
            icon={link.icon}
            isActive={section === link.section}
            isCollapsed={isCollapsed}
            onNavigate={onNavigate}
          />
        ))}
    </>
  )
}
