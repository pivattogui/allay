import { useEffect, useState } from 'react'
import { ErrorState } from '@/components/shared/ErrorState'
import { Input } from '@/components/ui/input'
import { Field } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { useToast } from '@/hooks/use-toast'
import { useServerProperties, useUpdateServerProperties } from '@/hooks/useServerProperties'
import { SettingsActions, SwitchRow } from '../SettingsControls'

interface GameSettingsSectionProps {
  serverId: string
  isRunning: boolean
}

interface GameSettings {
  motd: string
  'max-players': string
  difficulty: string
  gamemode: string
  pvp: string
  hardcore: string
  'spawn-protection': string
  'view-distance': string
}

const DIFFICULTY_OPTIONS = ['peaceful', 'easy', 'normal', 'hard']
const GAMEMODE_OPTIONS = ['survival', 'creative', 'adventure', 'spectator']

export function GameSettingsSection({ serverId, isRunning }: GameSettingsSectionProps) {
  const { data: properties, isLoading } = useServerProperties(serverId)
  const updateProperties = useUpdateServerProperties(serverId)
  const { toast } = useToast()

  // Extract game-specific settings
  const [settings, setSettings] = useState<Partial<GameSettings>>({})
  const [hasChanges, setHasChanges] = useState(false)

  // Initialize settings when properties load
  useEffect(() => {
    if (properties) {
      setSettings({
        motd: properties.motd || 'A Minecraft Server',
        'max-players': properties['max-players'] || '20',
        difficulty: properties.difficulty || 'normal',
        gamemode: properties.gamemode || 'survival',
        pvp: properties.pvp || 'true',
        hardcore: properties.hardcore || 'false',
        'spawn-protection': properties['spawn-protection'] || '16',
        'view-distance': properties['view-distance'] || '10',
      })
      setHasChanges(false)
    }
  }, [properties])

  const handleChange = (key: keyof GameSettings, value: string) => {
    setSettings((prev) => ({ ...prev, [key]: value }))
    setHasChanges(true)
  }

  const handleBooleanChange = (key: keyof GameSettings, checked: boolean) => {
    handleChange(key, checked ? 'true' : 'false')
  }

  const handleSave = async () => {
    if (!properties) return

    try {
      // Merge updated settings with existing properties
      const updatedProperties = { ...properties, ...settings }
      await updateProperties.mutateAsync(updatedProperties)
      toast({
        title: 'Game settings saved',
        description: isRunning ? 'Server restart required to apply changes' : undefined,
      })
      setHasChanges(false)
    } catch {
      toast({ title: 'Failed to save game settings', variant: 'destructive' })
    }
  }

  const handleReset = () => {
    if (properties) {
      setSettings({
        motd: properties.motd || 'A Minecraft Server',
        'max-players': properties['max-players'] || '20',
        difficulty: properties.difficulty || 'normal',
        gamemode: properties.gamemode || 'survival',
        pvp: properties.pvp || 'true',
        hardcore: properties.hardcore || 'false',
        'spawn-protection': properties['spawn-protection'] || '16',
        'view-distance': properties['view-distance'] || '10',
      })
      setHasChanges(false)
    }
  }

  if (isLoading) {
    return (
      <div role="status" aria-label="Loading game rules" className="flex flex-col gap-4">
        {['a', 'b', 'c', 'd'].map((key) => (
          <Skeleton key={key} className="h-9 w-full" />
        ))}
      </div>
    )
  }

  if (!properties) {
    return <ErrorState title="Failed to load server.properties" />
  }

  return (
    <div className="flex flex-col gap-8">
      <Field label="Message of the Day (MOTD)" htmlFor="motd" hint="Message displayed in the server list">
        <Input
          id="motd"
          value={settings.motd || ''}
          onChange={(e) => handleChange('motd', e.target.value)}
          placeholder="A Minecraft Server"
        />
      </Field>

      <div className="grid grid-cols-1 gap-6 sm:grid-cols-[repeat(2,minmax(0,1fr))]">
        <Field label="Max Players" htmlFor="max-players" hint="Maximum number of concurrent players (1-1000)">
          <Input
            id="max-players"
            type="number"
            inputMode="numeric"
            min="1"
            max="1000"
            value={settings['max-players'] || ''}
            onChange={(e) => handleChange('max-players', e.target.value)}
            isMono
          />
        </Field>

        <Field label="Difficulty" htmlFor="difficulty">
          <Select value={settings.difficulty} onValueChange={(value) => handleChange('difficulty', value)}>
            <SelectTrigger id="difficulty">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {DIFFICULTY_OPTIONS.map((diff) => (
                <SelectItem key={diff} value={diff}>
                  {diff.charAt(0).toUpperCase() + diff.slice(1)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>

        <Field label="Default Gamemode" htmlFor="gamemode">
          <Select value={settings.gamemode} onValueChange={(value) => handleChange('gamemode', value)}>
            <SelectTrigger id="gamemode">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {GAMEMODE_OPTIONS.map((mode) => (
                <SelectItem key={mode} value={mode}>
                  {mode.charAt(0).toUpperCase() + mode.slice(1)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>

        <Field
          label="View Distance (chunks)"
          htmlFor="view-distance"
          hint="Render distance in chunks (3-32, higher = more performance impact)"
        >
          <Input
            id="view-distance"
            type="number"
            inputMode="numeric"
            min="3"
            max="32"
            value={settings['view-distance'] || ''}
            onChange={(e) => handleChange('view-distance', e.target.value)}
            isMono
          />
        </Field>

        <Field
          label="Spawn Protection (blocks)"
          htmlFor="spawn-protection"
          hint="Radius around spawn point where non-ops cannot break/place blocks"
        >
          <Input
            id="spawn-protection"
            type="number"
            inputMode="numeric"
            min="0"
            max="100"
            value={settings['spawn-protection'] || ''}
            onChange={(e) => handleChange('spawn-protection', e.target.value)}
            isMono
          />
        </Field>
      </div>

      <div className="flex flex-col gap-6">
        <SwitchRow
          id="pvp"
          label="PVP Enabled"
          description="Allow players to damage each other"
          checked={settings.pvp === 'true'}
          onCheckedChange={(checked) => handleBooleanChange('pvp', checked)}
        />
        <SwitchRow
          id="hardcore"
          label="Hardcore Mode"
          description="Players are banned on death, difficulty locked to hard"
          checked={settings.hardcore === 'true'}
          onCheckedChange={(checked) => handleBooleanChange('hardcore', checked)}
        />
      </div>

      <SettingsActions
        hasChanges={hasChanges}
        isSaving={updateProperties.isPending}
        onSave={handleSave}
        onDiscard={handleReset}
      />
    </div>
  )
}
