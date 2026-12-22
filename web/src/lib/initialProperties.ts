import type { InitialProperties } from './api'
import { isVersionAtLeast } from './minecraftVersion'

export type LevelType = NonNullable<InitialProperties['levelType']>
export type Gamemode = NonNullable<InitialProperties['gamemode']>
export type Difficulty = NonNullable<InitialProperties['difficulty']>

export interface WorldGenerationSettings {
  levelSeed: string
  levelType: LevelType
  generateStructures: boolean
  hardcore: boolean
}

// Numbers stay strings while they are typed, like the other inputs of the form.
export interface GameplaySettings {
  gamemode: Gamemode
  difficulty: Difficulty
  motd: string
  maxPlayers: string
  onlineMode: boolean
  whiteList: boolean
  viewDistance: string
  simulationDistance: string
}

export const LEVEL_TYPE_OPTIONS: { value: LevelType; label: string }[] = [
  { value: 'normal', label: 'Default' },
  { value: 'flat', label: 'Superflat' },
  { value: 'large_biomes', label: 'Large biomes' },
  { value: 'amplified', label: 'Amplified' },
]

export const GAMEMODE_OPTIONS: Gamemode[] = ['survival', 'creative', 'adventure', 'spectator']
export const DIFFICULTY_OPTIONS: Difficulty[] = ['peaceful', 'easy', 'normal', 'hard']

export const MOTD_MAX_LENGTH = 59

// World preset ids (minecraft:flat…) are what level-type accepts since 1.19;
// older versions used other names, so the choice is only offered from 1.19.
export function supportsLevelType(version: string): boolean {
  return isVersionAtLeast(version, '1.19')
}

export function supportsSimulationDistance(version: string): boolean {
  return isVersionAtLeast(version, '1.18')
}

export const DEFAULT_WORLD_GENERATION: WorldGenerationSettings = {
  levelSeed: '',
  levelType: 'normal',
  generateStructures: true,
  hardcore: false,
}

/** Minecraft's own defaults (minecraft.wiki/w/Server.properties); the whitelist is on by default from 26.3. */
export function defaultGameplay(version: string): GameplaySettings {
  return {
    gamemode: 'survival',
    difficulty: 'easy',
    motd: '',
    maxPlayers: '20',
    onlineMode: true,
    whiteList: isVersionAtLeast(version, '26.3'),
    viewDistance: '10',
    simulationDistance: '10',
  }
}

/**
 * Only the values that differ from Minecraft's defaults, so an untouched form
 * writes nothing and the server keeps the defaults of the version it runs.
 */
export function toInitialProperties(
  world: WorldGenerationSettings,
  gameplay: GameplaySettings,
  version: string,
): InitialProperties {
  const defaults = defaultGameplay(version)
  const properties: InitialProperties = {}

  if (world.levelSeed.trim() !== '') properties.levelSeed = world.levelSeed.trim()
  if (supportsLevelType(version) && world.levelType !== DEFAULT_WORLD_GENERATION.levelType)
    properties.levelType = world.levelType
  if (world.generateStructures !== DEFAULT_WORLD_GENERATION.generateStructures)
    properties.generateStructures = world.generateStructures
  if (world.hardcore !== DEFAULT_WORLD_GENERATION.hardcore) properties.hardcore = world.hardcore

  if (gameplay.gamemode !== defaults.gamemode) properties.gamemode = gameplay.gamemode
  if (gameplay.difficulty !== defaults.difficulty) properties.difficulty = gameplay.difficulty
  if (gameplay.motd.trim() !== '') properties.motd = gameplay.motd.trim()
  if (gameplay.maxPlayers !== defaults.maxPlayers) properties.maxPlayers = Number(gameplay.maxPlayers)
  if (gameplay.onlineMode !== defaults.onlineMode) properties.onlineMode = gameplay.onlineMode
  if (gameplay.whiteList !== defaults.whiteList) properties.whiteList = gameplay.whiteList
  if (gameplay.viewDistance !== defaults.viewDistance) properties.viewDistance = Number(gameplay.viewDistance)
  if (supportsSimulationDistance(version) && gameplay.simulationDistance !== defaults.simulationDistance)
    properties.simulationDistance = Number(gameplay.simulationDistance)

  return properties
}

/** The first problem with the gameplay numbers, as a sentence for a toast, or null. */
export function gameplayError(gameplay: GameplaySettings): string | null {
  const inRange = (value: string, min: number, max: number) => {
    const parsed = Number(value)
    return Number.isInteger(parsed) && parsed >= min && parsed <= max
  }

  if (!inRange(gameplay.maxPlayers, 1, 1000)) return 'Max players must be between 1 and 1000'
  if (!inRange(gameplay.viewDistance, 3, 32)) return 'View distance must be between 3 and 32 chunks'
  if (!inRange(gameplay.simulationDistance, 3, 32)) return 'Simulation distance must be between 3 and 32 chunks'
  return null
}
