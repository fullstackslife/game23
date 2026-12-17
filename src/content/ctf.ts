import type { EnemyId } from '../core/types'
import type { TroopDef } from './troops'
import { ENEMIES } from './enemies'

/** Captures needed to win a CTF bout (first to 3 — a best-of-5 race). */
export const CTF_CAPTURES_TO_WIN = 3
/** World radius to pick up / return a flag. */
export const CTF_PICKUP_RADIUS = 28
/** Seconds before a dropped flag returns home. */
export const CTF_DROP_RETURN_SECONDS = 9
/** Dispatched troops are bulkier so flag runs and escorts matter. */
export const CTF_TROOP_HP_MUL = 1.9
export const CTF_TROOP_SPEED_MUL = 1.06
/** Score awarded per successful capture return. */
export const CTF_CAPTURE_SCORE = 500

/**
 * Stronger CTF roster — durable escorts, a fast courier, and a siege breaker
 * so the flag objective stays contested instead of glass-cannon races.
 */
export const CTF_TROOPS: TroopDef[] = [
  { id: 'runner', name: 'Courier', cost: 65, blurb: 'Flag speed', lane: 'ground' },
  { id: 'grunt', name: 'Raider', cost: 58, blurb: 'Sturdy rush', lane: 'ground' },
  { id: 'flyer', name: 'Skyjack', cost: 90, blurb: 'Air grab', lane: 'flying' },
  { id: 'armored', name: 'Shield', cost: 120, blurb: 'Flag escort', lane: 'ground' },
  { id: 'healer', name: 'Medic', cost: 135, blurb: 'Escort heal', lane: 'ground' },
  { id: 'regenerator', name: 'Regen', cost: 155, blurb: 'Self-heal tank', lane: 'ground' },
  { id: 'tank', name: 'Juggernaut', cost: 175, blurb: 'Heavy carrier', lane: 'ground' },
  { id: 'breacher', name: 'Breaker', cost: 190, blurb: 'Smash walls', lane: 'ground' },
]

export const CTF_TROOP_ORDER: EnemyId[] = CTF_TROOPS.map((t) => t.id)

export const CTF_TROOP_BY_ID: Record<string, TroopDef> = Object.fromEntries(
  CTF_TROOPS.map((t) => [t.id, t]),
)

export function ctfTroopCost(id: EnemyId): number {
  return CTF_TROOP_BY_ID[id]?.cost ?? Math.max(50, ENEMIES[id].gold * 4)
}
