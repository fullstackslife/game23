import { describe, expect, it } from 'vitest'
import { MAPS } from '../content/maps'
import { mapLook, MAP_LOOKS } from './mapLooks'
import { enemyVisualRadius, ENEMY_VISUAL_SCALE } from './silhouettes'

const hex = /^#[0-9a-f]{6}$/i
const rgba = /^rgba?\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}\s*(?:,\s*(?:0|1|0?\.\d+)\s*)?\)$/i

const colorKeys = [
  'buildA',
  'buildB',
  'buildJoint',
  'buildTop',
  'buildEdge',
  'buildTuft',
  'buildBracket',
  'ground',
  'groundShade',
  'blockHi',
  'blockTop',
  'blockFace',
  'blockAccent',
  'skyTop',
  'skyMid',
  'skyLow',
  'sun',
  'light',
  'shade',
  'accent',
  'accentHi',
] as const

describe('presentation system', () => {
  it('gives all seven maps a distinct look with scene tagline', () => {
    const maps = Object.values(MAPS)
    expect(maps).toHaveLength(7)
    const styles = new Set(maps.map((m) => mapLook(m.id).style))
    const skies = new Set(maps.map((m) => mapLook(m.id).skyTop))
    const buildTiles = new Set(maps.map((m) => mapLook(m.id).buildA))
    expect(styles.size).toBe(7)
    expect(skies.size).toBe(7)
    expect(buildTiles.size).toBe(7)
    for (const map of maps) {
      const look = mapLook(map.id)
      expect(look.tagline.length).toBeGreaterThan(12)
      expect(look.lightAlpha).toBeGreaterThan(0)
      expect(look.accent).toMatch(hex)
    }
  })

  it('uses valid CSS colours for every MapLook field', () => {
    for (const [key, look] of Object.entries(MAP_LOOKS)) {
      for (const field of colorKeys) {
        const value = look[field]
        expect(
          hex.test(value) || rgba.test(value),
          `${key}.${field} is not a valid colour: ${value}`,
        ).toBe(true)
      }
      // These fields are passed to hexA(), which accepts only hex values.
      for (const field of ['light', 'shade', 'accent', 'accentHi', 'skyTop', 'skyMid', 'skyLow', 'sun'] as const) {
        expect(hex.test(look[field]), `${key}.${field} must be hex: ${look[field]}`).toBe(true)
      }
      // Alpha-style detail fields already carry their own alpha.
      expect(look.buildEdge).toMatch(/^rgba\(/)
      expect(look.buildTuft).toMatch(/^rgba\(/)
    }
  })

  it('draws enemies larger than their hit footprint so small sprites read clearly', () => {
    expect(ENEMY_VISUAL_SCALE).toBeGreaterThan(1.2)
    expect(enemyVisualRadius('grunt', 10)).toBeGreaterThan(12)
    expect(enemyVisualRadius('swarm', 7)).toBeGreaterThan(9)
    expect(enemyVisualRadius('tank', 14)).toBeGreaterThan(17)
    expect(enemyVisualRadius('boss', 22)).toBeLessThanOrEqual(25)
  })
})
