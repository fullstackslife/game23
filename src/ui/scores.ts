import type { DifficultyId, ModeId } from '../core/types'

const PREFIX = 'game23-highscore-'

/** Pre-difficulty scores were keyed by mode only; they fold into Normal (the default difficulty). */
const LEGACY_DIFFICULTY: DifficultyId = 'normal'

function scoreKey(mode: ModeId, difficulty: DifficultyId): string {
  return `${PREFIX}${mode}-${difficulty}`
}

function readInt(key: string): number | null {
  const v = localStorage.getItem(key)
  if (v == null) return null
  const n = parseInt(v, 10)
  return Number.isFinite(n) ? n : 0
}

/** Moves a mode-only legacy score into the Normal slot once, keeping the higher value. */
function migrateLegacy(mode: ModeId): void {
  const legacyKey = PREFIX + mode
  const legacy = readInt(legacyKey)
  if (legacy == null) return
  const target = scoreKey(mode, LEGACY_DIFFICULTY)
  const current = readInt(target) ?? 0
  if (legacy > current) localStorage.setItem(target, String(legacy))
  localStorage.removeItem(legacyKey)
}

export function getHighScore(mode: ModeId, difficulty: DifficultyId = 'normal'): number {
  try {
    migrateLegacy(mode)
    return readInt(scoreKey(mode, difficulty)) ?? 0
  } catch {
    return 0
  }
}

export function saveHighScore(mode: ModeId, difficulty: DifficultyId, score: number): boolean {
  const prev = getHighScore(mode, difficulty)
  if (score <= prev) return false
  try {
    localStorage.setItem(scoreKey(mode, difficulty), String(score))
    return true
  } catch {
    return false
  }
}
