import type { DifficultyId, ModeConfig } from '../core/types'

export const DIFFICULTY_ORDER: DifficultyId[] = ['easy', 'normal', 'hard']

export interface DifficultyDef {
  id: DifficultyId
  name: string
  blurb: string
  /** Multiplies mode starting gold */
  goldMul: number
  /** Added to starting lives (can be negative) */
  livesDelta: number
  /** Multiplies enemy HP after wave scaling */
  hpMul: number
  /** Multiplies kill gold */
  goldRewardMul: number
  /** Multiplies enemy move speed */
  speedMul: number
}

export const DIFFICULTIES: Record<DifficultyId, DifficultyDef> = {
  easy: {
    id: 'easy',
    name: 'Easy',
    blurb: 'More gold & lives · softer creeps',
    goldMul: 1.35,
    livesDelta: 8,
    hpMul: 0.78,
    goldRewardMul: 1.15,
    speedMul: 0.92,
  },
  normal: {
    id: 'normal',
    name: 'Normal',
    blurb: 'Standard maze pressure',
    goldMul: 1,
    livesDelta: 0,
    hpMul: 1,
    goldRewardMul: 1,
    speedMul: 1,
  },
  hard: {
    id: 'hard',
    name: 'Hard',
    blurb: 'Lean economy · tougher leaks',
    goldMul: 0.88,
    livesDelta: -4,
    hpMul: 1.28,
    goldRewardMul: 0.95,
    speedMul: 1.08,
  },
}

export function applyDifficultyToStart(
  mode: ModeConfig,
  difficulty: DifficultyId,
): { gold: number; lives: number } {
  const d = DIFFICULTIES[difficulty]
  return {
    gold: Math.floor(mode.startingGold * d.goldMul),
    lives: Math.max(5, mode.startingLives + d.livesDelta),
  }
}
