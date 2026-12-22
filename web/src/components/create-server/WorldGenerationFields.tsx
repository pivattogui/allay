import { SwitchRow } from '@/components/settings/SettingsControls'
import { Input } from '@/components/ui/input'
import { Field } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import {
  LEVEL_TYPE_OPTIONS,
  type LevelType,
  supportsLevelType,
  type WorldGenerationSettings,
} from '@/lib/initialProperties'

interface WorldGenerationFieldsProps {
  settings: WorldGenerationSettings
  onChange: (settings: WorldGenerationSettings) => void
  version: string
  disabled?: boolean
}

export function WorldGenerationFields({ settings, onChange, version, disabled }: WorldGenerationFieldsProps) {
  const update = <Key extends keyof WorldGenerationSettings>(key: Key, value: WorldGenerationSettings[Key]) =>
    onChange({ ...settings, [key]: value })

  const isLevelTypeSupported = version === '' || supportsLevelType(version)

  return (
    <div className="flex flex-col gap-6">
      <div className="grid grid-cols-1 gap-x-8 gap-y-6 sm:grid-cols-[repeat(2,minmax(0,1fr))]">
        <Field label="Seed" htmlFor="level-seed" hint="Leave empty for a random world." hintId="level-seed-hint">
          <Input
            id="level-seed"
            value={settings.levelSeed}
            onChange={(e) => update('levelSeed', e.target.value)}
            placeholder="Random"
            aria-describedby="level-seed-hint"
            autoComplete="off"
            spellCheck={false}
            disabled={disabled}
            isMono
          />
        </Field>
        <Field
          label="World type"
          htmlFor="level-type"
          hint={isLevelTypeSupported ? undefined : 'Available from Minecraft 1.19.'}
          hintId="level-type-hint"
        >
          <Select
            value={settings.levelType}
            onValueChange={(value) => value && update('levelType', value as LevelType)}
            disabled={disabled || !isLevelTypeSupported}
          >
            <SelectTrigger id="level-type" aria-describedby={isLevelTypeSupported ? undefined : 'level-type-hint'}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {LEVEL_TYPE_OPTIONS.map((option) => (
                <SelectItem key={option.value} value={option.value}>
                  {option.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
      </div>
      <SwitchRow
        id="generate-structures"
        label="Generate structures"
        description="Villages, temples, strongholds and the like."
        checked={settings.generateStructures}
        onCheckedChange={(checked) => update('generateStructures', checked)}
        disabled={disabled}
      />
      <SwitchRow
        id="hardcore"
        label="Hardcore"
        description="One life: players are banned when they die, and difficulty is locked to hard."
        checked={settings.hardcore}
        onCheckedChange={(checked) => update('hardcore', checked)}
        disabled={disabled}
      />
    </div>
  )
}
