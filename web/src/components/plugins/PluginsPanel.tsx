import { useQueryClient } from '@tanstack/react-query'
import { CircleArrowUp, EllipsisVertical, ExternalLink, Plus, Puzzle, RotateCw, Trash2, Upload } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { toast } from 'sonner'
import { FileUploader } from '@/components/files'
import { ConfirmDialog } from '@/components/shared/ConfirmDialog'
import { EmptyState } from '@/components/shared/EmptyState'
import { ErrorState } from '@/components/shared/ErrorState'
import { ModrinthIcon } from '@/components/shared/ModrinthIcon'
import { Button } from '@/components/ui/button'
import { Chip } from '@/components/ui/chip'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Icon } from '@/components/ui/icon'
import { Skeleton } from '@/components/ui/skeleton'
import { Switch } from '@/components/ui/switch'
import { Table, TableBody, TableCell, TableHead, TableHeaderCell, TableRow } from '@/components/ui/table'
import { Tooltip } from '@/components/ui/tooltip'
import { usePlugins, useRemovePlugin, useSetPluginEnabled, useUpdatePlugin } from '@/hooks/usePlugins'
import { useRestartServer } from '@/hooks/useServerActions'
import { serverKeys } from '@/lib/queryKeys'
import { cn } from '@/lib/utils'
import type { InstalledPlugin, PluginChangeResult } from '@/types/plugin'
import type { ServerStatus } from '@/types/server'
import { PluginCatalogDialog } from './PluginCatalogDialog'

interface PluginsPanelProps {
  serverId: string
  serverVersion: string
  serverState: ServerStatus['state']
}

