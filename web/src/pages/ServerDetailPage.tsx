import { Navigate, useLocation, useParams, useSearchParams } from 'react-router-dom'
import { BackupList } from '@/components/backups/BackupList'
import { ConsoleView } from '@/components/console/ConsoleView'
import { FileBrowser } from '@/components/files'
import { Page, pageGutter } from '@/components/layout/Page'
import { ModpackInstallPanel } from '@/components/modpacks/ModpackInstallPanel'
import { PluginsPanel } from '@/components/plugins/PluginsPanel'
import { ServerHeader } from '@/components/server/ServerHeader'
import { ServerSettingsTab } from '@/components/settings/ServerSettingsTab'
import { ErrorState } from '@/components/shared/ErrorState'
import { Skeleton } from '@/components/ui/skeleton'
import { useServers } from '@/hooks/useServers'
import { isServerSection, matchServerPath, serverPath } from '@/lib/serverRoutes'
import { hasPlugins } from '@/lib/serverSoftware'
import { cn } from '@/lib/utils'
import { NotFoundPage } from './NotFoundPage'

export function ServerDetailPage() {
  const { id = '' } = useParams<{ id: string }>()
  const { pathname } = useLocation()
  const [searchParams] = useSearchParams()
  const { data: servers, isLoading, isError, refetch, isRefetching, dataUpdatedAt } = useServers()

  // Links from before the sidebar used `?tab=`; keep them working.
  const legacyTab = searchParams.get('tab')
  if (isServerSection(legacyTab)) return <Navigate to={serverPath(id, legacyTab)} replace />

  const section = matchServerPath(pathname)?.section ?? 'console'

  if (isLoading) return <ServerPageSkeleton />

  if (isError && !servers) {
    return (
      <div className={cn('pt-8', pageGutter)}>
        <ErrorState
          title="Couldn’t load this server"
          description="Allay did not answer. Check that the server process is running, then try again."
          onRetry={() => refetch()}
          isRetrying={isRefetching}
        />
      </div>
    )
  }

  const server = servers?.find((candidate) => candidate.id === id)
  if (!server) return <NotFoundPage />
  // The switcher keeps the open section, which a non-Paper server does not have.
  if (section === 'plugins' && !hasPlugins(server.type)) return <Navigate to={serverPath(id)} replace />

  return (
    <Page className={section === 'console' || section === 'files' ? 'h-full' : undefined}>
      <ServerHeader server={server} isStartPrimary={section === 'console'} />
      <div
        className={cn(
          'flex min-h-0 flex-1 flex-col pt-6 pb-4',
          pageGutter,
          section !== 'console' && section !== 'files' && 'pb-12',
        )}
      >
        {section === 'console' && server.install && <ModpackInstallPanel key={server.id} server={server} />}
        {section === 'console' && !server.install && (
          <ConsoleView
            key={server.id}
            serverId={server.id}
            serverState={server.status.state}
            lastError={server.status.lastError}
            uptimeSeconds={server.status.uptime}
            uptimeReadAt={dataUpdatedAt}
          />
        )}
        {section === 'plugins' && (
          <PluginsPanel
            key={server.id}
            serverId={server.id}
            serverVersion={server.version}
            serverState={server.status.state}
          />
        )}
        {section === 'backups' && <BackupList key={server.id} serverId={server.id} />}
        {section === 'files' && (
          <FileBrowser
            key={server.id}
            serverId={server.id}
            serverName={server.name}
            initialPath={searchParams.get('path') ?? ''}
          />
        )}
        {section === 'settings' && (
          <ServerSettingsTab
            key={server.id}
            serverId={server.id}
            serverName={server.name}
            isRunning={server.status.state === 'running'}
          />
        )}
      </div>
    </Page>
  )
}

function ServerPageSkeleton() {
  return (
    <div role="status" aria-label="Loading server">
      <div className={cn('flex flex-col gap-4 border-b border-border pt-9 pb-7', pageGutter)}>
        <Skeleton className="h-8 w-64" />
        <Skeleton className="h-4 w-96 max-w-full" />
      </div>
      <div className={cn('pt-6', pageGutter)}>
        <Skeleton className="h-[5.25rem] w-full rounded-card" />
      </div>
    </div>
  )
}
