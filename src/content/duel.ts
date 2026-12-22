import type { DifficultyId, ModeId } from '../core/types'

/** Shared duel economy / pace knobs. */
export const DUEL_INCOME_INTERVAL = 8.2
export const DUEL_INCOME_BASE = 36
export const DUEL_PLAYER_DISPATCH_CD = 0.4
export const DUEL_AI_THINK_INTERVAL = 1.35
export const DUEL_PREP_SECONDS = 5.5
/**
 * Melee siege reach as a multiple of tile size.
 * Adjacent cell centers are 1.0 tiles apart (TILE=42), so this must be ≥ 1.
 */
export const DUEL_SIEGE_RANGE_TILES = 1.12
/**
 * Tower-vs-tower damage scale.
 * Mid-lane structures must trade meaningfully so dense walls can be cracked open.
 */
export const DUEL_TOWER_VS_TOWER_MUL = 1.18
/** Gold returned to the killer's side when a tower falls. */
export const DUEL_TOWER_KILL_BOUNTY_MUL = 0.32
/** Siege linger slow (separate from frost `slowFactor` / `slowUntil`). */
export const DUEL_SIEGE_SPEED_MUL = 0.42
/**
 * Troop kill gold multiplier in Duel — defending must not print endless wall money.
 */
export const DUEL_TROOP_KILL_GOLD_MUL = 0.52
/** Soft cap on combo gold/score mul in Duel (display must match payout). */
export const DUEL_COMBO_MUL_CAP = 1.35
/** Path progress at which a troop becomes an urgent anti-leak target over structures. */
export const DUEL_URGENT_TROOP_FRAC = 0.38
/** Seconds between synthetic “wave” steps for troop HP scaling. */
export const DUEL_TROOP_SCALE_INTERVAL = 26

/** Combo multiplier used for payouts and HUD — capped in Duel. */
export function effectiveComboMul(comboMul: number, mode: ModeId): number {
  if (mode === 'duel' || mode === 'ctf') return Math.min(DUEL_COMBO_MUL_CAP, comboMul)
  return comboMul
}

export function duelIncomeAmount(difficulty: DifficultyId, elapsed: number): number {
  const ramp = Math.floor(elapsed / 35) * 5
  const base = DUEL_INCOME_BASE + ramp
  if (difficulty === 'easy') return Math.floor(base * 1.1)
  if (difficulty === 'hard') return Math.floor(base * 0.9)
  return base
}

export function duelAiAggressiveness(difficulty: DifficultyId): number {
  if (difficulty === 'easy') return 0.72
  if (difficulty === 'hard') return 1.18
  return 1
}

/**
 * Versus AI behavior knobs per difficulty.
 * - `spam`: legacy cheap walls; profiles now use choke placement at every difficulty.
 * - `choke`: scores cells next to the live route by coverage + detour length.
 */
export interface DuelAiProfile {
  build: 'spam' | 'choke'
  /** Duel: bank gold and launch grouped siege pushes instead of trickling units. */
  siegePacks: boolean
  /** Cycle a mixed composition (vs. random cheap spam). */
  mixedTroops: boolean
  /** Hard: favor long-range towers that can trade with the player's mid-lane wall. */
  siegeTowers: boolean
  /** CTF: opening seconds spent walling before the first flag rush. */
  ctfWarmupSeconds: number
  /** CTF: keep a tower cluster around the AI flag stand. */
  ctfGuardStand: boolean
  /** CTF: drop slow/DPS towers ahead of a player carrier's route home. */
  ctfInterceptTowers: boolean
  /** CTF: send grouped flag squads (shield + medic + courier) and escorts. */
  ctfSquads: boolean
  /** Spend gold upgrading towers that already cover the lane. */
  upgrades: boolean
  /** Number of route-adjacent cells sampled per choke placement. */
  chokeSamples: number
}

export const DUEL_AI_PROFILES: Record<DifficultyId, DuelAiProfile> = {
  easy: {
    build: 'choke',
    siegePacks: false,
    mixedTroops: false,
    siegeTowers: false,
    upgrades: false,
    ctfWarmupSeconds: 8,
    ctfGuardStand: false,
    ctfInterceptTowers: false,
    ctfSquads: false,
    chokeSamples: 10,
  },
  normal: {
    build: 'choke',
    siegePacks: false,
    mixedTroops: true,
    siegeTowers: false,
    upgrades: true,
    ctfWarmupSeconds: 9,
    ctfGuardStand: true,
    ctfInterceptTowers: true,
    ctfSquads: false,
    chokeSamples: 16,
  },
  hard: {
    build: 'choke',
    siegePacks: true,
    mixedTroops: true,
    siegeTowers: true,
    upgrades: true,
    ctfWarmupSeconds: 7,
    ctfGuardStand: true,
    ctfInterceptTowers: true,
    ctfSquads: true,
    chokeSamples: 22,
  },
}

/** Seconds between units of a queued AI pack (keeps the group tight but not stacked). */
export const DUEL_AI_PACK_SPACING = 0.38

/** Effective wave index for duel troop HP (keeps pace with growing tower density). */
export function duelTroopWave(elapsed: number): number {
  return Math.max(1, 1 + Math.floor(elapsed / DUEL_TROOP_SCALE_INTERVAL))
}
