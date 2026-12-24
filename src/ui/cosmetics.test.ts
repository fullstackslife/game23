import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { AchievementId } from './achievements'
import {
  BOARD_THEMES,
  COSMETIC_KEY,
  getActiveBoardTheme,
  getBoardTheme,
  isThemeUnlocked,
  loadSelectedThemeId,
  resetCosmeticCache,
  selectBoardTheme,
} from './cosmetics'

class MemoryStorage {
  private data = new Map<string, string>()
  getItem(key: string): string | null {
    return this.data.get(key) ?? null
  }
  setItem(key: string, value: string): void {
    this.data.set(key, value)
  }
  removeItem(key: string): void {
    this.data.delete(key)
  }
}

const original = globalThis.localStorage
let store: MemoryStorage

beforeEach(() => {
  store = new MemoryStorage()
  Object.defineProperty(globalThis, 'localStorage', { value: store, configurable: true })
  resetCosmeticCache()
})

afterEach(() => {
  resetCosmeticCache()
  if (original === undefined) Reflect.deleteProperty(globalThis, 'localStorage')
  else Object.defineProperty(globalThis, 'localStorage', { value: original, configurable: true })
})

describe('board cosmetics', () => {
  it('defines five finishes with valid colours and clear achievement unlocks', () => {
    expect(BOARD_THEMES.map((t) => t.id)).toEqual(['slate', 'gilded', 'frost', 'ember', 'royal'])
    expect(BOARD_THEMES[0]!.unlock).toBeNull()
    for (const theme of BOARD_THEMES) {
      expect(theme.swatch).toHaveLength(3)
      for (const color of theme.swatch) expect(color).toMatch(/^#[0-9a-f]{6}$/i)
      expect(theme.accent).toMatch(/^#[0-9a-f]{6}$/i)
      expect(theme.name.length).toBeGreaterThan(2)
      expect(theme.blurb.length).toBeGreaterThan(6)
    }
    expect(BOARD_THEMES.find((t) => t.id === 'gilded')!.unlock).toBe('firstWin')
    expect(BOARD_THEMES.find((t) => t.id === 'ember')!.unlock).toBe('wave30')
    expect(BOARD_THEMES.find((t) => t.id === 'royal')!.unlock).toBe('allMapsWon')
  })

  it('unlocks finishes only from the matching achievements', () => {
    const none = new Set<AchievementId>()
    expect(isThemeUnlocked('slate', none)).toBe(true)
    for (const id of ['gilded', 'frost', 'ember', 'royal'] as const) expect(isThemeUnlocked(id, none)).toBe(false)
    const firstWin = new Set<AchievementId>(['firstWin'])
    expect(isThemeUnlocked('gilded', firstWin)).toBe(true)
    expect(isThemeUnlocked('frost', firstWin)).toBe(false)
    const all = new Set<AchievementId>(['firstWin', 'noLeakClassic', 'wave30', 'allMapsWon'])
    for (const theme of BOARD_THEMES) expect(isThemeUnlocked(theme.id, all)).toBe(true)
  })

  it('persists an unlocked selection and refuses locked ones', () => {
    expect(loadSelectedThemeId()).toBe('slate')
    resetCosmeticCache()
    expect(getActiveBoardTheme().id).toBe('slate')
    expect(selectBoardTheme('gilded', new Set())).toBe(false)
    expect(store.getItem(COSMETIC_KEY)).toBeNull()
    expect(getActiveBoardTheme().id).toBe('slate')

    expect(selectBoardTheme('gilded', new Set<AchievementId>(['firstWin']))).toBe(true)
    expect(store.getItem(COSMETIC_KEY)).toBe('gilded')
    expect(getActiveBoardTheme().id).toBe('gilded')

    // A fresh page load reads the stored selection without needing an achievement set.
    resetCosmeticCache()
    store.setItem('game23-achievements-v1', JSON.stringify(['firstWin']))
    expect(getActiveBoardTheme().id).toBe('gilded')
    expect(loadSelectedThemeId()).toBe('gilded')
  })

  it('falls back to Slate when the stored finish is unknown or no longer unlocked', () => {
    store.setItem(COSMETIC_KEY, 'neon')
    resetCosmeticCache()
    expect(loadSelectedThemeId()).toBe('slate')
    store.setItem(COSMETIC_KEY, 'royal')
    resetCosmeticCache()
    expect(getActiveBoardTheme().id).toBe('slate')
    expect(getBoardTheme('royal').name).toBe('Royal Standard')
    expect(getBoardTheme('missing').id).toBe('slate')
    expect(selectBoardTheme('unknown' as never, new Set())).toBe(false)
  })

  it('does not crash when storage is blocked', () => {
    Object.defineProperty(globalThis, 'localStorage', {
      value: {
        getItem() {
          throw new Error('blocked')
        },
        setItem() {
          throw new Error('blocked')
        },
      },
      configurable: true,
    })
    resetCosmeticCache()
    expect(getActiveBoardTheme().id).toBe('slate')
    expect(selectBoardTheme('slate')).toBe(false)
  })
})
