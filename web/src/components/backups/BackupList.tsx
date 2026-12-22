import { Archive, Download, EllipsisVertical, Plus, RefreshCw, RotateCcw, Trash2, Upload } from 'lucide-react'
import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { ConfirmDialog } from '@/components/shared/ConfirmDialog'
import { EmptyState } from '@/components/shared/EmptyState'
import { ErrorState } from '@/components/shared/ErrorState'
import { Button } from '@/components/ui/button'
import { Chip } from '@/components/ui/chip'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Icon } from '@/components/ui/icon'
import { Skeleton } from '@/components/ui/skeleton'
import { Table, TableBody, TableCell, TableHead, TableHeaderCell, TableRow } from '@/components/ui/table'
import { Tooltip } from '@/components/ui/tooltip'
import { useBackups, useCreateBackup, useDeleteBackup, useRestoreBackup } from '@/hooks/useBackups'
import { getAuthHeaders } from '@/lib/api'
import { backendFetch as fetch } from '@/lib/backend'
import { formatBytes, formatDateTime } from '@/lib/format'
import { cn } from '@/lib/utils'
import type { Backup } from '@/types/server'
import { AutomaticBackupsPanel } from './AutomaticBackupsPanel'
import { ImportDialog } from './ImportDialog'

interface BackupListProps {
  serverId: string
}

const kindLabels: Record<string, string> = {
  manual: 'Manual',
  scheduled: 'Scheduled',
  'pre-import': 'Pre-import',
  'pre-migration': 'Pre-migration',
}

function kindLabel(type: string): string {
  return kindLabels[type] ?? type.charAt(0).toUpperCase() + type.slice(1)
}

type PendingConfirmation = { type: 'restore' | 'delete'; backup: Backup }

export function BackupList({ serverId }: BackupListProps) {
  const [pollInterval, setPollInterval] = useState<number | undefined>(undefined)
  const { data, isLoading, isError, refetch, isRefetching } = useBackups(serverId, pollInterval)
  const createBackupMutation = useCreateBackup(serverId)
  const restoreBackupMutation = useRestoreBackup(serverId)
  const deleteBackupMutation = useDeleteBackup(serverId)

  const [actionLoading, setActionLoading] = useState<string | null>(null)
  const [confirmAction, setConfirmAction] = useState<PendingConfirmation | null>(null)
  const [isImportOpen, setIsImportOpen] = useState(false)

  const backups = data?.backups || []
  const hasPending = backups.some((b) => b.status === 'pending')
  const diskBytes = backups.reduce((sum, b) => (b.status === 'completed' ? sum + b.sizeBytes : sum), 0)

  useEffect(() => {
    setPollInterval(hasPending ? 3000 : undefined)
  }, [hasPending])

  const handleCreateBackup = () => {
    createBackupMutation.mutate('manual', {
      onError: (error) => toast.error(error.message || 'Failed to create backup'),
    })
  }

  const executeRestore = async (backupId: string) => {
    setActionLoading(backupId)
    try {
      await restoreBackupMutation.mutateAsync(backupId)
      toast.success('Backup restored successfully')
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Failed to restore backup')
    } finally {
      setActionLoading(null)
    }
  }

  const executeDelete = async (backupId: string) => {
    setActionLoading(backupId)
    try {
      await deleteBackupMutation.mutateAsync(backupId)
      toast.success('Backup deleted successfully')
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Failed to delete backup')
    } finally {
      setActionLoading(null)
    }
  }

  const handleConfirm = () => {
    if (!confirmAction) return
    if (confirmAction.type === 'restore') {
      executeRestore(confirmAction.backup.id)
    } else {
      executeDelete(confirmAction.backup.id)
    }
    setConfirmAction(null)
  }

  const handleDownloadBackup = async (backupId: string, filename: string) => {
    try {
      const res = await fetch(`/api/backups/${serverId}/${backupId}/download`, {
        method: 'POST',
        headers: getAuthHeaders(),
      })
      if (res.ok) {
        const { downloadPath } = (await res.json()) as { downloadPath: string }
        const a = document.createElement('a')
        a.href = downloadPath
        a.download = filename
        document.body.appendChild(a)
        a.click()
        document.body.removeChild(a)
      } else {
        const data = await res.json()
        toast.error(data.error || 'Failed to download backup')
      }
    } catch {
      toast.error('Failed to download backup')
    }
  }

  if (isLoading) return <BackupsSkeleton />

  if (isError && !data) {
    return (
      <ErrorState
        title="Couldn’t load backups"
        description="Allay did not answer. Check that the server process is running, then try again."
        onRetry={() => refetch()}
        isRetrying={isRefetching}
      />
    )
  }

  const backUpNowButton = (
    <Button
      variant="primary"
      icon={Plus}
      onClick={handleCreateBackup}
      className="h-9"
      isLoading={createBackupMutation.isPending}
    >
      Back up now
    </Button>
  )
  const importButton = (
    <Button icon={Upload} onClick={() => setIsImportOpen(true)} className="h-9">
      Import archive
    </Button>
  )

  return (
    <div className="flex flex-col gap-[1.625rem]">
      {data?.config && <AutomaticBackupsPanel serverId={serverId} config={data.config} />}

      {backups.length === 0 ? (
        <EmptyState
          icon={Archive}
          title="No backups yet"
          description="Create your first backup to protect your server data, or turn on automatic backups above."
          actions={
            <>
              {backUpNowButton}
              {importButton}
            </>
          }
        />
      ) : (
        <section aria-labelledby="backups-title" className="flex flex-col gap-[1.125rem]">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <p className="flex items-baseline gap-3">
              <span id="backups-title" className="text-16 font-medium text-text">
                {backups.length} backup{backups.length !== 1 ? 's' : ''}
              </span>
              <span className="font-mono text-13 text-muted">{formatBytes(diskBytes)} on disk</span>
            </p>
            <div className="flex items-center gap-2">
              {importButton}
              {backUpNowButton}
            </div>
          </div>

          <Table className="min-w-[52rem]">
            <TableHead>
              <tr>
                <TableHeaderCell className="w-[33.75rem]">Archive</TableHeaderCell>
                <TableHeaderCell className="w-[8.75rem]">Kind</TableHeaderCell>
                <TableHeaderCell className="w-[8.75rem]">Size</TableHeaderCell>
                <TableHeaderCell>Created</TableHeaderCell>
                <TableHeaderCell>
                  <span className="sr-only">Actions</span>
                </TableHeaderCell>
              </tr>
            </TableHead>
            <TableBody>
              {backups.map((backup) => (
                <BackupRow
                  key={backup.id}
                  backup={backup}
                  isBusy={actionLoading === backup.id}
                  onRestore={() => setConfirmAction({ type: 'restore', backup })}
                  onDelete={() => setConfirmAction({ type: 'delete', backup })}
                  onDownload={() => handleDownloadBackup(backup.id, backup.filename)}
                />
              ))}
            </TableBody>
          </Table>
        </section>
      )}

      <ConfirmDialog
        open={confirmAction?.type === 'restore'}
        onOpenChange={(open) => !open && setConfirmAction(null)}
        icon={RotateCcw}
        title="Restore this backup?"
        description="This will overwrite current server data."
        details={confirmAction && <BackupSummary backup={confirmAction.backup} />}
        confirmLabel="Restore"
        onConfirm={handleConfirm}
      />
      <ConfirmDialog
        open={confirmAction?.type === 'delete'}
        onOpenChange={(open) => !open && setConfirmAction(null)}
        icon={Trash2}
        title="Delete this backup?"
        description={`Are you sure you want to delete “${confirmAction?.backup.filename}”? This cannot be undone.`}
        confirmLabel="Delete"
        variant="destructive"
        onConfirm={handleConfirm}
      />
      <ImportDialog serverId={serverId} open={isImportOpen} onOpenChange={setIsImportOpen} />
    </div>
  )
}

