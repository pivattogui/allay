import { CalendarClock } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Icon } from '@/components/ui/icon'
import { Switch } from '@/components/ui/switch'
import { useUpdateBackupConfig } from '@/hooks/useBackups'
import type { BackupConfig } from '@/lib/api'
import { BackupScheduleDialog } from './BackupScheduleDialog'

function formatInterval(minutes: number): string {
  if (minutes % 1440 === 0) return `${minutes / 1440} d`
  if (minutes % 60 === 0) return `${minutes / 60} h`
  return `${minutes} min`
}

interface AutomaticBackupsPanelProps {
  serverId: string
  config: BackupConfig
}

export function AutomaticBackupsPanel({ serverId, config }: AutomaticBackupsPanelProps) {
  const updateConfigMutation = useUpdateBackupConfig(serverId)
  const [isEditing, setIsEditing] = useState(false)

  const toggleEnabled = (enabled: boolean) => {
    updateConfigMutation.mutate(
      {
        enabled,
        intervalMinutes: config.intervalMinutes,
        maxBackups: config.maxBackups,
        includeLogs: config.includeLogs,
      },
      {
        onSuccess: () => toast.success(enabled ? 'Automatic backups on' : 'Automatic backups off'),
        onError: (error) => toast.error(error.message || 'Failed to update config'),
      },
    )
  }

  return (
    <section
      aria-labelledby="automatic-backups-title"
      className="flex flex-wrap items-center gap-x-6 gap-y-4 rounded-card border border-border bg-panel px-6 py-4"
    >
      <div className="flex min-w-[min(100%,18rem)] flex-1 items-start gap-4">
        <Icon glyph={CalendarClock} size={20} className="mt-0.5 text-muted" />
        <div className="flex min-w-0 flex-col gap-1">
          <h2 id="automatic-backups-title" className="text-16 font-medium text-text">
            Automatic backups
          </h2>
          {config.enabled ? (
            <ul className="flex flex-wrap gap-x-7 text-13 whitespace-nowrap text-muted">
              <li>
                Every <span className="font-mono text-text-2">{formatInterval(config.intervalMinutes)}</span>
              </li>
              <li>
                Keeps the last <span className="font-mono text-text-2">{config.maxBackups}</span>
              </li>
              <li>Logs {config.includeLogs ? 'included' : 'excluded'}</li>
            </ul>
          ) : (
            <p className="text-13 text-muted">Off. Backups run only when you start one.</p>
          )}
        </div>
      </div>
      <div className="flex items-center gap-6">
        <Switch
          checked={config.enabled}
          onCheckedChange={toggleEnabled}
          disabled={updateConfigMutation.isPending}
          aria-label="Automatic backups"
        />
        <Button onClick={() => setIsEditing(true)}>Edit schedule</Button>
      </div>
      <BackupScheduleDialog serverId={serverId} config={config} open={isEditing} onOpenChange={setIsEditing} />
    </section>
  )
}
