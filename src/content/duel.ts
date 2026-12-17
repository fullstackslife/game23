import type { DifficultyId } from '../core/types'

/** Shared duel economy / pace knobs. */
export const DUEL_INCOME_INTERVAL = 7.5
export const DUEL_INCOME_BASE = 45
export const DUEL_PLAYER_DISPATCH_CD = 0.4
export const DUEL_AI_THINK_INTERVAL = 1.35
export const DUEL_PREP_SECONDS = 5.5
/**
 * Melee siege reach as a multiple of tile size.
 * Adjacent cell centers are 1.0 tiles apart (TILE=42), so this must be ≥ 1.
 */
export const DUEL_SIEGE_RANGE_TILES = 1.12
/** Tower-vs-tower damage scale (troops remain the primary demolition tool). */
export const DUEL_TOWER_VS_TOWER_MUL = 0.72
/** Gold returned to the killer's side when a tower falls. */
export const DUEL_TOWER_KILL_BOUNTY_MUL = 0.28
/** Siege linger slow (separate from frost `slowFactor` / `slowUntil`). */
export const DUEL_SIEGE_SPEED_MUL = 0.42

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
