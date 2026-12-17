import { ENEMIES } from '../content/enemies'
import { TOWER_ORDER, TOWERS } from '../content/towers'
import type { DamageResistances, DamageType, EnemyId, TowerId, TowerTargeting } from '../core/types'

/** Apply enemy resistance / vulnerability for a damage channel. */
export function damageMultiplier(enemyType: EnemyId, damageType: DamageType): number {
  const table = ENEMIES[enemyType].traits?.resistances
  if (!table) return 1
  const mul = table[damageType]
  return mul == null ? 1 : Math.max(0, mul)
}

export function resolveDamage(
  raw: number,
  enemyType: EnemyId,
  damageType: DamageType,
): number {
  return raw * damageMultiplier(enemyType, damageType)
}

export function canTargetEnemy(
  targeting: TowerTargeting | undefined,
  flying: boolean,
): boolean {
  const mode = targeting ?? 'any'
  if (mode === 'any') return true
  if (mode === 'air') return flying
  return !flying
}

export function resistanceHint(resistances: DamageResistances | undefined): string {
  if (!resistances) return ''
  const parts: string[] = []
  for (const [k, v] of Object.entries(resistances) as [DamageType, number][]) {
    if (v == null || v === 1) continue
    if (v < 0.75) parts.push(`resists ${k}`)
    else if (v > 1.25) parts.push(`weak to ${k}`)
  }
  return parts.slice(0, 2).join(', ')
}

export type MatchupHintKind = 'use' | 'air' | 'resist'

export interface MatchupHint {
  kind: MatchupHintKind
  text: string
  short: string
}

const DAMAGE_NOUN: Record<DamageType, string> = {
  bullet: 'bullets',
  explosive: 'blasts',
  fire: 'fire',
  frost: 'frost',
  energy: 'energy',
  toxin: 'toxin',
  flak: 'flak',
}

/** Recommended tower must beat a neutral matchup by this much (HP-weighted). */
const USE_THRESHOLD = 1.15
const RESIST_THRESHOLD = 0.75
const AIR_SHARE_MIN = 0.15

/**
 * Compact teaching hints for an upcoming wave: best unlocked counter, air warning,
 * and the damage channel the wave shrugs off. Weighted by count × base HP so a
 * single boss or wagon pulls more than a pile of swarmlings.
 */
export function waveMatchupHints(
  spawns: { enemy: EnemyId; count: number }[],
  unlocked: TowerId[],
  max = 3,
): MatchupHint[] {
  const groups = spawns
    .filter((s) => s.count > 0 && ENEMIES[s.enemy])
    .map((s) => {
      const def = ENEMIES[s.enemy]
      return { id: s.enemy, count: s.count, w: s.count * def.hp, flying: !!def.traits?.flying }
    })
  const total = groups.reduce((a, g) => a + g.w, 0)
  if (total <= 0) return []

  const attackers = TOWER_ORDER.filter(
    (id) => unlocked.includes(id) && TOWERS[id].kind !== 'support',
  )

  const effectiveness = (id: TowerId): number => {
    const def = TOWERS[id]
    let sum = 0
    for (const g of groups) {
      if (!canTargetEnemy(def.targeting, g.flying)) continue
      sum += g.w * damageMultiplier(g.id, def.damageType)
    }
    return sum / total
  }

  const hints: MatchupHint[] = []
  const ranked = attackers
    .map((id) => ({ id, eff: effectiveness(id) }))
    .sort((a, b) => b.eff - a.eff)
  const best = ranked[0]
  if (best && best.eff >= USE_THRESHOLD) {
    const def = TOWERS[best.id]
    hints.push({
      kind: 'use',
      text: `Weak to ${DAMAGE_NOUN[def.damageType]} → ${def.name}`,
      short: `Try ${def.name}`,
    })
  }

  const flyCount = groups.filter((g) => g.flying).reduce((a, g) => a + g.count, 0)
  const flyShare = groups.filter((g) => g.flying).reduce((a, g) => a + g.w, 0) / total
  if (flyCount > 0 && flyShare >= AIR_SHARE_MIN) {
    const flakOk = unlocked.includes('flak')
    const flakAlreadyNamed = best?.id === 'flak' && hints.length > 0
    const suffix = flakOk && !flakAlreadyNamed ? ' → Flak' : ''
    hints.push({ kind: 'air', text: `Air ×${flyCount}${suffix}`, short: `Air${suffix}` })
  }

  // Resist chip only for channels the player can actually field right now.
  const fielded = new Set(attackers.map((id) => TOWERS[id].damageType))
  let worst: { type: DamageType; mul: number } | null = null
  for (const type of fielded) {
    let sum = 0
    let hit = 0
    for (const g of groups) {
      const canHit = attackers.some(
        (id) => TOWERS[id].damageType === type && canTargetEnemy(TOWERS[id].targeting, g.flying),
      )
      if (!canHit) continue
      sum += g.w * damageMultiplier(g.id, type)
      hit += g.w
    }
    if (hit < total * 0.5) continue
    const mul = sum / hit
    if (!worst || mul < worst.mul) worst = { type, mul }
  }
  if (worst && worst.mul <= RESIST_THRESHOLD) {
    const noun = DAMAGE_NOUN[worst.type]
    hints.push({ kind: 'resist', text: `Resists ${noun}`, short: `Resists ${noun}` })
  }

  return hints.slice(0, max)
}
