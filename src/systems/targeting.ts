import { ENEMIES } from '../content/enemies'
import { TOWERS } from '../content/towers'
import type {
  EnemyInstance,
  GameState,
  MapDef,
  TargetPriority,
  TowerInstance,
} from '../core/types'
import { canTargetEnemy } from './damage'
import { isVersus } from './duel'
import { enemyGlobalProgress, enemyThreatProgress } from './pathfind'

export const TARGET_PRIORITIES: readonly TargetPriority[] = [
  'first',
  'last',
  'strongest',
  'closest',
  'air',
]

export const TARGET_PRIORITY_LABELS: Record<TargetPriority, string> = {
  first: 'First',
  last: 'Last',
  strongest: 'Strongest',
  closest: 'Closest',
  air: 'Air-first',
}

export function nextTargetPriority(priority: TargetPriority): TargetPriority {
  const i = TARGET_PRIORITIES.indexOf(priority)
  return TARGET_PRIORITIES[(i + 1) % TARGET_PRIORITIES.length]!
}

/** Cycle a selected tower's priority. Support towers and AI towers are fixed. */
export function cycleTowerPriority(state: GameState, towerId: number): TargetPriority | null {
  const tower = state.towers.find((t) => t.id === towerId)
  if (!tower) return null
  if (TOWERS[tower.type].kind === 'support') return null
  if (isVersus(state) && tower.owner !== 'player') return null
  tower.priority = nextTargetPriority(tower.priority)
  return tower.priority
}

function goalProgress(state: GameState, map: MapDef, e: EnemyInstance): number {
  return isVersus(state) ? enemyThreatProgress(e) : enemyGlobalProgress(state, map, e)
}

/**
 * Enemy candidates in range, ordered by the tower's chosen priority.
 * `first` = closest to the goal it is marching toward; `last` = furthest back;
 * `strongest` = most current HP; `closest` = nearest to the tower;
 * `air` = flying targets first, then progress.
 */
export function sortEnemiesByPriority(
  state: GameState,
  map: MapDef,
  enemies: EnemyInstance[],
  tower: TowerInstance,
  range?: number,
): EnemyInstance[] {
  const def = TOWERS[tower.type]
  const r2 = range != null ? range * range : null
  const candidates = enemies.filter((e) => {
    // Dead units use hp <= 0 (including the -1 sentinel).
    if (e.hp <= 0) return false
    if (!canTargetEnemy(def.targeting, !!ENEMIES[e.type].traits?.flying)) return false
    if (r2 != null) {
      const dx = e.x - tower.x
      const dy = e.y - tower.y
      if (dx * dx + dy * dy > r2) return false
    }
    return true
  })
  const progress = new Map<number, number>()
  const dist = new Map<number, number>()
  for (const e of candidates) {
    progress.set(e.id, goalProgress(state, map, e))
    dist.set(e.id, Math.hypot(e.x - tower.x, e.y - tower.y))
  }
  const byProgress = (a: EnemyInstance, b: EnemyInstance) =>
    progress.get(b.id)! - progress.get(a.id)!
  const byDist = (a: EnemyInstance, b: EnemyInstance) => dist.get(a.id)! - dist.get(b.id)!
  const air = (e: EnemyInstance) => (ENEMIES[e.type].traits?.flying ? 1 : 0)
  const priority = tower.priority ?? 'first'
  candidates.sort((a, b) => {
    let cmp = 0
    if (priority === 'last') {
      cmp = -byProgress(a, b)
    } else if (priority === 'strongest') {
      cmp = b.hp - a.hp || byProgress(a, b)
    } else if (priority === 'closest') {
      cmp = byDist(a, b) || byProgress(a, b)
    } else if (priority === 'air') {
      cmp = air(b) - air(a) || byProgress(a, b)
    } else {
      cmp = byProgress(a, b)
    }
    return cmp || a.id - b.id
  })
  return candidates
}

/**
 * Order hostile towers for the tower's priority:
 * first/last follow distance toward the owner's target base, strongest = HP,
 * closest = distance; air-first falls back to first.
 */
export function sortTowerTargetsByPriority(
  tower: TowerInstance,
  targets: TowerInstance[],
): TowerInstance[] {
  const dist = (t: TowerInstance) => Math.hypot(t.x - tower.x, t.y - tower.y)
  // AI towers keep their original siege targeting (lowest HP fraction, then closest).
  if (tower.owner === 'ai') {
    const frac = (t: TowerInstance) => (t.maxHp > 0 ? t.hp / t.maxHp : 1)
    return [...targets].sort(
      (a, b) => frac(a) - frac(b) || dist(a) - dist(b) || a.id - b.id,
    )
  }
  const priority = tower.priority ?? 'first'
  const towardGoal = (t: TowerInstance) => t.x
  return [...targets].sort((a, b) => {
    let cmp = 0
    if (priority === 'last') cmp = towardGoal(b) - towardGoal(a)
    else if (priority === 'strongest') cmp = b.hp - a.hp || towardGoal(a) - towardGoal(b)
    else if (priority === 'closest') cmp = dist(a) - dist(b)
    else cmp = towardGoal(a) - towardGoal(b) || dist(a) - dist(b)
    return cmp || a.id - b.id
  })
}
