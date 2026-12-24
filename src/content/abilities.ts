import type { AbilityId } from '../core/types'

export interface AbilityDef {
  id: AbilityId
  name: string
  short: string
  key: string
  cooldown: number
  blurb: string
  color: string
}

/** Rally: brief fire-rate boost for the player's towers. */
export const RALLY_DURATION = 6
export const RALLY_FIRE_RATE_MUL = 1.4
/** Frost Field: snap slow on hostile troops inside an area around the densest cluster. */
export const FROST_DURATION = 4
export const FROST_SLOW_FACTOR = 0.5
export const FROST_RADIUS = 160
/** Artillery Strike: explosive cluster hit around the best target. */
export const STRIKE_DAMAGE = 78
export const STRIKE_RADIUS = 86

export const ABILITIES: readonly AbilityDef[] = [
  {
    id: 'rally',
    name: 'Rally',
    short: 'Rally',
    key: 'Q',
    cooldown: 26,
    blurb: `+${Math.round((RALLY_FIRE_RATE_MUL - 1) * 100)}% fire rate · ${RALLY_DURATION}s`,
    color: '#f1c40f',
  },
  {
    id: 'frost',
    name: 'Frost Field',
    short: 'Frost',
    key: 'W',
    cooldown: 30,
    blurb: `Slow area ${FROST_RADIUS}px · ${FROST_DURATION}s`,
    color: '#5dade2',
  },
  {
    id: 'strike',
    name: 'Artillery',
    short: 'Strike',
    key: 'E',
    cooldown: 24,
    blurb: `${STRIKE_DAMAGE} blast damage`,
    color: '#e67e22',
  },
]

export const ABILITY_BY_ID: Record<AbilityId, AbilityDef> = Object.fromEntries(
  ABILITIES.map((a) => [a.id, a]),
) as Record<AbilityId, AbilityDef>

export const ABILITY_ORDER: AbilityId[] = ABILITIES.map((a) => a.id)

export function emptyAbilityCooldowns(): Record<AbilityId, number> {
  return { rally: 0, frost: 0, strike: 0 }
}
