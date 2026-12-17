import type { EnemyId, ModeId } from '../core/types'
import { CTF_TROOP_BY_ID, CTF_TROOP_ORDER, CTF_TROOPS, ctfTroopCost } from './ctf'
import { ENEMIES } from './enemies'

export interface TroopDef {
  id: EnemyId
  name: string
  cost: number
  blurb: string
  /** Ground vs flying — flying still mazes for now, but listed for UI. */
  lane: 'ground' | 'flying'
}

/** Dispatchable army for Duel (subset of enemy roster). */
export const TROOPS: TroopDef[] = [
  { id: 'swarm', name: 'Swarm', cost: 28, blurb: 'Cheap rush', lane: 'ground' },
  { id: 'grunt', name: 'Grunt', cost: 42, blurb: 'Balanced', lane: 'ground' },
  { id: 'fast', name: 'Fast', cost: 55, blurb: 'Speedy', lane: 'ground' },
  { id: 'flyer', name: 'Flyer', cost: 68, blurb: 'Air scout', lane: 'flying' },
  { id: 'runner', name: 'Runner', cost: 60, blurb: 'Short-path sprint', lane: 'ground' },
  { id: 'armored', name: 'Armored', cost: 95, blurb: 'Absorbs hits', lane: 'ground' },
  { id: 'breacher', name: 'Breacher', cost: 145, blurb: 'Siege demolisher', lane: 'ground' },
  { id: 'tank', name: 'Tank', cost: 130, blurb: 'Heavy push', lane: 'ground' },
  { id: 'healer', name: 'Healer', cost: 110, blurb: 'Mends allies', lane: 'ground' },
]

export const TROOP_ORDER: EnemyId[] = TROOPS.map((t) => t.id)

export const TROOP_BY_ID: Record<string, TroopDef> = Object.fromEntries(
  TROOPS.map((t) => [t.id, t]),
)

export function troopsForMode(mode: ModeId): TroopDef[] {
  return mode === 'ctf' ? CTF_TROOPS : TROOPS
}

export function troopOrderForMode(mode: ModeId): EnemyId[] {
  return mode === 'ctf' ? CTF_TROOP_ORDER : TROOP_ORDER
}

export function troopCost(id: EnemyId, mode: ModeId = 'duel'): number {
  if (mode === 'ctf') return ctfTroopCost(id)
  return TROOP_BY_ID[id]?.cost ?? Math.max(40, ENEMIES[id].gold * 3)
}

export function troopLane(id: EnemyId, mode: ModeId = 'duel'): 'ground' | 'flying' {
  const table = mode === 'ctf' ? CTF_TROOP_BY_ID : TROOP_BY_ID
  return table[id]?.lane ?? (ENEMIES[id].traits?.flying ? 'flying' : 'ground')
}
