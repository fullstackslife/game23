import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { ModeId } from '../core/types'
import {
  ACHIEVEMENTS,
  ALL_MAP_IDS,
  achievementName,
  achievementProgress,
  evaluateEndRunAchievements,
  loadMapClears,
  loadUnlockedAchievements,
} from './achievements'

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
  clear(): void {
    this.data.clear()
  }
}

const original = globalThis.localStorage

beforeEach(() => {
  Object.defineProperty(globalThis, 'localStorage', { value: new MemoryStorage(), configurable: true })
})

afterEach(() => {
  if (original === undefined) Reflect.deleteProperty(globalThis, 'localStorage')
  else Object.defineProperty(globalThis, 'localStorage', { value: original, configurable: true })
})

function baseOpts(over: Partial<Parameters<typeof evaluateEndRunAchievements>[0]> = {}) {
  return {
    won: false,
    mode: 'classic' as ModeId,
    mapId: 'openYard',
    difficulty: 'normal' as const,
    wavesCompleted: 0,
    highestWave: 1,
    cleanWaves: 0,
    maxExtraRoute: 0,
    leaked: false,
    maxStreak: 0,
    maxComboMul: 1,
    playerCaptures: 0,
    aiCaptures: 0,
    ...over,
  }
}

describe('batch 4 achievements', () => {
  it('includes Thirty Deep and Map Master with clear names', () => {
    expect(ACHIEVEMENTS).toHaveLength(18)
    expect(ACHIEVEMENTS.find((a) => a.id === 'wave30')!.name).toBe('Thirty Deep')
    expect(ACHIEVEMENTS.find((a) => a.id === 'allMapsWon')!.name).toBe('Map Master')
    expect(achievementName('wave30')).toBe('Thirty Deep')
    expect(achievementName('allMapsWon')).toBe('Map Master')
  })

  it('unlocks wave30 only once wave 30 has started, in any mode', () => {
    const early = evaluateEndRunAchievements(baseOpts({ mode: 'survival', highestWave: 29 }))
    expect(early).not.toContain('wave30')
    const late = evaluateEndRunAchievements(baseOpts({ mode: 'survival', highestWave: 30 }))
    expect(late).toContain('wave30')
    expect(loadUnlockedAchievements().has('wave30')).toBe(true)
    // Re-evaluating never duplicates the unlock.
    expect(evaluateEndRunAchievements(baseOpts({ mode: 'classic', highestWave: 40 }))).not.toContain('wave30')
  })

  it('unlocks Map Master after winning all 7 maps, with Citadel counted at Survival wave 20', () => {
    expect(achievementProgress('allMapsWon')).toBe('0/7')
    const steps: { mode: ModeId; mapId: string; won: boolean; highestWave?: number }[] = [
      { mode: 'classic', mapId: 'openYard', won: true },
      { mode: 'classic', mapId: 'crossroads', won: true },
      { mode: 'classic', mapId: 'switchback', won: true },
      { mode: 'bossRush', mapId: 'gauntlet', won: true },
      { mode: 'duel', mapId: 'duelArena', won: true },
      { mode: 'ctf', mapId: 'flagField', won: true },
    ]
    for (const step of steps) {
      const newly = evaluateEndRunAchievements(
        baseOpts({ mode: step.mode, mapId: step.mapId, won: true, wavesCompleted: 1 }),
      )
      expect(newly).not.toContain('allMapsWon')
    }
    expect(achievementProgress('allMapsWon')).toBe('6/7')

    // Survival wave 20 counts as the Citadel clear, even without a win screen.
    const citadel = evaluateEndRunAchievements(baseOpts({ mode: 'survival', mapId: 'citadel', won: false, highestWave: 20 }))
    expect(citadel).toContain('allMapsWon')
    expect(citadel).toContain('survival20')
    expect(achievementProgress('allMapsWon')).toBe('7/7')
    expect([...loadMapClears()].sort()).toEqual([...ALL_MAP_IDS].sort())
  })

  it('backfills map clears from legacy achievements for players who already won maps', () => {
    localStorage.setItem('game23-achievements-v1', JSON.stringify(['bossSlayer', 'duelWin', 'ctfWin', 'survival20']))
    const clears = loadMapClears()
    expect(clears.has('gauntlet')).toBe(true)
    expect(clears.has('duelArena')).toBe(true)
    expect(clears.has('flagField')).toBe(true)
    expect(clears.has('citadel')).toBe(true)
    expect(achievementProgress('allMapsWon')).toBe('4/7')
    const newly = evaluateEndRunAchievements(baseOpts({ mode: 'survival', mapId: 'citadel', highestWave: 5 }))
    expect(newly).not.toContain('allMapsWon')
  })

  it('shows Map Master progress growing and tolerates corrupt storage', () => {
    localStorage.setItem('game23-map-clears-v1', '{bad json')
    localStorage.setItem('game23-achievements-v1', 'not json')
    expect(achievementProgress('allMapsWon')).toBe('0/7')
    evaluateEndRunAchievements(baseOpts({ mode: 'classic', mapId: 'openYard', won: true, wavesCompleted: 1 }))
    expect(achievementProgress('allMapsWon')).toBe('1/7')
  })
})
