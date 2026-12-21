import { describe, expect, it } from 'vitest'
import { isDowngrade } from './minecraftVersion'

describe('isDowngrade', () => {
  it('detects older versions', () => {
    expect(isDowngrade('1.21.11', '1.21.4')).toBe(true)
    expect(isDowngrade('26.1', '1.21.11')).toBe(true)
    expect(isDowngrade('1.21.1', '1.21')).toBe(true)
  })

  it('allows upgrades, same version and release candidates of the same version', () => {
    expect(isDowngrade('1.21.4', '1.21.11')).toBe(false)
    expect(isDowngrade('1.21', '1.21.1')).toBe(false)
    expect(isDowngrade('26.4', '26.4')).toBe(false)
    expect(isDowngrade('26.4', '26.4-rc-2')).toBe(false)
  })
})