export function PluginsPanel({ serverId, serverVersion, serverState }: PluginsPanelProps) {
  const queryClient = useQueryClient()
  const { data: pluginList, isLoading, isError, refetch, isRefetching } = usePlugins(serverId)
  const updatePlugin = useUpdatePlugin(serverId)
  const setPluginEnabled = useSetPluginEnabled(serverId)
  const removePlugin = useRemovePlugin(serverId)

  const [isCatalogOpen, setIsCatalogOpen] = useState(false)
  const [isUploadOpen, setIsUploadOpen] = useState(false)
  const [pluginToRemove, setPluginToRemove] = useState<InstalledPlugin | null>(null)
  const [busyFilename, setBusyFilename] = useState<string | null>(null)
  const [hasChangesAwaitingRestart, setHasChangesAwaitingRestart] = useState(false)

  const plugins = pluginList?.plugins ?? []
  const installedProjectIds = useMemo(
    () => new Set(plugins.flatMap((plugin) => (plugin.project ? [plugin.project.id] : []))),
    [plugins],
  )

  // A restart loads every jar, so the notice has served its purpose once the server starts again.
  useEffect(() => {
    if (serverState === 'starting') setHasChangesAwaitingRestart(false)
  }, [serverState])

  const noteChange = (change: PluginChangeResult) => {
    if (change.needsRestart) setHasChangesAwaitingRestart(true)
  }

  const changePlugin = async (
    plugin: InstalledPlugin,
    change: () => Promise<PluginChangeResult>,
    successMessage?: string,
  ) => {
    setBusyFilename(plugin.filename)
    try {
      noteChange(await change())
      if (successMessage) toast.success(successMessage)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : `Could not change ${plugin.name}`)
    } finally {
      setBusyFilename(null)
    }
  }

  const toggle = (plugin: InstalledPlugin, enabled: boolean) =>
    changePlugin(plugin, () => setPluginEnabled.mutateAsync({ filename: plugin.filename, enabled }))

  const update = (plugin: InstalledPlugin) =>
    changePlugin(
      plugin,
      () => updatePlugin.mutateAsync(plugin.filename),
      `Updated ${plugin.name} to ${plugin.update?.versionNumber}`,
    )

  const confirmRemove = () => {
    if (!pluginToRemove) return
    changePlugin(
      pluginToRemove,
      () => removePlugin.mutateAsync(pluginToRemove.filename),
      `Removed ${pluginToRemove.name}`,
    )
    setPluginToRemove(null)
  }

  const finishUpload = () => {
    queryClient.invalidateQueries({ queryKey: serverKeys.plugins(serverId) })
    noteChange({ needsRestart: serverState === 'running' || serverState === 'starting' })
  }

  if (isLoading) return <PluginsSkeleton />

  if (isError && !pluginList) {
    return (
      <ErrorState
        title="Couldn’t load plugins"
        description="Allay did not answer. Check that the server process is running, then try again."
        onRetry={() => refetch()}
        isRetrying={isRefetching}
      />
    )
  }

  const addButton = (
    <Button variant="primary" icon={Plus} onClick={() => setIsCatalogOpen(true)} className="h-9">
      Add plugins
    </Button>
  )
  const uploadButton = (
    <Button icon={Upload} onClick={() => setIsUploadOpen(true)} className="h-9">
      Upload .jar
    </Button>
  )

  return (
    <div className="flex flex-col gap-[1.625rem]">
      {hasChangesAwaitingRestart && serverState === 'running' && <RestartNotice serverId={serverId} />}

      {plugins.length === 0 ? (
        <EmptyState
          icon={Puzzle}
          title="No plugins yet"
          description="Add plugins from Modrinth or upload a .jar. Paper loads them when the server starts."
          actions={
            <>
              {addButton}
              {uploadButton}
            </>
          }
        />
      ) : (
        <section aria-labelledby="plugins-title" className="flex flex-col gap-[1.125rem]">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <p className="flex items-baseline gap-3">
              <span id="plugins-title" className="text-16 font-medium text-text">
                {plugins.length} plugin{plugins.length !== 1 ? 's' : ''}
              </span>
              <span className="font-mono text-13 text-muted">Paper {serverVersion}</span>
            </p>
            <div className="flex items-center gap-2">
              {uploadButton}
              {addButton}
            </div>
          </div>

          {pluginList && !pluginList.catalogAvailable && (
            <p className="text-13 text-muted">Modrinth could not be reached, so updates are not checked right now.</p>
          )}

          <Table className="min-w-[46rem]">
            <TableHead>
              <tr>
                <TableHeaderCell>Plugin</TableHeaderCell>
                <TableHeaderCell className="w-[10rem]">Version</TableHeaderCell>
                <TableHeaderCell className="w-[7.5rem]">Source</TableHeaderCell>
                <TableHeaderCell className="w-[6.5rem]">Enabled</TableHeaderCell>
                <TableHeaderCell>
                  <span className="sr-only">Actions</span>
                </TableHeaderCell>
              </tr>
            </TableHead>
            <TableBody>
              {plugins.map((plugin) => (
                <PluginRow
                  key={plugin.filename}
                  plugin={plugin}
                  isBusy={busyFilename === plugin.filename}
                  onToggle={(enabled) => toggle(plugin, enabled)}
                  onUpdate={() => update(plugin)}
                  onRemove={() => setPluginToRemove(plugin)}
                />
              ))}
            </TableBody>
          </Table>
        </section>
      )}

      <PluginCatalogDialog
        serverId={serverId}
        serverVersion={serverVersion}
        installedProjectIds={installedProjectIds}
        open={isCatalogOpen}
        onOpenChange={setIsCatalogOpen}
        onInstalled={noteChange}
      />
      <FileUploader
        serverId={serverId}
        currentPath="plugins"
        open={isUploadOpen}
        onOpenChange={setIsUploadOpen}
        onUploadComplete={finishUpload}
      />
      <ConfirmDialog
        open={pluginToRemove !== null}
        onOpenChange={(open) => !open && setPluginToRemove(null)}
        icon={Trash2}
        title={`Remove ${pluginToRemove?.name}?`}
        description="Allay deletes the jar. The plugin’s settings folder in plugins/ stays, so reinstalling it picks them up again."
        details={
          pluginToRemove && (
            <p className="break-all rounded-card border border-border bg-well px-4 py-3 font-mono text-13 text-text">
              plugins/{pluginToRemove.filename}
            </p>
          )
        }
        confirmLabel="Remove"
        variant="destructive"
        onConfirm={confirmRemove}
      />
    </div>
  )
}

