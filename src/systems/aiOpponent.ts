import { TOWERS, TOWER_ORDER } from '../content/towers'
import { DUEL_MID_COL } from '../content/maps'
import { duelAiAggressiveness, DUEL_AI_THINK_INTERVAL } from '../content/duel'
import { troopsForMode, troopCost } from '../content/troops'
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
  isCtf,
  isVersus,
  sideGold,
  tryDispatchTroop,
} from './duel'
import { flagForHome, sideCarryingEnemyFlag } from './ctf'

const AI_TOWER_PREF: TowerId[] = ['sniper', 'splash', 'basic', 'slow', 'poison', 'multishot', 'bomb']

export function updateAiOpponent(state: GameState, map: MapDef, dt: number): void {
  if (!isVersus(state)) return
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
  // CTF: spend the opening seconds walling before the first flag rush.
  const ctfWarmup = isCtf(state) && state.elapsed < 14

  if ((wantDefense || ctfWarmup) && roll < (ctfWarmup ? 0.85 : 0.62) * agg) {
    if (tryAiPlaceTower(state, map)) return
  }

  if (!ctfWarmup && (roll < 0.78 * agg || gold > 200)) {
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
  const roster = troopsForMode(state.mode)
  const affordable = roster.filter((t) => troopCost(t.id, state.mode) <= gold)
  if (affordable.length === 0) return false

  if (isCtf(state)) {
    return tryAiCtfDispatch(state, map, affordable.map((t) => t.id), gold)
  }

  // Bias toward stronger / siege troops as the bout goes on.
  const late = state.elapsed > 55
  const playerTowers = state.towers.filter((t) => t.owner === 'player').length
  let pick: EnemyId
  if (playerTowers >= 4 && gold >= troopCost('breacher', state.mode) && Math.random() < 0.4) {
    pick = 'breacher'
  } else if (late && gold >= troopCost('tank', state.mode) && Math.random() < 0.35) {
    pick = 'tank'
  } else if (gold >= troopCost('flyer', state.mode) && Math.random() < 0.3) {
    pick = 'flyer'
  } else if (gold >= troopCost('armored', state.mode) && Math.random() < 0.25) {
    pick = 'armored'
  } else {
    const cheap = affordable.filter((t) => troopCost(t.id, state.mode) <= 70)
    const pool = cheap.length ? cheap : affordable
    pick = pool[Math.floor(Math.random() * pool.length)]!.id
  }
  return tryDispatchTroop(state, map, 'ai', pick)
}

/** CTF: rush for the flag, escort carriers, and contest when the player holds ours. */
function tryAiCtfDispatch(
  state: GameState,
  map: MapDef,
  affordable: EnemyId[],
  gold: number,
): boolean {
  void map
  const weCarry = sideCarryingEnemyFlag(state, 'ai')
  const theyCarry = sideCarryingEnemyFlag(state, 'player')
  const ourFlag = flagForHome(state, 'ai')
  const flagThreatened = ourFlag?.status === 'carried' || ourFlag?.status === 'dropped'

  const can = (id: EnemyId) => affordable.includes(id) && gold >= troopCost(id, 'ctf')
  let pick: EnemyId | null = null

  if (weCarry) {
    // Escort the carrier home.
    if (can('healer') && Math.random() < 0.45) pick = 'healer'
    else if (can('armored')) pick = 'armored'
    else if (can('tank')) pick = 'tank'
  } else if (theyCarry || flagThreatened) {
    // Intercept / reclaim.
    if (can('runner') && Math.random() < 0.5) pick = 'runner'
    else if (can('flyer')) pick = 'flyer'
    else if (can('breacher')) pick = 'breacher'
  } else {
    // Grab their flag with a durable or fast unit.
    if (can('runner') && Math.random() < 0.4) pick = 'runner'
    else if (can('tank') && Math.random() < 0.35) pick = 'tank'
    else if (can('armored') && Math.random() < 0.35) pick = 'armored'
    else if (can('flyer')) pick = 'flyer'
  }

  if (!pick) pick = affordable[Math.floor(Math.random() * affordable.length)]!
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