interface BackupRowProps {
  backup: Backup
  isBusy: boolean
  onRestore: () => void
  onDelete: () => void
  onDownload: () => void
}

function BackupRow({ backup, isBusy, onRestore, onDelete, onDownload }: BackupRowProps) {
  const isCompleted = backup.status === 'completed'
  const isPending = backup.status === 'pending'

  return (
    <TableRow className="[&>td]:h-[3.3125rem]">
      <TableCell className="max-w-[28rem]">
        <span className="flex min-w-0 items-center gap-3">
          <Icon
            glyph={isPending ? RefreshCw : Archive}
            className={cn('text-muted', isPending && 'animate-spin motion-reduce:animate-none')}
          />
          <span className={cn('truncate font-mono text-13', isCompleted ? 'text-text' : 'text-faint')}>
            {backup.filename}
          </span>
        </span>
      </TableCell>
      <TableCell>
        <Chip>{kindLabel(backup.type)}</Chip>
      </TableCell>
      <TableCell className="whitespace-nowrap font-mono text-13 text-text-2">
        {isCompleted ? formatBytes(backup.sizeBytes) : <span className="text-faint">—</span>}
      </TableCell>
      <TableCell className="whitespace-nowrap font-mono text-13 text-text-2">
        {formatDateTime(backup.createdAt)}
      </TableCell>
      <TableCell className="w-px">
        <div className="flex items-center justify-end gap-1">
          {isPending && <Chip tone="pending">Creating</Chip>}
          {backup.status === 'failed' && (
            <>
              <Chip tone="bad">Failed</Chip>
              <Tooltip content="Delete">
                <Button
                  variant="ghost"
                  size="icon"
                  icon={Trash2}
                  onClick={onDelete}
                  aria-label={`Delete ${backup.filename}`}
                />
              </Tooltip>
            </>
          )}
          {isCompleted && (
            <>
              <Button variant="ghost" icon={RotateCcw} onClick={onRestore} isLoading={isBusy}>
                Restore
              </Button>
              <Tooltip content="Download">
                <Button
                  variant="ghost"
                  size="icon"
                  icon={Download}
                  onClick={onDownload}
                  aria-label={`Download ${backup.filename}`}
                />
              </Tooltip>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    variant="ghost"
                    size="icon"
                    icon={EllipsisVertical}
                    aria-label={`More actions for ${backup.filename}`}
                  />
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem icon={Trash2} tone="danger" onSelect={onDelete}>
                    Delete
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </>
          )}
        </div>
      </TableCell>
    </TableRow>
  )
}

function BackupSummary({ backup }: { backup: Backup }) {
  return (
    <div className="flex flex-col gap-1.5 rounded-card border border-border bg-well px-4 py-3 font-mono">
      <span className="break-all text-14 text-text">{backup.filename}</span>
      <span className="flex gap-6 text-12 text-muted">
        <span>{formatBytes(backup.sizeBytes)}</span>
        <span>{formatDateTime(backup.createdAt)}</span>
      </span>
    </div>
  )
}

function BackupsSkeleton() {
  return (
    <div role="status" aria-label="Loading backups" className="flex flex-col gap-8">
      <Skeleton className="h-20 w-full rounded-card" />
      <div className="flex flex-col gap-3">
        <Skeleton className="h-5 w-48" />
        {['first', 'second', 'third'].map((row) => (
          <Skeleton key={row} className="h-12 w-full" />
        ))}
      </div>
    </div>
  )
}
