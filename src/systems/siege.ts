import {
  DUEL_SIEGE_RANGE_TILES,
  DUEL_SIEGE_SPEED_MUL,
  DUEL_TOWER_KILL_BOUNTY_MUL,
  DUEL_TOWER_VS_TOWER_MUL,
  DUEL_URGENT_TROOP_FRAC,
} from '../content/duel'
import { COLS, TILE } from '../content/maps'
import { ENEMIES } from '../content/enemies'
import { TOWERS, towerMaxHp } from '../content/towers'
import { burstParticles } from '../entities'
import type { EnemyInstance, GameState, MapDef, SideId, TowerInstance } from '../core/types'
import { addSideGold, isVersus } from './duel'
import { addScreenShake, sellPuff, showToast, spawnDamageFloater, spawnGoldFloater } from './juice'
import { recomputeRoute } from './pathfind'
import { isAudioMuted, sfxKill } from './audio'
import { suppressSplashFx } from './juice'

const TOWER_HIT_RADIUS = 14

/** Grow max HP on upgrade; keep current fraction so damage sticks. */
export function refreshTowerHpForLevel(tower: TowerInstance): void {
  const nextMax = towerMaxHp(TOWERS[tower.type], tower.level)
  const frac = tower.maxHp > 0 ? Math.max(0, tower.hp / tower.maxHp) : 1
  tower.maxHp = nextMax
  tower.hp = Math.max(1, Math.round(nextMax * frac))
}

export function hostileTowers(state: GameState, owner: SideId): TowerInstance[] {
  return state.towers.filter((t) => t.owner !== owner && t.hp > 0)
}

export function towersInRange(
  towers: TowerInstance[],
  x: number,
  y: number,
  range: number,
): TowerInstance[] {
  const out: TowerInstance[] = []
  for (const t of towers) {
    if (t.hp <= 0) continue
    if (Math.hypot(t.x - x, t.y - y) <= range) out.push(t)
  }
  return out
}

export function nearestTowerInRange(
  towers: TowerInstance[],
  x: number,
  y: number,
  range: number,
): TowerInstance | null {
  let best: TowerInstance | null = null
  let bestD = range
  for (const t of towers) {
    if (t.hp <= 0) continue
    const d = Math.hypot(t.x - x, t.y - y)
    if (d <= bestD) {
      bestD = d
      best = t
    }
  }
  return best
}

/** Pick enemy towers in range (prefer low HP, then closer). */
export function pickTowerTargets(
  state: GameState,
  tower: TowerInstance,
  range: number,
  count: number,
): TowerInstance[] {
  if (!isVersus(state) || count <= 0) return []
  const inRange = towersInRange(hostileTowers(state, tower.owner), tower.x, tower.y, range)
  inRange.sort((a, b) => {
    const aFrac = a.maxHp > 0 ? a.hp / a.maxHp : 1
    const bFrac = b.maxHp > 0 ? b.hp / b.maxHp : 1
    return (
      aFrac - bFrac ||
      Math.hypot(a.x - tower.x, a.y - tower.y) - Math.hypot(b.x - tower.x, b.y - tower.y) ||
      a.id - b.id
    )
  })
  return inRange.slice(0, count)
}

/**
 * 0..1 march progress toward the opposite base.
 * Prefer remaining personal path distance (stable across repaths); fall back to world X.
 */
export function troopPathFrac(e: EnemyInstance): number {
  if (e.waypoints.length >= 2) {
    let remaining = 0
    const i0 = Math.min(e.pathIndex, e.waypoints.length - 1)
    const cur = e.waypoints[i0]!
    remaining += Math.hypot(cur.x - e.x, cur.y - e.y)
    for (let i = i0; i < e.waypoints.length - 1; i++) {
      const a = e.waypoints[i]!
      const b = e.waypoints[i + 1]!
      remaining += Math.hypot(b.x - a.x, b.y - a.y)
    }
    // Full open duel lane is roughly COLS tiles; clamp progress.
    const full = Math.max(1, (COLS - 1) * TILE)
    return Math.max(0, Math.min(1, 1 - remaining / full))
  }
  const span = (COLS - 1) * TILE
  if (span <= 0) return 0
  const origin = TILE / 2
  const across = (e.x - origin) / span
  if (e.owner === 'player') return Math.max(0, Math.min(1, across))
  return Math.max(0, Math.min(1, 1 - across))
}

/**
 * Allocate duel shots between troops and structures.
 * Urgent (deep) troops still win priority; otherwise mid-lane towers trade fire
 * even while distant swarms exist — so walls do not brick the bout.
 */
export function allocateDuelShots(
  troops: EnemyInstance[],
  structures: TowerInstance[],
  shots: number,
): { troops: EnemyInstance[]; structures: TowerInstance[] } {
  if (shots <= 0) return { troops: [], structures: [] }
  if (structures.length === 0) return { troops: troops.slice(0, shots), structures: [] }
  if (troops.length === 0) return { troops: [], structures: structures.slice(0, shots) }

  const urgent = troops.filter((e) => troopPathFrac(e) >= DUEL_URGENT_TROOP_FRAC)
  const outTroops: EnemyInstance[] = []
  const outStructs: TowerInstance[] = []
  const taken = new Set<number>()
  let left = shots

  for (const e of urgent) {
    if (left <= 0) break
    outTroops.push(e)
    taken.add(e.id)
    left -= 1
  }
  for (const t of structures) {
    if (left <= 0) break
    outStructs.push(t)
    left -= 1
  }
  for (const e of troops) {
    if (left <= 0) break
    if (taken.has(e.id)) continue
    outTroops.push(e)
    left -= 1
  }
  return { troops: outTroops, structures: outStructs }
}

