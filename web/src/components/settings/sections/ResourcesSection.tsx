import { useState } from 'react'
import { Input } from '@/components/ui/input'
import { Field, Label } from '@/components/ui/label'
import { Slider } from '@/components/ui/slider'
import { Textarea } from '@/components/ui/textarea'
import { useToast } from '@/hooks/use-toast'
import { type ServerConfig, useUpdateServerConfig } from '@/hooks/useServerConfig'
import { maxServerRamMb, useSystemInfo } from '@/hooks/useSystemInfo'
import { formatMemoryMb } from '@/lib/format'
import { SettingsActions, SettingsGroup } from '../SettingsControls'

const MIN_RAM_MB = 512
const RAM_STEP_MB = 256

interface ResourcesSectionProps {
  serverId: string
  config: ServerConfig
  isRunning: boolean
}

export function ResourcesSection({ serverId, config }: ResourcesSectionProps) {
  const [ramMin, setRamMin] = useState(config.ramMinMb)
  const [ramMax, setRamMax] = useState(config.ramMaxMb)
  const [jvmArgs, setJvmArgs] = useState(config.jvmArgs || '')
  const { toast } = useToast()

  const updateConfig = useUpdateServerConfig(serverId)
  const { data: systemInfo } = useSystemInfo()
  const hostRamMb = systemInfo?.totalRamMb ?? null
  // Never clip a value that is already saved, even if the host shrank since.
  const ramLimit = Math.max(maxServerRamMb(hostRamMb), config.ramMaxMb)

  const hasChanges = ramMin !== config.ramMinMb || ramMax !== config.ramMaxMb || jvmArgs !== (config.jvmArgs || '')

  const handleSave = async () => {
    if (!hasChanges) return

    if (ramMin > ramMax) {
      toast({ title: 'Minimum RAM cannot exceed maximum RAM', variant: 'destructive' })
      return
    }

    try {
      const result = await updateConfig.mutateAsync({
        ramMinMb: ramMin,
        ramMaxMb: ramMax,
        jvmArgs: jvmArgs || null,
      })
      toast({
        title: 'Resources updated successfully',
        description: result.needsRestart ? 'Server restart required to apply changes' : undefined,
      })
    } catch {
      toast({ title: 'Failed to update resources', variant: 'destructive' })
    }
  }

  const handleDiscard = () => {
    setRamMin(config.ramMinMb)
    setRamMax(config.ramMaxMb)
    setJvmArgs(config.jvmArgs || '')
  }

  const parseMb = (value: string) => {
    const parsed = parseInt(value, 10)
    return Number.isNaN(parsed) ? 0 : parsed
  }

  return (
    <div className="flex flex-col gap-10">
      <SettingsGroup title="Memory allocation" description="Minimum is reserved at start; maximum is the heap ceiling.">
        <div className="flex flex-col gap-2">
          <Slider
            value={[Math.min(ramMin, ramLimit), Math.min(ramMax, ramLimit)]}
            min={MIN_RAM_MB}
            max={ramLimit}
            step={RAM_STEP_MB}
            minStepsBetweenThumbs={0}
            onValueChange={([nextMin, nextMax]) => {
              setRamMin(nextMin)
              setRamMax(nextMax)
            }}
            thumbLabels={['Minimum memory', 'Maximum memory']}
          />
          <div className="flex justify-between font-mono text-12 text-faint">
            <span>{MIN_RAM_MB} MB</span>
            <span>{hostRamMb ? `${ramLimit} MB host limit` : `${ramLimit} MB limit`}</span>
          </div>
        </div>
        <div className="grid grid-cols-1 gap-6 sm:grid-cols-[repeat(2,minmax(0,12.5rem))]">
          <Field label="Minimum" htmlFor="ram-min" hint={formatMemoryMb(ramMin)}>
            <Input
              id="ram-min"
              type="number"
              inputMode="numeric"
              min={MIN_RAM_MB}
              max={ramMax}
              step={RAM_STEP_MB}
              value={ramMin}
              onChange={(e) => setRamMin(parseMb(e.target.value))}
              trailing="MB"
              isMono
            />
          </Field>
          <Field label="Maximum" htmlFor="ram-max" hint={formatMemoryMb(ramMax)}>
            <Input
              id="ram-max"
              type="number"
              inputMode="numeric"
              min={ramMin}
              max={ramLimit}
              step={RAM_STEP_MB}
              value={ramMax}
              onChange={(e) => setRamMax(parseMb(e.target.value))}
              trailing="MB"
              isMono
            />
          </Field>
        </div>
        {hostRamMb && (
          <p className="text-13 text-muted">
            Host memory available to Allay: {formatMemoryMb(hostRamMb)}. Leave room for the OS and other servers.
          </p>
        )}
      </SettingsGroup>

      <div className="flex flex-col gap-2">
        <Label htmlFor="jvmArgs" className="text-16 text-text">
          JVM arguments
        </Label>
        <Textarea
          id="jvmArgs"
          value={jvmArgs}
          onChange={(e) => setJvmArgs(e.target.value)}
          placeholder="-XX:+UseG1GC -XX:MaxGCPauseMillis=200"
          aria-describedby="jvm-args-hint"
          rows={3}
          spellCheck={false}
          isMono
        />
        <p id="jvm-args-hint" className="text-12 text-faint">
          Custom JVM flags for performance tuning (e.g., -XX:+UseG1GC, -XX:MaxGCPauseMillis=200)
        </p>
      </div>

      <SettingsActions
        hasChanges={hasChanges}
        isSaving={updateConfig.isPending}
        onSave={handleSave}
        onDiscard={handleDiscard}
      />
    </div>
  )
}
