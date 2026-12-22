import { Field } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { formatBytes, formatDateTime, formatServerType } from '@/lib/format'
import type { SourceBackup } from '@/types/server'

interface BackupSourcePickerProps {
  backups: SourceBackup[] | undefined
  isLoading: boolean
  selectedBackupId: string
  onSelect: (backup: SourceBackup) => void
  disabled?: boolean
}

export function BackupSourcePicker({
  backups,
  isLoading,
  selectedBackupId,
  onSelect,
  disabled,
}: BackupSourcePickerProps) {
  if (isLoading) return <Skeleton className="h-9 w-full" />

  if (!backups || backups.length === 0) {
    return (
      <p className="rounded-card border border-border bg-well px-4 py-3 text-14 text-muted">
        No backups yet. Back up a server first, or upload an archive instead.
      </p>
    )
  }

  const selectBackup = (backupId: string) => {
    const backup = backups.find((candidate) => candidate.id === backupId)
    if (backup) onSelect(backup)
  }

  return (
    <Field
      label="Backup"
      htmlFor="source-backup"
      hint="The whole server is copied: world, configs and plugins."
      hintId="source-backup-hint"
    >
      <Select value={selectedBackupId || undefined} onValueChange={selectBackup} disabled={disabled}>
        <SelectTrigger id="source-backup" aria-describedby="source-backup-hint">
          <SelectValue placeholder="Select a backup" />
        </SelectTrigger>
        <SelectContent>
          {backups.map((backup) => (
            <SelectItem key={backup.id} value={backup.id}>
              {backupLabel(backup)}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </Field>
  )
}

function backupLabel(backup: SourceBackup): string {
  const software =
    backup.serverType && backup.serverVersion
      ? `${formatServerType(backup.serverType)} ${backup.serverVersion}`
      : 'version unknown'

  return [backup.serverName, formatDateTime(backup.createdAt), software, formatBytes(backup.sizeBytes)].join(' · ')
}
