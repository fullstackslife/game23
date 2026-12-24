import type { DailyRunMeta, DifficultyId, ModeId } from '../core/types'
import { seedFromDateKey } from '../systems/rng'

export const DAILY_STORAGE_KEY = 'game23-daily-v1'
export const DAILY_STORE_VERSION = 1
export const DAILY_HISTORY_LIMIT = 30

const DAY_MS = 86_400_000
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

/** Seven-day rotation visits every map once, in the same order for every player. */
export const DAILY_ROTATION: readonly { mode: ModeId; mapId: string; difficulty: DifficultyId }[] = [
  { mode: 'classic', mapId: 'openYard', difficulty: 'normal' },
  { mode: 'classic', mapId: 'crossroads', difficulty: 'normal' },
  { mode: 'classic', mapId: 'switchback', difficulty: 'normal' },
  { mode: 'survival', mapId: 'citadel', difficulty: 'normal' },
  { mode: 'bossRush', mapId: 'gauntlet', difficulty: 'normal' },
  { mode: 'duel', mapId: 'duelArena', difficulty: 'normal' },
  { mode: 'ctf', mapId: 'flagField', difficulty: 'normal' },
]

export interface DailyChallenge {
  date: string
  seed: number
  dayIndex: number
  mode: ModeId
  mapId: string
  difficulty: DifficultyId
  meta: DailyRunMeta
}

export interface DailyDayRecord {
  bestScore: number
  bestWave: number
  runs: number
  won: boolean
  mode?: ModeId
  mapId?: string
}

export interface DailyStore {
  version: number
  days: Record<string, DailyDayRecord>
}

/** UTC date key. UTC keeps the daily seed the same for every player, everywhere. */
export function utcDateKey(at: Date = new Date()): string {
  const y = at.getUTCFullYear()
  const m = String(at.getUTCMonth() + 1).padStart(2, '0')
  const d = String(at.getUTCDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

export function isDateKey(value: unknown): value is string {
  if (typeof value !== 'string') return false
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value)
  if (!match) return false
  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  if (year < 100 || month < 1 || month > 12 || day < 1 || day > 31) return false
  const date = new Date(Date.UTC(year, month - 1, day))
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
}

export function getDailyChallenge(at: Date = new Date()): DailyChallenge {
  const date = utcDateKey(at)
  const [y, m, d] = date.split('-').map(Number) as [number, number, number]
  const dayIndex = Math.floor(Date.UTC(y, m - 1, d) / DAY_MS)
  const pick = DAILY_ROTATION[((dayIndex % DAILY_ROTATION.length) + DAILY_ROTATION.length) % DAILY_ROTATION.length]!
  const seed = seedFromDateKey(date)
  return {
    date,
    seed,
    dayIndex,
    mode: pick.mode,
    mapId: pick.mapId,
    difficulty: pick.difficulty,
    meta: { date, seed },
  }
}

/** Short human date such as "Oct 24" without timezone conversion. */
export function dailyDateLabel(date: string): string {
  if (!isDateKey(date)) return date
  const [, m, d] = date.split('-').map(Number) as [number, number, number]
  return `${MONTHS[m - 1] ?? ''} ${d}`.trim()
}

/** A valid daily meta needs a date key and a finite integer seed. */
export function sanitizeDailyMeta(value: unknown): DailyRunMeta | null {
  if (!value || typeof value !== 'object') return null
  const raw = value as { date?: unknown; seed?: unknown }
  if (!isDateKey(raw.date)) return null
  if (typeof raw.seed !== 'number' || !Number.isFinite(raw.seed)) return null
  return { date: raw.date, seed: raw.seed >>> 0 }
}

function sanitizeRecord(value: unknown): DailyDayRecord | null {
  if (!value || typeof value !== 'object') return null
  const raw = value as Record<string, unknown>
  const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.floor(v)) : 0)
  return {
    bestScore: num(raw.bestScore),
    bestWave: num(raw.bestWave),
    runs: Math.max(1, num(raw.runs)),
    won: raw.won === true,
    mode: typeof raw.mode === 'string' ? (raw.mode as ModeId) : undefined,
    mapId: typeof raw.mapId === 'string' ? raw.mapId : undefined,
  }
}

function readStore(): DailyStore {
  try {
    const raw = localStorage.getItem(DAILY_STORAGE_KEY)
    if (!raw) return { version: DAILY_STORE_VERSION, days: {} }
    const parsed = JSON.parse(raw) as Partial<DailyStore>
    if (!parsed || parsed.version !== DAILY_STORE_VERSION || !parsed.days || typeof parsed.days !== 'object') {
      return { version: DAILY_STORE_VERSION, days: {} }
    }
    const days: Record<string, DailyDayRecord> = {}
    for (const [date, rec] of Object.entries(parsed.days)) {
      if (!isDateKey(date)) continue
      const clean = sanitizeRecord(rec)
      if (clean) days[date] = clean
    }
    return { version: DAILY_STORE_VERSION, days }
  } catch {
    return { version: DAILY_STORE_VERSION, days: {} }
  }
}

function writeStore(store: DailyStore): void {
  // Keep a compact local board: newest 30 daily dates.
  const dates = Object.keys(store.days).sort().reverse().slice(0, DAILY_HISTORY_LIMIT)
  const days: Record<string, DailyDayRecord> = {}
  for (const date of dates) days[date] = store.days[date]!
  try {
    localStorage.setItem(DAILY_STORAGE_KEY, JSON.stringify({ version: DAILY_STORE_VERSION, days }))
  } catch {
    /* storage full or blocked — the run still works, only persistence is lost */
  }
}

export function getDailyBest(date: string): DailyDayRecord | null {
  if (!isDateKey(date)) return null
  return readStore().days[date] ?? null
}

/** Save a finished Daily Challenge run. Keeps the best score per UTC date. */
export function saveDailyResult(
  meta: DailyRunMeta,
  result: { score: number; wave: number; won: boolean; mode: ModeId; mapId: string },
): { best: number; bestWave: number; isNewBest: boolean } {
  const store = readStore()
  const prev = store.days[meta.date]
  const score = Math.max(0, Math.floor(Number.isFinite(result.score) ? result.score : 0))
  const wave = Math.max(0, Math.floor(Number.isFinite(result.wave) ? result.wave : 0))
  const previousBest = prev?.bestScore ?? -1
  const isNewBest = score > previousBest
  const rec: DailyDayRecord = {
    bestScore: Math.max(prev?.bestScore ?? 0, score),
    bestWave: Math.max(prev?.bestWave ?? 0, wave),
    runs: (prev?.runs ?? 0) + 1,
    won: (prev?.won ?? false) || result.won,
    mode: result.mode,
    mapId: result.mapId,
  }
  store.days[meta.date] = rec
  writeStore(store)
  return { best: rec.bestScore, bestWave: rec.bestWave, isNewBest }
}