interface PluginRowProps {
  plugin: InstalledPlugin
  isBusy: boolean
  onToggle: (enabled: boolean) => void
  onUpdate: () => void
  onRemove: () => void
}

function PluginRow({ plugin, isBusy, onToggle, onUpdate, onRemove }: PluginRowProps) {
  const projectUrl = plugin.project ? `https://modrinth.com/project/${plugin.project.slug}` : null

  return (
    <TableRow>
      <TableCell className="max-w-[24rem]">
        <span className="flex min-w-0 items-center gap-3">
          <ModrinthIcon iconUrl={plugin.project?.iconUrl} />
          <span className="flex min-w-0 flex-col gap-0.5">
            <span className={cn('truncate font-medium', plugin.enabled ? 'text-text' : 'text-muted')}>
              {plugin.name}
            </span>
            <span className="truncate font-mono text-12 text-faint">{plugin.filename}</span>
          </span>
        </span>
      </TableCell>
      <TableCell className="max-w-[10rem]">
        <span className="block truncate font-mono text-13 text-text-2">{plugin.version ?? '—'}</span>
        {plugin.update && (
          <span className="block truncate font-mono text-12 text-text" title={plugin.update.versionNumber}>
            <span aria-hidden="true">→ </span>
            <span className="sr-only">Update available: </span>
            {plugin.update.versionNumber}
          </span>
        )}
      </TableCell>
      <TableCell>
        <Chip>{plugin.project ? 'Modrinth' : 'Uploaded'}</Chip>
      </TableCell>
      <TableCell>
        <Switch
          checked={plugin.enabled}
          onCheckedChange={onToggle}
          disabled={isBusy}
          aria-label={`Enable ${plugin.name}`}
        />
      </TableCell>
      <TableCell className="w-px">
        <div className="flex items-center justify-end gap-1">
          {/* The newer version sits in the Version column, so the table still fits at 1280 px. */}
          {plugin.update && (
            <Tooltip content={`Update to ${plugin.update.versionNumber}`}>
              <Button
                variant="ghost"
                size="icon"
                icon={CircleArrowUp}
                onClick={onUpdate}
                isLoading={isBusy}
                aria-label={`Update ${plugin.name} to ${plugin.update.versionNumber}`}
              />
            </Tooltip>
          )}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                icon={EllipsisVertical}
                aria-label={`More actions for ${plugin.name}`}
              />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              {projectUrl && (
                <DropdownMenuItem
                  icon={ExternalLink}
                  onSelect={() => window.open(projectUrl, '_blank', 'noopener,noreferrer')}
                >
                  View on Modrinth
                </DropdownMenuItem>
              )}
              <DropdownMenuItem icon={Trash2} tone="danger" onSelect={onRemove} disabled={isBusy}>
                Remove
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </TableCell>
    </TableRow>
  )
}

function RestartNotice({ serverId }: { serverId: string }) {
  const restartServer = useRestartServer()

  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-3 rounded-card border border-border bg-panel py-[0.6875rem] pr-4 pl-5">
      <Icon glyph={RotateCw} emphasis="medium" className="text-text" />
      <p className="min-w-0 flex-1 text-14 font-medium text-text">Plugin changes apply on the next restart.</p>
      <Button
        onClick={() => restartServer.mutate(serverId, { onError: (error) => toast.error(error.message) })}
        isLoading={restartServer.isPending}
      >
        Restart now
      </Button>
    </div>
  )
}

function PluginsSkeleton() {
  return (
    <div role="status" aria-label="Loading plugins" className="flex flex-col gap-[1.125rem]">
      <div className="flex items-center justify-between">
        <Skeleton className="h-5 w-32" />
        <Skeleton className="h-9 w-56 rounded-control" />
      </div>
      <Skeleton className="h-[15rem] w-full rounded-card" />
    </div>
  )
}
