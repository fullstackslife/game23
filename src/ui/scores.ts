import type { ModeId } from '../core/types'

const PREFIX = 'game23-highscore-'

export function getHighScore(mode: ModeId): number {
  try {
    const v = localStorage.getItem(PREFIX + mode)
    return v ? parseInt(v, 10) || 0 : 0
  } catch {
    return 0
  }
}

export function saveHighScore(mode: ModeId, score: number): boolean {
  const prev = getHighScore(mode)
  if (score <= prev) return false
  try {
    localStorage.setItem(PREFIX + mode, String(score))
    return true
  } catch {
    return false
  }
}