import { Clock, Loader2, RotateCcw } from 'lucide-react'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Switch } from '@/components/ui/switch'
import { useToast } from '@/hooks/use-toast'
import { type ServerConfig, useUpdateServerConfig } from '@/hooks/useServerConfig'
import { useSystemInfo } from '@/hooks/useSystemInfo'

interface AutomationSectionProps {
  serverId: string
  config: ServerConfig
}

const SCHEDULE_PRESETS = [
  { value: '0 0 * * *', label: 'Daily at midnight' },
  { value: '0 4 * * *', label: 'Daily at 4 AM' },
  { value: '0 0 * * 0', label: 'Weekly on Sunday' },
  { value: '0 0 1 * *', label: 'Monthly on 1st' },
]

// Matches the backend changeset (restart_limit 0..10).
const MAX_RESTART_LIMIT = 10

const NO_SCHEDULE = 'none'
const CUSTOM_SCHEDULE = 'custom'

function initialScheduleOption(schedule: string | null): string {
  if (!schedule) return NO_SCHEDULE
  return SCHEDULE_PRESETS.some((preset) => preset.value === schedule) ? schedule : CUSTOM_SCHEDULE
}

export function AutomationSection({ serverId, config }: AutomationSectionProps) {
  const [autoStart, setAutoStart] = useState(config.autoStart)
  const [autoRestart, setAutoRestart] = useState(config.autoRestart)
  const [restartLimit, setRestartLimit] = useState(config.restartLimit.toString())
  // Kept apart so typing a custom expression does not change which option is
  // selected (that coupling unmounted the input on the first keystroke).
  const [scheduleOption, setScheduleOption] = useState(() => initialScheduleOption(config.restartSchedule))
  const [customSchedule, setCustomSchedule] = useState(() =>
    initialScheduleOption(config.restartSchedule) === CUSTOM_SCHEDULE ? (config.restartSchedule ?? '') : '',
  )
  const { toast } = useToast()

  const updateConfig = useUpdateServerConfig(serverId)
  const { data: systemInfo } = useSystemInfo()
  const scheduleTimezone = systemInfo?.scheduleTimezone ?? 'Etc/UTC'

  const isCustomSchedule = scheduleOption === CUSTOM_SCHEDULE
  const restartSchedule =
    scheduleOption === NO_SCHEDULE ? null : isCustomSchedule ? customSchedule.trim() : scheduleOption

  const hasChanges =
    autoStart !== config.autoStart ||
    autoRestart !== config.autoRestart ||
    parseInt(restartLimit, 10) !== config.restartLimit ||
    restartSchedule !== config.restartSchedule

  const handleSave = async () => {
    if (!hasChanges) return

    const limit = parseInt(restartLimit, 10)
    if (Number.isNaN(limit) || limit < 0 || limit > MAX_RESTART_LIMIT) {
      toast({ title: `Restart limit must be between 0 and ${MAX_RESTART_LIMIT}`, variant: 'destructive' })
      return
    }

    if (isCustomSchedule && !restartSchedule) {
      toast({ title: 'Enter a cron expression for the custom schedule', variant: 'destructive' })
      return
    }

    try {
      await updateConfig.mutateAsync({
        autoStart,
        autoRestart,
        restartLimit: limit,
        restartSchedule,
      })
      toast({ title: 'Automation settings updated successfully' })
    } catch {
      toast({ title: 'Failed to update automation settings', variant: 'destructive' })
    }
  }

  return (
    <div className="space-y-6 pb-4">
      {/* Auto-start Toggle */}
      <div className="flex items-center justify-between space-x-4">
        <div className="space-y-1 flex-1">
          <Label htmlFor="auto-start" className="text-base">
            Auto-start on Launch
          </Label>
          <p className="text-sm text-muted-foreground">Automatically start the server when the application launches</p>
        </div>
        <Switch id="auto-start" checked={autoStart} onCheckedChange={setAutoStart} disabled={updateConfig.isPending} />
      </div>

      {/* Auto-restart Toggle */}
      <div className="flex items-center justify-between space-x-4">
        <div className="space-y-1 flex-1">
          <Label htmlFor="auto-restart" className="text-base">
            Auto-restart on Crash
          </Label>
          <p className="text-sm text-muted-foreground">Automatically restart the server if it crashes unexpectedly</p>
        </div>
        <Switch
          id="auto-restart"
          checked={autoRestart}
          onCheckedChange={setAutoRestart}
          disabled={updateConfig.isPending}
        />
      </div>

      {/* Restart Limit */}
      <div className="space-y-2">
        <Label htmlFor="restart-limit" className="flex items-center gap-2">
          <RotateCcw className="h-4 w-4" />
          Restart Attempt Limit
        </Label>
        <Input
          id="restart-limit"
          type="number"
          min="0"
          max={MAX_RESTART_LIMIT}
          value={restartLimit}
          onChange={(e) => setRestartLimit(e.target.value)}
          disabled={updateConfig.isPending}
          className="w-32"
        />
        <p className="text-xs text-muted-foreground">
          Maximum restart attempts within 10 minutes before giving up (0-{MAX_RESTART_LIMIT})
        </p>
      </div>

      {/* Restart Schedule */}
      <div className="space-y-2">
        <Label htmlFor="restart-schedule" className="flex items-center gap-2">
          <Clock className="h-4 w-4" />
          Scheduled Restart
        </Label>
        <Select value={scheduleOption} onValueChange={setScheduleOption}>
          <SelectTrigger id="restart-schedule" className="w-full">
            <SelectValue placeholder="Select schedule" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={NO_SCHEDULE}>None</SelectItem>
            {SCHEDULE_PRESETS.map((preset) => (
              <SelectItem key={preset.value} value={preset.value}>
                {preset.label}
              </SelectItem>
            ))}
            <SelectItem value={CUSTOM_SCHEDULE}>Custom cron expression</SelectItem>
          </SelectContent>
        </Select>

        {isCustomSchedule && (
          <Input
            aria-label="Custom cron expression"
            placeholder="0 0 * * * (cron format)"
            value={customSchedule}
            onChange={(e) => setCustomSchedule(e.target.value)}
            disabled={updateConfig.isPending}
            className="font-mono text-sm"
          />
        )}

        <p className="text-xs text-muted-foreground">
          {scheduleOption === NO_SCHEDULE
            ? 'No scheduled restarts'
            : isCustomSchedule
              ? 'Enter a cron expression (e.g., 0 0 * * * for daily at midnight)'
              : 'Server will restart automatically on this schedule'}
          {scheduleOption !== NO_SCHEDULE && ` Times are in ${scheduleTimezone} (set with ALLAY_TIMEZONE).`}
        </p>
      </div>

      {/* Save Button */}
      <Button onClick={handleSave} disabled={!hasChanges || updateConfig.isPending}>
        {updateConfig.isPending ? (
          <>
            <Loader2 className="h-4 w-4 animate-spin mr-2" />
            Saving...
          </>
        ) : (
          'Save Changes'
        )}
      </Button>
    </div>
  )
}
