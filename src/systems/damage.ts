import { ENEMIES } from '../content/enemies'
import type { DamageResistances, DamageType, EnemyId, TowerTargeting } from '../core/types'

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
