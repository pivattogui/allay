import { describe, expect, it } from 'vitest'
import { DEFAULT_WORLD_GENERATION, defaultGameplay, gameplayError, toInitialProperties } from './initialProperties'

describe('toInitialProperties', () => {
  it('sends nothing for an untouched form', () => {
    expect(toInitialProperties(DEFAULT_WORLD_GENERATION, defaultGameplay('1.21.11'), '1.21.11')).toEqual({})
  })

  it('sends only the changed values, trimmed and as numbers', () => {
    const world = { ...DEFAULT_WORLD_GENERATION, levelSeed: ' allay ', levelType: 'flat' as const }
    const gameplay = { ...defaultGameplay('1.21.11'), maxPlayers: '8', onlineMode: false }

    expect(toInitialProperties(world, gameplay, '1.21.11')).toEqual({
      levelSeed: 'allay',
      levelType: 'flat',
      maxPlayers: 8,
      onlineMode: false,
    })
  })

  it('drops the world type and simulation distance on versions that predate them', () => {
    const world = { ...DEFAULT_WORLD_GENERATION, levelType: 'amplified' as const }
    const gameplay = { ...defaultGameplay('1.16.5'), simulationDistance: '6' }

    expect(toInitialProperties(world, gameplay, '1.16.5')).toEqual({})
  })

  it('compares the whitelist with the default of the chosen version', () => {
    expect(defaultGameplay('26.3').whiteList).toBe(true)
    expect(defaultGameplay('1.21.11').whiteList).toBe(false)

    const gameplay = { ...defaultGameplay('26.3'), whiteList: false }
    expect(toInitialProperties(DEFAULT_WORLD_GENERATION, gameplay, '26.3')).toEqual({ whiteList: false })
  })
})

describe('gameplayError', () => {
  it('accepts the defaults and reports out-of-range numbers', () => {
    expect(gameplayError(defaultGameplay('1.21.11'))).toBeNull()
    expect(gameplayError({ ...defaultGameplay('1.21.11'), viewDistance: '2' })).toMatch(/View distance/)
    expect(gameplayError({ ...defaultGameplay('1.21.11'), maxPlayers: 'x' })).toMatch(/Max players/)
  })
})
