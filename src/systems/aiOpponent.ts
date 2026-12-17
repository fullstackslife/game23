import { TOWERS, TOWER_ORDER } from '../content/towers'
import { DUEL_MID_COL } from '../content/maps'
import { duelAiAggressiveness, DUEL_AI_THINK_INTERVAL } from '../content/duel'
import { TROOPS, troopCost } from '../content/troops'
import { createTower } from '../entities'
import type { EnemyId, GameState, MapDef, TowerId } from '../core/types'
import {
  canPlaceWithoutBlocking,
  recomputeRoute,
  tileCenter,
  towerBlockSet,
} from './pathfind'
import { canBuild } from '../content/maps'
import {
  addSideGold,
  canBuildOnSide,
  isDuel,
  sideGold,
  tryDispatchTroop,
} from './duel'

const AI_TOWER_PREF: TowerId[] = ['sniper', 'splash', 'basic', 'slow', 'poison', 'multishot', 'bomb']

export function updateAiOpponent(state: GameState, map: MapDef, dt: number): void {
  if (!isDuel(state)) return
  if (state.phase !== 'playing' || state.paused) return

  state.aiThinkTimer -= dt
  if (state.aiThinkTimer > 0) return

  const agg = duelAiAggressiveness(state.difficulty)
  state.aiThinkTimer = DUEL_AI_THINK_INTERVAL / Math.max(0.6, agg)

  const roll = Math.random()
  const myTowers = state.towers.filter((t) => t.owner === 'ai').length
  const playerFrontier = state.towers.filter(
    (t) => t.owner === 'player' && t.col >= DUEL_MID_COL - 3,
  ).length
  // Contest the midline when the player is pressing towers forward.
  const wantDefense =
    myTowers < 4 + Math.floor(state.elapsed / 40) || (playerFrontier > 0 && myTowers < 8)
  const gold = sideGold(state, 'ai')

  if (wantDefense && roll < 0.62 * agg) {
    if (tryAiPlaceTower(state, map)) return
  }

  if (roll < 0.78 * agg || gold > 200) {
    if (tryAiDispatch(state, map)) return
  }

  if (gold >= TOWERS.basic.cost) {
    tryAiPlaceTower(state, map)
  }
}

function tryAiPlaceTower(state: GameState, map: MapDef): boolean {
  const gold = sideGold(state, 'ai')
  const candidates = AI_TOWER_PREF.filter((id) => TOWER_ORDER.includes(id) && TOWERS[id].cost <= gold)
  if (candidates.length === 0) return false

  // Prefer mid-board choke columns on AI half — snipers/splash contest player walls.
  const cols: number[] = []
  for (let c = DUEL_MID_COL; c < map.cols - 1; c++) cols.push(c)
  cols.sort((a, b) => Math.abs(a - DUEL_MID_COL) - Math.abs(b - DUEL_MID_COL))

  const occupied = towerBlockSet(state)
  const preferLong = gold >= TOWERS.sniper.cost && Math.random() < 0.55
  const pool = preferLong
    ? candidates.filter((id) => id === 'sniper' || id === 'splash' || id === 'bomb')
    : candidates
  const pickFrom = pool.length ? pool : candidates
  const type = pickFrom[Math.floor(Math.random() * Math.min(3, pickFrom.length))]!
  const def = TOWERS[type]

  for (const col of cols) {
    if (!canBuildOnSide('ai', col)) continue
    const rowOrder = shuffledRows(map.rows)
    for (const row of rowOrder) {
      if (!canBuild(map, col, row, occupied)) continue
      if (!canPlaceWithoutBlocking(map, state, col, row)) continue
      addSideGold(state, 'ai', -def.cost)
      const tower = createTower(state, type, col, row, map, 'ai')
      state.towers.push(tower)
      recomputeRoute(state, map)
      return true
    }
  }
  return false
}

function tryAiDispatch(state: GameState, map: MapDef): boolean {
  const gold = sideGold(state, 'ai')
  const affordable = TROOPS.filter((t) => t.cost <= gold)
  if (affordable.length === 0) return false

  // Bias toward stronger / siege troops as the bout goes on.
  const late = state.elapsed > 55
  const playerTowers = state.towers.filter((t) => t.owner === 'player').length
  let pick: EnemyId
  if (playerTowers >= 4 && gold >= troopCost('breacher') && Math.random() < 0.4) {
    pick = 'breacher'
  } else if (late && gold >= troopCost('tank') && Math.random() < 0.35) {
    pick = 'tank'
  } else if (gold >= troopCost('flyer') && Math.random() < 0.3) {
    pick = 'flyer'
  } else if (gold >= troopCost('armored') && Math.random() < 0.25) {
    pick = 'armored'
  } else {
    const cheap = affordable.filter((t) => t.cost <= 70)
    const pool = cheap.length ? cheap : affordable
    pick = pool[Math.floor(Math.random() * pool.length)]!.id
  }
  return tryDispatchTroop(state, map, 'ai', pick)
}

function shuffledRows(rows: number): number[] {
  const out = Array.from({ length: rows }, (_, i) => i)
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[out[i], out[j]] = [out[j]!, out[i]!]
  }
  return out
}

/** Debug helper — AI spawn world position. */
export function aiSpawnWorld(map: MapDef): { x: number; y: number } {
  return tileCenter(map, map.cols - 1, Math.floor(map.rows / 2))
}
