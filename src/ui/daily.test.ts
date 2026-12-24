import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { MAPS } from '../content/maps'
import { seedFromDateKey } from '../systems/rng'
import {
  DAILY_ROTATION,
  DAILY_STORAGE_KEY,
  dailyDateLabel,
  getDailyBest,
  getDailyChallenge,
  isDateKey,
  sanitizeDailyMeta,
  saveDailyResult,
  utcDateKey,
} from './daily'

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
  const store = new MemoryStorage()
  Object.defineProperty(globalThis, 'localStorage', { value: store, configurable: true })
})

afterEach(() => {
  if (original === undefined) Reflect.deleteProperty(globalThis, 'localStorage')
  else Object.defineProperty(globalThis, 'localStorage', { value: original, configurable: true })
})

describe('Daily Challenge config', () => {
  it('uses the UTC date so every player gets the same daily key', () => {
    expect(utcDateKey(new Date('2026-10-24T00:00:00Z'))).toBe('2026-10-24')
    expect(utcDateKey(new Date('2026-10-24T23:59:59Z'))).toBe('2026-10-24')
    expect(utcDateKey(new Date('2026-10-25T00:00:01Z'))).toBe('2026-10-25')
    expect(isDateKey('2026-10-24')).toBe(true)
    expect(isDateKey('2024-02-29')).toBe(true)
    expect(isDateKey('2026-13')).toBe(false)
    expect(isDateKey('2026-99-99')).toBe(false)
    expect(isDateKey('2026-02-29')).toBe(false)
    expect(isDateKey('2026-04-31')).toBe(false)
    expect(isDateKey('2026-00-10')).toBe(false)
  })

  it('returns the same mode, map and seed for the same date everywhere', () => {
    const a = getDailyChallenge(new Date('2026-10-24T08:00:00Z'))
    const b = getDailyChallenge(new Date('2026-10-24T22:00:00Z'))
    expect(a).toEqual(b)
    expect(a.date).toBe('2026-10-24')
    expect(a.seed).toBe(seedFromDateKey('2026-10-24'))
    expect(a.difficulty).toBe('normal')
    expect(MAPS[a.mapId]).toBeDefined()
    expect(a.meta).toEqual({ date: '2026-10-24', seed: a.seed })
  })

  it('rotates through every map once across seven consecutive days', () => {
    expect(DAILY_ROTATION).toHaveLength(7)
    const maps: string[] = []
    for (let day = 0; day < 7; day++) {
      const at = new Date(Date.UTC(2026, 9, 20 + day, 12))
      maps.push(getDailyChallenge(at).mapId)
    }
    expect(new Set(maps).size).toBe(7)
  })

  it('rejects bad daily metadata and formats short dates', () => {
    expect(sanitizeDailyMeta({ date: '2026-10-24', seed: 42 })).toEqual({ date: '2026-10-24', seed: 42 })
    expect(sanitizeDailyMeta({ date: 'bad', seed: 42 })).toBeNull()
    expect(sanitizeDailyMeta({ date: '2026-10-24', seed: Number.NaN })).toBeNull()
    expect(sanitizeDailyMeta({ date: '2026-99-99', seed: 42 })).toBeNull()
    expect(sanitizeDailyMeta(null)).toBeNull()
    expect(dailyDateLabel('2026-10-24')).toBe('Oct 24')
    expect(dailyDateLabel('2026-99-99')).toBe('2026-99-99')
  })
})

describe('Daily local best', () => {
  it('keeps the best score per day and counts runs', () => {
    const meta = { date: '2026-10-24', seed: 123 }
    expect(getDailyBest(meta.date)).toBeNull()
    const first = saveDailyResult(meta, { score: 500, wave: 3, won: false, mode: 'classic', mapId: 'openYard' })
    expect(first).toEqual({ best: 500, bestWave: 3, isNewBest: true })
    const lower = saveDailyResult(meta, { score: 200, wave: 2, won: false, mode: 'classic', mapId: 'openYard' })
    expect(lower).toEqual({ best: 500, bestWave: 3, isNewBest: false })
    const higher = saveDailyResult(meta, { score: 900, wave: 10, won: true, mode: 'classic', mapId: 'openYard' })
    expect(higher).toEqual({ best: 900, bestWave: 10, isNewBest: true })
    const rec = getDailyBest(meta.date)!
    expect(rec.bestScore).toBe(900)
    expect(rec.bestWave).toBe(10)
    expect(rec.runs).toBe(3)
    expect(rec.won).toBe(true)
  })

  it('keeps separate days and prunes to the newest local history', () => {
    // 30 valid days in September, then 5 in October: 35 records total.
    for (let day = 1; day <= 35; day++) {
      const date = day <= 30 ? `2026-09-${String(day).padStart(2, '0')}` : `2026-10-${String(day - 30).padStart(2, '0')}`
      saveDailyResult({ date, seed: day }, { score: day * 10, wave: day, won: false, mode: 'classic', mapId: 'openYard' })
    }
    const stored = JSON.parse(localStorage.getItem(DAILY_STORAGE_KEY)!) as {
      days: Record<string, { bestScore: number }>
    }
    const dates = Object.keys(stored.days).sort()
    // Only the newest 30 daily dates stay in the local store.
    expect(dates).toHaveLength(30)
    expect(dates[dates.length - 1]).toBe('2026-10-05')
    expect(stored.days['2026-09-01']).toBeUndefined()
    expect(stored.days['2026-09-05']).toBeUndefined()
    expect(stored.days['2026-09-06']).toBeDefined()
    expect(stored.days['2026-10-05']!.bestScore).toBe(350)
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
    expect(getDailyBest('2026-10-24')).toBeNull()
    expect(saveDailyResult({ date: '2026-10-24', seed: 1 }, { score: 10, wave: 1, won: false, mode: 'classic', mapId: 'openYard' }).best).toBe(10)
  })
})
