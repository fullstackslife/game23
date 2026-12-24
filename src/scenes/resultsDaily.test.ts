import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { getDailyBest } from '../ui/daily'
import { getHighScore } from '../ui/scores'
import { ResultsScene } from './ResultsScene'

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

describe('ResultsScene daily isolation', () => {
  it('saves Daily bests locally without touching normal mode high scores', () => {
    const scene = new ResultsScene()
    const daily = { date: '2026-10-24', seed: 3062641912 }
    scene.enter({ mode: 'classic', difficulty: 'normal', mapId: 'openYard', result: 'lost', score: 900, wave: 6, daily })
    expect(getDailyBest(daily.date)).toMatchObject({ bestScore: 900, bestWave: 6, runs: 1, won: false })
    // No normal high score was written for the Daily run.
    expect(localStorage.getItem('game23-highscore-classic-normal')).toBeNull()
    expect(getHighScore('classic', 'normal')).toBe(0)

    // A normal run updates only the normal high score.
    scene.enter({ mode: 'classic', difficulty: 'normal', mapId: 'openYard', result: 'won', score: 450, wave: 10 })
    expect(getHighScore('classic', 'normal')).toBe(450)
    expect(getDailyBest(daily.date)!.bestScore).toBe(900)

    // A lower Daily result keeps the old daily best and its run count grows.
    scene.enter({ mode: 'classic', difficulty: 'normal', mapId: 'openYard', result: 'lost', score: 300, wave: 3, daily })
    expect(getDailyBest(daily.date)).toMatchObject({ bestScore: 900, bestWave: 6, runs: 2 })
    expect(getHighScore('classic', 'normal')).toBe(450)

    // A higher Daily result replaces the Daily best, still leaving normal scores alone.
    scene.enter({ mode: 'classic', difficulty: 'normal', mapId: 'openYard', result: 'won', score: 1200, wave: 10, daily })
    expect(getDailyBest(daily.date)).toMatchObject({ bestScore: 1200, bestWave: 10, runs: 3, won: true })
    expect(getHighScore('classic', 'normal')).toBe(450)
  })

  it('keeps separate daily records for different UTC dates', () => {
    const scene = new ResultsScene()
    scene.enter({ mode: 'classic', difficulty: 'normal', mapId: 'openYard', result: 'won', score: 500, wave: 10, daily: { date: '2026-10-24', seed: 1 } })
    scene.enter({ mode: 'survival', difficulty: 'normal', mapId: 'citadel', result: 'lost', score: 800, wave: 12, daily: { date: '2026-10-25', seed: 2 } })
    expect(getDailyBest('2026-10-24')!.bestScore).toBe(500)
    expect(getDailyBest('2026-10-25')!.bestScore).toBe(800)
    expect(getHighScore('classic', 'normal')).toBe(0)
    expect(getHighScore('survival', 'normal')).toBe(0)
  })
})
