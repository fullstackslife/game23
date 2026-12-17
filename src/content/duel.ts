import type { DifficultyId } from '../core/types'

/** Shared duel economy / pace knobs. */
export const DUEL_INCOME_INTERVAL = 7.5
export const DUEL_INCOME_BASE = 45
export const DUEL_PLAYER_DISPATCH_CD = 0.4
export const DUEL_AI_THINK_INTERVAL = 1.35
export const DUEL_PREP_SECONDS = 5.5

export function duelIncomeAmount(difficulty: DifficultyId, elapsed: number): number {
  const ramp = Math.floor(elapsed / 30) * 6
  const base = DUEL_INCOME_BASE + ramp
  if (difficulty === 'easy') return Math.floor(base * 1.12)
  if (difficulty === 'hard') return Math.floor(base * 0.92)
  return base
}

export function duelAiAggressiveness(difficulty: DifficultyId): number {
  if (difficulty === 'easy') return 0.72
  if (difficulty === 'hard') return 1.18
  return 1
}
