import type { GameState, MapDef, ModeId, TowerInstance } from '../core/types'
import { cellKey, computeRoute, worldToCell } from './pathfind'

/** Gold per extra path tile beyond the open-map baseline (wave clear). */
export const PATH_BONUS_GOLD_PER_TILE = 2
/** Hard cap per wave so empty maps cannot be farmed. */
export const PATH_BONUS_CAP_CLASSIC = 48
export const PATH_BONUS_CAP_SURVIVAL = 58
export const PATH_BONUS_CAP_BOSS = 40
/** One-time maze bonus when a boss dies (Boss Rush emphasis). */
export const BOSS_PATH_BONUS_CHUNK = 28

export const CHOKE_ENEMY_THRESHOLD = 3
export const CHOKE_DAMAGE_MUL = 1.12
export const CHOKE_FIRE_RATE_MUL = 1.08
export const BUILD_SELL_REFUND_BONUS = 0.1

export function routeTileCount(cells: { col: number; row: number }[]): number {
  return cells.length
}

export function computeOpenBaselineTiles(map: MapDef): number {
  const route = computeRoute(map, new Set())
  return route ? route.cells.length : 0
}

export function extraPathTiles(state: GameState): number {
  return Math.max(0, state.routeTileCount - state.baselineRouteTiles)
}

export function isDefendPhase(state: GameState): boolean {
  if (state.mode === 'duel' || state.mode === 'ctf') return state.phase === 'playing'
  return state.waveActive && state.phase === 'playing'
}

export function isBuildPhase(state: GameState): boolean {
  if (state.phase === 'won' || state.phase === 'lost') return false
  // Versus modes allow continuous building (maze while fighting).
  if (state.mode === 'duel' || state.mode === 'ctf') return true
  return !state.waveActive
}

export function pathBonusCap(mode: ModeId): number {
  if (mode === 'survival') return PATH_BONUS_CAP_SURVIVAL
  if (mode === 'bossRush') return PATH_BONUS_CAP_BOSS
  return PATH_BONUS_CAP_CLASSIC
}

export function waveClearPathBonus(state: GameState, mode: ModeId, wavesCompleted: number): number {
  const extra = extraPathTiles(state)
  if (extra <= 0) return 0
  let perTile = PATH_BONUS_GOLD_PER_TILE
  if (mode === 'survival') {
    perTile *= 1 + Math.min(1.25, wavesCompleted * 0.04)
  }
  if (mode === 'classic' && wavesCompleted <= 2) {
    perTile *= 1.15
  }
  return Math.min(pathBonusCap(mode), Math.floor(extra * perTile))
}

export function sellRefundMultiplier(state: GameState): number {
  return isBuildPhase(state) ? 1 + BUILD_SELL_REFUND_BONUS : 1
}

function routeCellsOnPath(state: GameState): Set<string> {
  return new Set(state.routeCells.map((c) => cellKey(c.col, c.row)))
}

export function enemyOnForcedRoute(state: GameState, map: MapDef, ex: number, ey: number): boolean {
  const onRoute = routeCellsOnPath(state)
  const cell = worldToCell(map, ex, ey)
  return onRoute.has(cellKey(cell.col, cell.row))
}

export function chokePressure(
  state: GameState,
  map: MapDef,
  tower: TowerInstance,
  range: number,
): { active: boolean; count: number; damageMul: number; fireRateMul: number } {
  let count = 0
  const r2 = range * range
  for (const e of state.enemies) {
    if (e.hp <= 0) continue
    if (e.owner === tower.owner) continue
    const dx = e.x - tower.x
    const dy = e.y - tower.y
    if (dx * dx + dy * dy > r2) continue
    if (!enemyOnForcedRoute(state, map, e.x, e.y)) continue
    count += 1
  }
  const active = count >= CHOKE_ENEMY_THRESHOLD
  return {
    active,
    count,
    damageMul: active ? CHOKE_DAMAGE_MUL : 1,
    fireRateMul: active ? CHOKE_FIRE_RATE_MUL : 1,
  }
}

/**
 * Runner speed multiplier from full-route length vs open baseline.
 * Prefer `fullRouteTiles` (tiles walked + remaining) so a repath near the goal
 * does not treat a short remaining stub as a "short maze" surge.
 */
export function runnerSpeedMul(waypointTiles: number, baselineTiles: number): number {
  if (baselineTiles < 4) return 1
  const ratio = waypointTiles / baselineTiles
  if (ratio <= 0.88) return 1.32
  if (ratio >= 1.18) return 0.84
  const t = (ratio - 0.88) / 0.3
  return 1.32 - t * (1.32 - 0.84)
}

/** Estimate full personal route length in tiles for runner pacing. */
export function runnerRouteTiles(e: { pathIndex: number; waypoints: { x: number; y: number }[] }, baselineTiles: number): number {
  if (e.waypoints.length < 2) return baselineTiles
  // Travelled ≈ index; remaining ≈ length - 1 - index. Cap at baseline when longer.
  return Math.max(baselineTiles, e.waypoints.length)
}