import { Box, FileText, History, type LucideIcon, MemoryStick, RotateCw, Rows3, SlidersHorizontal } from 'lucide-react'
import { useSearchParams } from 'react-router-dom'
import { toast } from 'sonner'
import { ErrorState } from '@/components/shared/ErrorState'
import { Button } from '@/components/ui/button'
import { Icon } from '@/components/ui/icon'
import { Skeleton } from '@/components/ui/skeleton'
import { useRestartServer } from '@/hooks/useServerActions'
import { useServerConfig } from '@/hooks/useServerConfig'
import { cn } from '@/lib/utils'
import { AutomationSection } from './sections/AutomationSection'
import { GameSettingsSection } from './sections/GameSettingsSection'
import { MetadataSection } from './sections/MetadataSection'
import { RawPropertiesSection } from './sections/RawPropertiesSection'
import { ResourcesSection } from './sections/ResourcesSection'
import { VersionSection } from './sections/VersionSection'

const sections = [
  { id: 'identity', label: 'Identity', icon: Rows3 },
  { id: 'resources', label: 'Resources', icon: MemoryStick },
  { id: 'version', label: 'Version and Java', icon: Box },
  { id: 'automation', label: 'Automation', icon: History },
  { id: 'game', label: 'Game rules', icon: SlidersHorizontal },
  { id: 'properties', label: 'server.properties', icon: FileText },
] as const satisfies readonly { id: string; label: string; icon: LucideIcon }[]

type SectionId = (typeof sections)[number]['id']

function sectionDescription(sectionId: SectionId, serverName: string): string {
  switch (sectionId) {
    case 'identity':
      return 'How this server is named, reached and shown in the Minecraft server list.'
    case 'resources':
      return `Memory and JVM flags for the Java process that runs ${serverName}.`
    case 'version':
      return 'The server software, its version and the Java runtime that starts it.'
    case 'automation':
      return 'What Allay does on its own: starting, recovering from crashes and scheduled restarts.'
    case 'game':
      return 'The most used server.properties keys, as form fields.'
    case 'properties':
      return 'The raw file, comments included.'
  }
}

interface ServerSettingsTabProps {
  serverId: string
  serverName: string
  isRunning: boolean
}

export function ServerSettingsTab({ serverId, serverName, isRunning }: ServerSettingsTabProps) {
  const { data: config, isLoading, error, refetch, isRefetching } = useServerConfig(serverId)
  const [searchParams, setSearchParams] = useSearchParams()
  const requestedSection = searchParams.get('section')
  const activeSection = sections.find((section) => section.id === requestedSection) ?? sections[0]

  const selectSection = (id: SectionId) => setSearchParams({ section: id }, { replace: true })

  return (
    <div className="grid grid-cols-1 gap-x-10 gap-y-6 lg:grid-cols-[13.75rem_minmax(0,40rem)]">
      <nav aria-label="Settings sections" className="lg:sticky lg:top-6 lg:self-start">
        <ul className="flex gap-1 overflow-x-auto lg:flex-col">
          {sections.map((section) => {
            const isActive = section.id === activeSection.id
            return (
              <li key={section.id} className="shrink-0">
                <button
                  type="button"
                  onClick={() => selectSection(section.id)}
                  aria-current={isActive ? 'page' : undefined}
                  className={cn(
                    'flex h-9 w-full items-center gap-2.5 rounded-control px-2.5 text-left text-14 font-medium whitespace-nowrap transition-colors duration-fast',
                    isActive ? 'bg-hover text-text' : 'text-muted hover:bg-hover hover:text-text',
                  )}
                >
                  <Icon glyph={section.icon} emphasis="medium" className={isActive ? 'text-text' : 'text-faint'} />
                  {section.label}
                </button>
              </li>
            )
          })}
        </ul>
      </nav>

      <div className="flex min-w-0 flex-col gap-6">
        <RestartNotice serverId={serverId} isRunning={isRunning} sectionId={activeSection.id} />

        <div className="mt-2 flex flex-col gap-1">
          <h2 className="text-22 font-medium text-text">{activeSection.label}</h2>
          <p className="text-16 text-muted">{sectionDescription(activeSection.id, serverName)}</p>
        </div>

        {isLoading ? (
          <div role="status" aria-label="Loading settings" className="flex flex-col gap-4">
            <Skeleton className="h-4 w-40" />
            <Skeleton className="h-9 w-full" />
            <Skeleton className="h-4 w-56" />
            <Skeleton className="h-9 w-full" />
          </div>
        ) : error || !config ? (
          <ErrorState
            title="Failed to load server configuration. Please try again."
            onRetry={() => refetch()}
            isRetrying={isRefetching}
          />
        ) : (
          <div key={activeSection.id}>
            {activeSection.id === 'identity' && <MetadataSection serverId={serverId} config={config} />}
            {activeSection.id === 'resources' && (
              <ResourcesSection serverId={serverId} config={config} isRunning={isRunning} />
            )}
            {activeSection.id === 'version' && (
              <VersionSection serverId={serverId} config={config} isRunning={isRunning} />
            )}
            {activeSection.id === 'automation' && <AutomationSection serverId={serverId} config={config} />}
            {activeSection.id === 'game' && <GameSettingsSection serverId={serverId} isRunning={isRunning} />}
            {activeSection.id === 'properties' && <RawPropertiesSection serverId={serverId} />}
          </div>
        )}
      </div>
    </div>
  )
}

// Names what the notice is about, so it reads as specific to the open section.
const pendingChangesLabel: Record<SectionId, string> = {
  identity: 'Name and port changes',
  resources: 'Memory changes',
  version: 'Java changes',
  automation: 'Automation changes',
  game: 'Game rule changes',
  properties: 'server.properties changes',
}

function RestartNotice({
  serverId,
  isRunning,
  sectionId,
}: {
  serverId: string
  isRunning: boolean
  sectionId: SectionId
}) {
  const restartServer = useRestartServer()

  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-3 rounded-card border border-border bg-panel py-[0.6875rem] pr-4 pl-5">
      <Icon glyph={RotateCw} emphasis="medium" className="text-text" />
      <p className="min-w-0 flex-1 text-14 font-medium text-text">
        {pendingChangesLabel[sectionId]} apply on the next {isRunning ? 'restart' : 'start'}.
      </p>
      {isRunning && (
        <Button
          onClick={() =>
            restartServer.mutate(serverId, { onError: (restartError) => toast.error(restartError.message) })
          }
          isLoading={restartServer.isPending}
        >
          Restart now
        </Button>
      )}
    </div>
  )
}
