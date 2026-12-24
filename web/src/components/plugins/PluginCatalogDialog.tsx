import { Search } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import { ErrorState } from '@/components/shared/ErrorState'
import { Button } from '@/components/ui/button'
import { Chip } from '@/components/ui/chip'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { useDebouncedValue } from '@/hooks/useDebouncedValue'
import { useInstallPlugin, usePluginSearch } from '@/hooks/usePlugins'
import { formatCompactNumber } from '@/lib/format'
import type { PluginInstallResult, PluginSearchHit } from '@/types/plugin'
import { PluginIcon } from './PluginIcon'

const SEARCH_DELAY_MS = 300

interface PluginCatalogDialogProps {
  serverId: string
  serverVersion: string
  installedProjectIds: ReadonlySet<string>
  open: boolean
  onOpenChange: (open: boolean) => void
  onInstalled: (result: PluginInstallResult) => void
}

export function PluginCatalogDialog({
  serverId,
  serverVersion,
  installedProjectIds,
  open,
  onOpenChange,
  onInstalled,
}: PluginCatalogDialogProps) {
  const [query, setQuery] = useState('')
  const settledQuery = useDebouncedValue(query.trim(), SEARCH_DELAY_MS)
  const search = usePluginSearch(serverId, settledQuery, open)
  const installPlugin = useInstallPlugin(serverId)
  const [installingProjectId, setInstallingProjectId] = useState<string | null>(null)

  const hits = search.data?.pages.flatMap((page) => page.hits) ?? []

  const install = async (hit: PluginSearchHit) => {
    setInstallingProjectId(hit.projectId)
    try {
      const result = await installPlugin.mutateAsync(hit.projectId)
      toast.success(installedMessage(hit.title, result.installed.length - 1))
      onInstalled(result)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : `Could not install ${hit.title}`)
    } finally {
      setInstallingProjectId(null)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent width="lg" className="h-[min(42rem,calc(100dvh-2rem))] overflow-hidden">
        <DialogHeader>
          <DialogTitle>Add plugins</DialogTitle>
          <DialogDescription>
            Plugins from Modrinth that run on Paper <span className="font-mono text-13">{serverVersion}</span>. Allay
            also installs the plugins each one needs.
          </DialogDescription>
        </DialogHeader>
        <div className="px-6 pt-5 pb-3">
          <Input
            type="search"
            leadingIcon={Search}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search Modrinth"
            aria-label="Search plugins"
            autoFocus
          />
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-6 pb-6" aria-busy={search.isFetching}>
          {search.isPending ? (
            <ResultsSkeleton />
          ) : search.isError ? (
            <ErrorState
              title="Couldn’t search Modrinth"
              description={search.error.message}
              onRetry={() => search.refetch()}
              isRetrying={search.isRefetching}
            />
          ) : hits.length === 0 ? (
            <p className="py-10 text-center text-14 text-muted">
              No plugin for Paper {serverVersion} matches “{settledQuery}”.
            </p>
          ) : (
            <>
              <ul aria-label="Search results" className="flex flex-col">
                {hits.map((hit) => (
                  <CatalogResult
                    key={hit.projectId}
                    hit={hit}
                    isInstalled={installedProjectIds.has(hit.projectId)}
                    isInstalling={installingProjectId === hit.projectId}
                    isInstallBlocked={installingProjectId !== null}
                    onInstall={() => install(hit)}
                  />
                ))}
              </ul>
              {search.hasNextPage && (
                <div className="flex justify-center pt-4">
                  <Button variant="ghost" onClick={() => search.fetchNextPage()} isLoading={search.isFetchingNextPage}>
                    Show more
                  </Button>
                </div>
              )}
            </>
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}

function installedMessage(title: string, dependencyCount: number): string {
  if (dependencyCount === 0) return `Installed ${title}`
  return `Installed ${title} and ${dependencyCount} plugin${dependencyCount === 1 ? '' : 's'} it needs`
}

interface CatalogResultProps {
  hit: PluginSearchHit
  isInstalled: boolean
  isInstalling: boolean
  isInstallBlocked: boolean
  onInstall: () => void
}

function CatalogResult({ hit, isInstalled, isInstalling, isInstallBlocked, onInstall }: CatalogResultProps) {
  return (
    <li className="flex items-start gap-3 border-b border-border py-3.5 last:border-b-0">
      <PluginIcon iconUrl={hit.iconUrl} size="lg" />
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <p className="flex min-w-0 items-baseline gap-2">
          <a
            href={`https://modrinth.com/project/${hit.slug}`}
            target="_blank"
            rel="noreferrer"
            className="truncate rounded-xs text-14 font-medium text-text hover:underline hover:underline-offset-2"
          >
            {hit.title}
          </a>
          <span className="min-w-0 truncate text-12 text-faint">by {hit.author}</span>
        </p>
        <p className="line-clamp-2 text-13 text-muted">{hit.description}</p>
        <p className="font-mono text-12 text-faint">{formatCompactNumber(hit.downloads)} downloads</p>
      </div>
      <div className="flex h-10 shrink-0 items-center">
        {isInstalled ? (
          <Chip>Installed</Chip>
        ) : (
          <Button
            onClick={onInstall}
            isLoading={isInstalling}
            disabled={isInstallBlocked && !isInstalling}
            aria-label={`Install ${hit.title}`}
          >
            Install
          </Button>
        )}
      </div>
    </li>
  )
}

function ResultsSkeleton() {
  return (
    <div role="status" aria-label="Searching Modrinth" className="flex flex-col">
      {['first', 'second', 'third', 'fourth'].map((key) => (
        <div key={key} className="flex items-start gap-3 border-b border-border py-3.5 last:border-b-0">
          <Skeleton className="size-10 rounded-control" />
          <div className="flex flex-1 flex-col gap-2">
            <Skeleton className="h-4 w-40" />
            <Skeleton className="h-3.5 w-full" />
            <Skeleton className="h-3 w-24" />
          </div>
        </div>
      ))}
    </div>
  )
}