export function towerVsTowerDamage(raw: number): number {
  return raw * DUEL_TOWER_VS_TOWER_MUL
}

/** Melee DPS while a ground troop is chewing on a structure. */
export function troopSiegeDps(e: EnemyInstance): number {
  const def = ENEMIES[e.type]
  if (def.traits?.flying) return 0
  let dps = 11 + def.hp * 0.035 + def.gold * 0.22
  if (def.traits?.breacher) dps *= 2.85
  else if (e.type === 'tank') dps *= 2.05
  else if (e.type === 'armored') dps *= 1.5
  else if (e.type === 'wagon' || e.type === 'hauler') dps *= 1.65
  else if (e.type === 'swarm') dps *= 0.55
  else if (e.type === 'fast' || def.traits?.runner) dps *= 0.7
  return dps
}

export function cancelProjectilesTargetingTower(state: GameState, towerId: number): void {
  for (const p of state.projectiles) {
    if (p.targetTowerId === towerId) {
      p.targetTowerId = null
      p.splashRadius = 0
      p.alive = false
      suppressSplashFx(p.id)
    }
  }
  for (const t of state.towers) {
    if (t.laserTargetTowerId === towerId) t.laserTargetTowerId = null
  }
}

export function dealTowerDamage(
  state: GameState,
  map: MapDef,
  tower: TowerInstance,
  rawDamage: number,
  color: string,
  killerSide: SideId,
): void {
  if (!isVersus(state) || tower.hp <= 0 || rawDamage <= 0) return
  // Keep fractional DPS honest at 60 Hz / 2x — do not clamp per tick.
  const damage = rawDamage
  tower.hp -= damage
  tower.hitFlash = 0.14
  tower.engaged = true
  spawnDamageFloater(state, tower.x, tower.y - 18, Math.max(0.5, damage), false)
  if (tower.hp > 0) {
    burstParticles(state, tower.x, tower.y, color, 3)
    return
  }
  destroyTower(state, map, tower, killerSide)
}

export function destroyTower(
  state: GameState,
  map: MapDef,
  tower: TowerInstance,
  killerSide: SideId,
): void {
  // Membership check — never use a reachable HP sentinel (e.g. exactly -1).
  const idx = state.towers.findIndex((t) => t.id === tower.id)
  if (idx < 0) return
  tower.hp = 0
  const def = TOWERS[tower.type]
  state.towers.splice(idx, 1)

  if (state.selectedTowerId === tower.id) state.selectedTowerId = null
  if (state.upgradeChoiceTowerId === tower.id) state.upgradeChoiceTowerId = null
  cancelProjectilesTargetingTower(state, tower.id)

  const bounty = Math.max(4, Math.floor(def.cost * DUEL_TOWER_KILL_BOUNTY_MUL))
  addSideGold(state, killerSide, bounty)
  sellPuff(state, tower.x, tower.y)
  burstParticles(state, tower.x, tower.y, def.color, 14)
  addScreenShake(state, 2.4)
  spawnGoldFloater(state, tower.x, tower.y, bounty)
  const label = tower.owner === 'player' ? 'Your tower' : 'AI tower'
  showToast(
    state,
    `${label} down · +$${bounty}`,
    tower.owner === 'player' ? 'error' : 'success',
    1.35,
  )
  if (!isAudioMuted()) sfxKill()
  recomputeRoute(state, map)
}

/** Ground troops in Duel chip adjacent enemy towers and slow while sieging. */
export function updateTroopSiege(state: GameState, map: MapDef, dt: number): void {
  if (!isVersus(state)) return
  const range = map.tileSize * DUEL_SIEGE_RANGE_TILES
  for (const e of state.enemies) {
    if (e.hp <= 0) continue
    const def = ENEMIES[e.type]
    if (def.traits?.flying) continue
    const dps = troopSiegeDps(e)
    if (dps <= 0) continue
    const target = nearestTowerInRange(hostileTowers(state, e.owner), e.x, e.y, range)
    if (!target) continue
    dealTowerDamage(state, map, target, dps * dt, def.color, e.owner)
    // Separate from frost so leaving siege cannot leave a sticky slowFactor.
    e.siegeUntil = Math.max(e.siegeUntil, state.elapsed + 0.2)
  }
}

export function siegeSpeedMul(e: EnemyInstance, elapsed: number): number {
  return elapsed < e.siegeUntil ? DUEL_SIEGE_SPEED_MUL : 1
}

export function applySplashToTowers(
  state: GameState,
  map: MapDef,
  owner: SideId,
  hx: number,
  hy: number,
  damage: number,
  splashRadius: number,
  color: string,
): void {
  if (!isVersus(state) || damage <= 0) return
  const radius = splashRadius > 0 ? splashRadius : TOWER_HIT_RADIUS
  for (const t of hostileTowers(state, owner)) {
    const d = Math.hypot(t.x - hx, t.y - hy)
    const hitR = splashRadius > 0 ? splashRadius : TOWER_HIT_RADIUS
    if (d > hitR) continue
    const falloff = splashRadius > 0 ? 1 - (d / radius) * 0.4 : 1
    dealTowerDamage(state, map, t, damage * falloff * DUEL_TOWER_VS_TOWER_MUL, color, owner)
  }
}

export { TOWER_HIT_RADIUS }
