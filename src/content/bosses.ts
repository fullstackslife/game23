import type { DifficultyId, EnemyId } from '../core/types'

/**
 * Per-difficulty tuning for boss phase abilities.
 * Phase II (≤66% HP): Brood Call — spawns adds around the boss.
 * Phase III (≤33% HP): Bulwark — brief damage shield, then periodic Mend pulses
 * that heal the boss (capped) and nearby allies.
 */
export interface BossTuning {
  /** Adds spawned on Phase II. */
  addType: EnemyId
  addCount: number
  /** Damage taken multiplier while the Phase III shield is up. */
  shieldMul: number
  shieldDuration: number
  /** Fraction of boss max HP restored per Mend pulse. */
  mendFrac: number
  /** Mend never lifts the boss above this fraction of max HP. */
  mendCapFrac: number
  mendInterval: number
  mendPulses: number
  /** Allies within this radius get healed by Mend. */
  mendRadius: number
  /** Fraction of ally max HP restored per Mend pulse. */
  mendAllyFrac: number
}

export const BOSS_TUNING: Record<DifficultyId, BossTuning> = {
  easy: {
    addType: 'swarm',
    addCount: 2,
    shieldMul: 0.6,
    shieldDuration: 2.2,
    mendFrac: 0.03,
    mendCapFrac: 0.4,
    mendInterval: 6,
    mendPulses: 2,
    mendRadius: 100,
    mendAllyFrac: 0.12,
  },
  normal: {
    addType: 'swarm',
    addCount: 3,
    shieldMul: 0.45,
    shieldDuration: 2.8,
    mendFrac: 0.04,
    mendCapFrac: 0.42,
    mendInterval: 5.5,
    mendPulses: 3,
    mendRadius: 110,
    mendAllyFrac: 0.15,
  },
  hard: {
    addType: 'grunt',
    addCount: 3,
    shieldMul: 0.35,
    shieldDuration: 3.2,
    mendFrac: 0.05,
    mendCapFrac: 0.45,
    mendInterval: 5,
    mendPulses: 3,
    mendRadius: 120,
    mendAllyFrac: 0.18,
  },
}
