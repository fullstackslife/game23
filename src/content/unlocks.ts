import type { ModeId, TowerId } from '../core/types'
import { TOWER_ORDER } from './towers'

/** Waves completed (0-based index before clear) required to unlock — Classic cadence. */
const CLASSIC_UNLOCK_AT: Partial<Record<TowerId, number>> = {
  basic: 0,
  slow: 0,
  splash: 0,
  sniper: 1,
  flame: 2,
  poison: 3,
  flak: 3,
  multishot: 4,
  support: 5,
  bomb: 6,
  laser: 7,
}

const SURVIVAL_START: TowerId[] = ['basic', 'slow', 'splash', 'sniper', 'poison', 'flame']
const BOSS_START: TowerId[] = ['basic', 'slow', 'splash', 'sniper', 'support', 'poison', 'flame', 'flak']
const DUEL_START: TowerId[] = [
  'basic',
  'slow',
  'splash',
  'sniper',
  'flame',
  'poison',
  'flak',
  'multishot',
  'support',
  'bomb',
  'laser',
]

export function startingUnlockedTowers(mode: ModeId): TowerId[] {
  if (mode === 'survival') return [...SURVIVAL_START]
  if (mode === 'bossRush') return [...BOSS_START]
  if (mode === 'duel' || mode === 'ctf') return [...DUEL_START]
  return TOWER_ORDER.filter((id) => (CLASSIC_UNLOCK_AT[id] ?? 99) === 0)
}

/** Towers newly unlocked when a wave is cleared (wavesCompleted is post-clear count). */
export function towersUnlockedAtWave(mode: ModeId, wavesCompleted: number): TowerId[] {
  if (mode !== 'classic') return []
  return TOWER_ORDER.filter((id) => CLASSIC_UNLOCK_AT[id] === wavesCompleted)
}

export function isTowerUnlocked(unlocked: TowerId[], id: TowerId): boolean {
  return unlocked.includes(id)
}

/** Human-readable unlock timing for a tower in the current mode. */
export function towerUnlockRequirement(mode: ModeId, id: TowerId): string {
  if (startingUnlockedTowers(mode).includes(id)) return 'Available now'
  if (mode !== 'classic') return 'Not available in this mode'
  const waves = CLASSIC_UNLOCK_AT[id]
  if (waves == null) return 'Not available in this mode'
  if (waves <= 0) return 'Available now'
  return `Unlocks after wave ${waves}`
}
