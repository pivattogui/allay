import { SwitchRow } from '@/components/settings/SettingsControls'
import { Input } from '@/components/ui/input'
import { Field } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import {
  DIFFICULTY_OPTIONS,
  type Difficulty,
  GAMEMODE_OPTIONS,
  type Gamemode,
  type GameplaySettings,
  MOTD_MAX_LENGTH,
  supportsSimulationDistance,
} from '@/lib/initialProperties'

interface GameplayFieldsProps {
  settings: GameplaySettings
  onChange: (settings: GameplaySettings) => void
  version: string
  disabled?: boolean
}

const capitalize = (word: string) => word.charAt(0).toUpperCase() + word.slice(1)

export function GameplayFields({ settings, onChange, version, disabled }: GameplayFieldsProps) {
  const update = <Key extends keyof GameplaySettings>(key: Key, value: GameplaySettings[Key]) =>
    onChange({ ...settings, [key]: value })

  const isSimulationDistanceSupported = version === '' || supportsSimulationDistance(version)

  return (
    <div className="flex flex-col gap-6">
      <Field
        label="Message of the day"
        htmlFor="motd"
        hint={`Shown under the name in the server list. Up to ${MOTD_MAX_LENGTH} characters.`}
        hintId="motd-hint"
      >
        <Input
          id="motd"
          value={settings.motd}
          onChange={(e) => update('motd', e.target.value)}
          placeholder="A Minecraft Server"
          maxLength={MOTD_MAX_LENGTH}
          aria-describedby="motd-hint"
          disabled={disabled}
        />
      </Field>

      <div className="grid grid-cols-1 gap-x-8 gap-y-6 sm:grid-cols-[repeat(2,minmax(0,1fr))]">
        <Field label="Game mode" htmlFor="gamemode">
          <Select
            value={settings.gamemode}
            onValueChange={(value) => value && update('gamemode', value as Gamemode)}
            disabled={disabled}
          >
            <SelectTrigger id="gamemode">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {GAMEMODE_OPTIONS.map((mode) => (
                <SelectItem key={mode} value={mode}>
                  {capitalize(mode)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
        <Field label="Difficulty" htmlFor="difficulty">
          <Select
            value={settings.difficulty}
            onValueChange={(value) => value && update('difficulty', value as Difficulty)}
            disabled={disabled}
          >
            <SelectTrigger id="difficulty">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {DIFFICULTY_OPTIONS.map((difficulty) => (
                <SelectItem key={difficulty} value={difficulty}>
                  {capitalize(difficulty)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
      </div>

      <div className="grid grid-cols-1 gap-x-8 gap-y-6 sm:grid-cols-[repeat(3,minmax(0,1fr))]">
        <Field label="Max players" htmlFor="max-players" hint="1–1000" hintId="max-players-hint">
          <Input
            id="max-players"
            type="number"
            inputMode="numeric"
            min={1}
            max={1000}
            value={settings.maxPlayers}
            onChange={(e) => update('maxPlayers', e.target.value)}
            aria-describedby="max-players-hint"
            disabled={disabled}
            isMono
          />
        </Field>
        <Field label="View distance" htmlFor="view-distance" hint="3–32 chunks" hintId="view-distance-hint">
          <Input
            id="view-distance"
            type="number"
            inputMode="numeric"
            min={3}
            max={32}
            value={settings.viewDistance}
            onChange={(e) => update('viewDistance', e.target.value)}
            trailing="chunks"
            aria-describedby="view-distance-hint"
            disabled={disabled}
            isMono
          />
        </Field>
        <Field
          label="Simulation distance"
          htmlFor="simulation-distance"
          hint={isSimulationDistanceSupported ? '3–32 chunks' : 'Available from Minecraft 1.18.'}
          hintId="simulation-distance-hint"
        >
          <Input
            id="simulation-distance"
            type="number"
            inputMode="numeric"
            min={3}
            max={32}
            value={settings.simulationDistance}
            onChange={(e) => update('simulationDistance', e.target.value)}
            trailing="chunks"
            aria-describedby="simulation-distance-hint"
            disabled={disabled || !isSimulationDistanceSupported}
            isMono
          />
        </Field>
      </div>

      <SwitchRow
        id="online-mode"
        label="Verify accounts"
        description="Only players with a paid Minecraft account can join. Turn off only for offline or proxied setups."
        checked={settings.onlineMode}
        onCheckedChange={(checked) => update('onlineMode', checked)}
        disabled={disabled}
      />
      <SwitchRow
        id="white-list"
        label="Whitelist"
        description="Only players on the whitelist can join. Add them from the console once the server runs."
        checked={settings.whiteList}
        onCheckedChange={(checked) => update('whiteList', checked)}
        disabled={disabled}
      />
    </div>
  )
}
