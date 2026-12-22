import { CalendarClock } from 'lucide-react'
import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Field, Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { useUpdateBackupConfig } from '@/hooks/useBackups'
import type { BackupConfig } from '@/lib/api'

interface BackupScheduleDialogProps {
  serverId: string
  config: BackupConfig
  open: boolean
  onOpenChange: (open: boolean) => void
}

export function BackupScheduleDialog({ serverId, config, open, onOpenChange }: BackupScheduleDialogProps) {
  const updateConfigMutation = useUpdateBackupConfig(serverId)
  const [editEnabled, setEditEnabled] = useState(config.enabled)
  const [editInterval, setEditInterval] = useState(String(config.intervalMinutes))
  const [editMaxBackups, setEditMaxBackups] = useState(String(config.maxBackups))
  const [editIncludeLogs, setEditIncludeLogs] = useState(config.includeLogs)

  useEffect(() => {
    if (!open) return
    setEditEnabled(config.enabled)
    setEditInterval(String(config.intervalMinutes))
    setEditMaxBackups(String(config.maxBackups))
    setEditIncludeLogs(config.includeLogs)
  }, [open, config])

  const handleSaveConfig = async () => {
    try {
      await updateConfigMutation.mutateAsync({
        enabled: editEnabled,
        intervalMinutes: parseInt(editInterval, 10) || 60,
        maxBackups: parseInt(editMaxBackups, 10) || 10,
        includeLogs: editIncludeLogs,
      })
      toast.success('Backup configuration updated')
      onOpenChange(false)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Failed to update config')
    }
  }

  const isSaving = updateConfigMutation.isPending

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent width="md">
        <DialogHeader icon={CalendarClock}>
          <DialogTitle>Automatic backups</DialogTitle>
          <DialogDescription>Configure automatic backup schedule and retention.</DialogDescription>
        </DialogHeader>
        <DialogBody className="gap-6">
          <div className="flex items-center justify-between gap-4">
            <div className="flex flex-col gap-1">
              <Label htmlFor="backup-enabled">Automatic Backups</Label>
              <p className="text-13 text-muted">Schedule periodic backups automatically</p>
            </div>
            <Switch id="backup-enabled" checked={editEnabled} onCheckedChange={setEditEnabled} disabled={isSaving} />
          </div>

          {editEnabled && (
            <>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-[repeat(2,minmax(0,1fr))]">
                <Field label="Interval (minutes)" htmlFor="interval">
                  <Input
                    id="interval"
                    type="number"
                    inputMode="numeric"
                    min={5}
                    max={1440}
                    value={editInterval}
                    onChange={(e) => setEditInterval(e.target.value)}
                    disabled={isSaving}
                    isMono
                  />
                </Field>
                <Field label="Scheduled backups to keep" htmlFor="max-backups">
                  <Input
                    id="max-backups"
                    type="number"
                    inputMode="numeric"
                    min={1}
                    max={100}
                    value={editMaxBackups}
                    onChange={(e) => setEditMaxBackups(e.target.value)}
                    disabled={isSaving}
                    isMono
                  />
                </Field>
              </div>

              <p className="text-13 text-muted">
                A backup runs once the interval has passed since the last scheduled one, but only if a player is online
                or someone played since then, so an idle server is not archived again. Retention removes only scheduled
                backups; manual, pre-import and pre-migration backups are kept until you delete them.
              </p>

              <div className="flex items-center justify-between gap-4">
                <div className="flex flex-col gap-1">
                  <Label htmlFor="include-logs">Include logs</Label>
                  <p className="text-13 text-muted">Include server log files in backups</p>
                </div>
                <Switch
                  id="include-logs"
                  checked={editIncludeLogs}
                  onCheckedChange={setEditIncludeLogs}
                  disabled={isSaving}
                />
              </div>
            </>
          )}
        </DialogBody>
        <DialogFooter>
          <Button variant="ghost" size="lg" onClick={() => onOpenChange(false)} disabled={isSaving}>
            Cancel
          </Button>
          <Button variant="primary" size="lg" onClick={handleSaveConfig} isLoading={isSaving}>
            Save Changes
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
