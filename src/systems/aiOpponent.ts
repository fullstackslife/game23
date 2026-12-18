import { TOWERS, TOWER_ORDER } from '../content/towers'
import { ENEMIES } from '../content/enemies'
import { DUEL_MID_COL, canBuild } from '../content/maps'
import {
  DUEL_AI_PACK_SPACING,
  DUEL_AI_PROFILES,
  DUEL_AI_THINK_INTERVAL,
  duelAiAggressiveness,
  type DuelAiProfile,
} from '../content/duel'
import { troopsForMode, troopCost } from '../content/troops'
import { createTower } from '../entities'
import type { EnemyId, GameState, MapDef, TowerId } from '../core/types'
import {
  canPlaceWithoutBlocking,
  cellKey,
  findPathFromCell,
  findShortestPath,
  findSpawnExit,
  isTerrainWalkable,
  recomputeRoute,
  tileCenter,
  towerBlockSet,
  towerBlockSetWithExtra,
  worldToCell,
  type GridCell,
} from './pathfind'
import {
  addSideGold,
  canBuildOnSide,
  isCtf,
  isVersus,
  sideGold,
  tryDispatchTroop,
} from './duel'
import { flagForHome, sideCarryingEnemyFlag } from './ctf'

const SPAM_TOWERS: TowerId[] = ['basic', 'basic', 'slow', 'splash']
const CHOKE_TOWERS: TowerId[] = ['splash', 'sniper', 'basic', 'poison', 'multishot']
const SIEGE_TOWERS: TowerId[] = ['sniper', 'bomb', 'splash', 'multishot', 'poison', 'basic']
const INTERCEPT_TOWERS: TowerId[] = ['sniper', 'multishot', 'splash', 'poison', 'basic']

const DUEL_SPAM_TROOPS: EnemyId[] = ['swarm', 'grunt', 'fast', 'runner']
const DUEL_MIX: EnemyId[] = ['grunt', 'fast', 'armored', 'swarm', 'flyer', 'grunt', 'healer', 'runner']
const CTF_SPAM_TROOPS: EnemyId[] = ['runner', 'grunt']
const CTF_GRAB_MIX: EnemyId[] = ['runner', 'armored', 'grunt', 'flyer', 'tank', 'runner']

/** Per-bout AI scratch state (keyed by GameState so a new run starts clean). */
interface AiMemory {
  packQueue: EnemyId[]
  mixIndex: number
}

const memory = new WeakMap<GameState, AiMemory>()

function memoryFor(state: GameState): AiMemory {
  let mem = memory.get(state)
  if (!mem) {
    mem = { packQueue: [], mixIndex: 0 }
    memory.set(state, mem)
  }
  return mem
}

export function updateAiOpponent(state: GameState, map: MapDef, dt: number): void {
  if (!isVersus(state)) return
  if (state.phase !== 'playing' || state.paused) return

  state.aiThinkTimer -= dt
  if (state.aiThinkTimer > 0) return

  const profile = DUEL_AI_PROFILES[state.difficulty]
  const agg = duelAiAggressiveness(state.difficulty)
  const mem = memoryFor(state)
  state.aiThinkTimer = DUEL_AI_THINK_INTERVAL / Math.max(0.6, agg)

  if (drainPack(state, map, mem)) return

  if (isCtf(state)) thinkCtf(state, map, profile, agg, mem)
  else thinkDuel(state, map, profile, agg, mem)
}

/** Send the next unit of a queued pack; returns true while the pack is still going out. */
function drainPack(state: GameState, map: MapDef, mem: AiMemory): boolean {
  if (mem.packQueue.length === 0) return false
  const next = mem.packQueue[0]!
  if (!tryDispatchTroop(state, map, 'ai', next)) {
    mem.packQueue = []
    return false
  }
  mem.packQueue.shift()
  if (mem.packQueue.length) state.aiThinkTimer = DUEL_AI_PACK_SPACING
  return true
}

function queuePack(state: GameState, map: MapDef, mem: AiMemory, pack: EnemyId[]): boolean {
  mem.packQueue = [...pack]
  return drainPack(state, map, mem)
}

function packCost(pack: EnemyId[], state: GameState): number {
  return pack.reduce((sum, id) => sum + troopCost(id, state.mode), 0)
}

function aiTowerCount(state: GameState): number {
  return state.towers.filter((t) => t.owner === 'ai').length
}

/** Living player troops already past the midline (pressure on the AI half). */
function playerTroopsOnAiHalf(state: GameState, map: MapDef): number {
  const midX = DUEL_MID_COL * map.tileSize
  return state.enemies.filter((e) => e.hp > 0 && e.owner === 'player' && e.x >= midX).length
}

function wantsDefense(state: GameState): boolean {
  const myTowers = aiTowerCount(state)
  const playerFrontier = state.towers.filter(
    (t) => t.owner === 'player' && t.col >= DUEL_MID_COL - 3,
  ).length
  return myTowers < 4 + Math.floor(state.elapsed / 40) || (playerFrontier > 0 && myTowers < 8)
}

// ---------------------------------------------------------------------------
// Duel
// ---------------------------------------------------------------------------

function thinkDuel(
  state: GameState,
  map: MapDef,
  profile: DuelAiProfile,
  agg: number,
  mem: AiMemory,
): void {
  const roll = Math.random()
  const gold = sideGold(state, 'ai')

  if (wantsDefense(state) && roll < 0.62 * agg) {
    if (placeAiTower(state, map, profile, 'route')) return
  }

  if (profile.siegePacks) {
    const pack = planSiegePack(state)
    if (gold >= packCost(pack, state)) {
      queuePack(state, map, mem, pack)
      return
    }
    // Banking for the push — only spend on walls when troops are already on our half.
    if (playerTroopsOnAiHalf(state, map) >= 2) placeAiTower(state, map, profile, 'route')
    return
  }

  if (roll < 0.78 * agg || gold > 200) {
    if (dispatchDuelSingle(state, map, profile, mem)) return
  }

  if (gold >= TOWERS.basic.cost) placeAiTower(state, map, profile, 'route')
}

/**
 * Hard Duel push: a wall-breaker (or tank) leads, a healer follows when it matters,
 * then bodies. Long player mazes get flyers that skip the detour entirely.
 */
function planSiegePack(state: GameState): EnemyId[] {
  const playerTowers = state.towers.filter((t) => t.owner === 'player')
  const frontier = playerTowers.filter((t) => t.col >= DUEL_MID_COL - 4).length
  const mazeExtra = state.routeTileCount - state.baselineRouteTiles
  const late = state.elapsed > 60

  const pack: EnemyId[] = []
  if (frontier >= 3 || playerTowers.length >= 7) pack.push('breacher')
  else if (late) pack.push('tank')
  else pack.push('armored')
  if (late) pack.push('healer')
  pack.push('grunt', 'grunt')
  if (mazeExtra >= 10) pack.push('flyer', 'flyer')
  else pack.push('fast')
  return pack
}

/** Easy: random cheap spam. Normal: rotate a mixed composition with light counters. */
function dispatchDuelSingle(
  state: GameState,
  map: MapDef,
  profile: DuelAiProfile,
  mem: AiMemory,
): boolean {
  const gold = sideGold(state, 'ai')
  const affordable = troopsForMode(state.mode)
    .map((t) => t.id)
    .filter((id) => troopCost(id, state.mode) <= gold)
  if (affordable.length === 0) return false

  if (!profile.mixedTroops) {
    const cheap = DUEL_SPAM_TROOPS.filter((id) => affordable.includes(id))
    const pool = cheap.length ? cheap : affordable
    return tryDispatchTroop(state, map, 'ai', pool[Math.floor(Math.random() * pool.length)]!)
  }

  const playerTowers = state.towers.filter((t) => t.owner === 'player').length
  if (playerTowers >= 5 && affordable.includes('breacher') && Math.random() < 0.3) {
    return tryDispatchTroop(state, map, 'ai', 'breacher')
  }
  if (state.elapsed > 55 && affordable.includes('tank') && Math.random() < 0.2) {
    return tryDispatchTroop(state, map, 'ai', 'tank')
  }

  const want = DUEL_MIX[mem.mixIndex % DUEL_MIX.length]!
  if (!affordable.includes(want)) {
    // Skip unaffordable mix slots so gold can flow into towers / the next unit.
    if (gold >= 160) {
      mem.mixIndex += 1
      return false
    }
    return true
  }
  mem.mixIndex += 1
  return tryDispatchTroop(state, map, 'ai', want)
}

// ---------------------------------------------------------------------------
// Capture the Flag
// ---------------------------------------------------------------------------

function thinkCtf(
  state: GameState,
  map: MapDef,
  profile: DuelAiProfile,
  agg: number,
  mem: AiMemory,
): void {
  const roll = Math.random()
  const gold = sideGold(state, 'ai')
  const warmup = state.elapsed < profile.ctfWarmupSeconds
  const ourFlag = flagForHome(state, 'ai')

  if (profile.ctfInterceptTowers && ourFlag?.status === 'carried') {
    if (placeAiTower(state, map, profile, 'intercept')) return
  }

  if (profile.ctfGuardStand && needsStandGuard(state, map)) {
    if (placeAiTower(state, map, profile, 'guard')) return
  }

  if ((wantsDefense(state) || warmup) && roll < (warmup ? 0.85 : 0.62) * agg) {
    if (placeAiTower(state, map, profile, 'route')) return
  }

  if (!warmup && (roll < 0.78 * agg || gold > 200)) {
    if (dispatchCtf(state, map, profile, mem)) return
  }

  if (gold >= TOWERS.basic.cost) placeAiTower(state, map, profile, 'route')
}

/** Hard keeps 2–4 towers on the approach to its own flag stand. */
function needsStandGuard(state: GameState, map: MapDef): boolean {
  const ends = findSpawnExit(map)
  if (!ends) return false
  const home = ends.exit
  const guards = state.towers.filter(
    (t) => t.owner === 'ai' && Math.abs(t.col - home.col) <= 4 && Math.abs(t.row - home.row) <= 3,
  ).length
  const pressure = playerTroopsOnAiHalf(state, map)
  const target = Math.min(4, 2 + (pressure >= 2 ? 1 : 0) + (state.elapsed > 60 ? 1 : 0))
  return guards < target && sideGold(state, 'ai') >= TOWERS.slow.cost
}

function dispatchCtf(
  state: GameState,
  map: MapDef,
  profile: DuelAiProfile,
  mem: AiMemory,
): boolean {
  const gold = sideGold(state, 'ai')
  const affordable = troopsForMode(state.mode)
    .map((t) => t.id)
    .filter((id) => troopCost(id, state.mode) <= gold)
  if (affordable.length === 0) return false
  const can = (id: EnemyId) => affordable.includes(id)

  if (!profile.mixedTroops) {
    const cheap = CTF_SPAM_TROOPS.filter(can)
    const pool = cheap.length ? cheap : affordable
    return tryDispatchTroop(state, map, 'ai', pool[Math.floor(Math.random() * pool.length)]!)
  }

  const weCarry = sideCarryingEnemyFlag(state, 'ai')
  const ourFlag = flagForHome(state, 'ai')
  const theyCarry = ourFlag?.status === 'carried'
  const ourFlagDropped = ourFlag?.status === 'dropped'

  if (profile.ctfSquads) {
    if (weCarry) return dispatchCtfEscort(state, map, mem, can)
    if (ourFlagDropped) {
      // Reclaim: fastest bodies that can touch the dropped banner before it auto-returns.
      const pick: EnemyId | null = can('flyer') ? 'flyer' : can('runner') ? 'runner' : null
      return pick ? tryDispatchTroop(state, map, 'ai', pick) : false
    }
    if (theyCarry) {
      // Gold goes to intercept towers first; keep one fast unit trailing to reclaim on a drop.
      const trailing = state.enemies.some(
        (e) => e.hp > 0 && e.owner === 'ai' && (e.type === 'flyer' || e.type === 'runner'),
      )
      if (!trailing && can('flyer')) return tryDispatchTroop(state, map, 'ai', 'flyer')
      return false
    }
    const squad = planFlagSquad(state)
    if (gold >= packCost(squad, state)) return queuePack(state, map, mem, squad)
    return true
  }

  // Normal: reactive single picks + a rotating grab mix.
  if (weCarry) {
    const pick: EnemyId | null =
      can('healer') && Math.random() < 0.45 ? 'healer' : can('armored') ? 'armored' : can('tank') ? 'tank' : null
    if (pick) return tryDispatchTroop(state, map, 'ai', pick)
  } else if (theyCarry || ourFlagDropped) {
    const pick: EnemyId | null =
      can('runner') && Math.random() < 0.5 ? 'runner' : can('flyer') ? 'flyer' : can('breacher') ? 'breacher' : null
    if (pick) return tryDispatchTroop(state, map, 'ai', pick)
  } else {
    const want = CTF_GRAB_MIX[mem.mixIndex % CTF_GRAB_MIX.length]!
    if (can(want)) {
      mem.mixIndex += 1
      return tryDispatchTroop(state, map, 'ai', want)
    }
    // Advance past tanks the AI cannot afford yet; prefer a flyer when the maze is long.
    mem.mixIndex += 1
    const mazeExtra = state.routeTileCount - state.baselineRouteTiles
    if (mazeExtra >= 8 && can('flyer')) {
      return tryDispatchTroop(state, map, 'ai', 'flyer')
    }
    if (gold < 160) return true
  }
  return tryDispatchTroop(state, map, 'ai', affordable[Math.floor(Math.random() * affordable.length)]!)
}

/**
 * Hard flag run: a durable lead soaks the wall, a medic keeps it alive, and the courier
 * trails to overtake near the stand. Long mazes swap the courier for an air grab.
 */
function planFlagSquad(state: GameState): EnemyId[] {
  const mazeExtra = state.routeTileCount - state.baselineRouteTiles
  const courier: EnemyId = mazeExtra >= 10 ? 'flyer' : 'runner'
  if (state.elapsed < 40) return ['armored', courier]
  const lead: EnemyId = state.elapsed > 90 ? 'tank' : 'armored'
  return [lead, 'healer', courier]
}

/**
 * Hard escort while our carrier runs home: medics meet it on the way, and a breaker
 * cracks the player wall the carrier still has to walk through.
 */
function dispatchCtfEscort(
  state: GameState,
  map: MapDef,
  mem: AiMemory,
  can: (id: EnemyId) => boolean,
): boolean {
  const playerTowers = state.towers.filter((t) => t.owner === 'player').length
  const wanted: EnemyId[] = ['healer', playerTowers >= 4 ? 'breacher' : 'armored']
  const pack: EnemyId[] = []
  for (const id of wanted) {
    if (can(id) && packCost([...pack, id], state) <= sideGold(state, 'ai')) pack.push(id)
  }
  if (pack.length === 0) return false
  return queuePack(state, map, mem, pack)
}

// ---------------------------------------------------------------------------
// Tower placement
// ---------------------------------------------------------------------------

type PlacementFocus = 'route' | 'guard' | 'intercept'

function placeAiTower(
  state: GameState,
  map: MapDef,
  profile: DuelAiProfile,
  focus: PlacementFocus,
): boolean {
  if (profile.build === 'spam') return placeSpamTower(state, map)
  return placeChokeTower(state, map, profile, focus)
}

function commitAiTower(state: GameState, map: MapDef, type: TowerId, col: number, row: number): void {
  addSideGold(state, 'ai', -TOWERS[type].cost)
  state.towers.push(createTower(state, type, col, row, map, 'ai'))
  recomputeRoute(state, map)
}

/** Cells under a living ground troop — building there would freeze that unit in place. */
function troopCells(state: GameState, map: MapDef): Set<string> {
  const out = new Set<string>()
  for (const e of state.enemies) {
    if (e.hp <= 0 || ENEMIES[e.type].traits?.flying) continue
    const c = worldToCell(map, e.x, e.y)
    out.add(cellKey(c.col, c.row))
  }
  return out
}

const FLOOD_DIRS: GridCell[] = [
  { col: 1, row: 0 },
  { col: -1, row: 0 },
  { col: 0, row: 1 },
  { col: 0, row: -1 },
]

/** Cells connected to the spawn portal over open ground. */
function floodFromSpawn(map: MapDef, blocked: Set<string>): Set<string> {
  const ends = findSpawnExit(map)
  const out = new Set<string>()
  if (!ends) return out
  const queue: GridCell[] = [ends.spawn]
  out.add(cellKey(ends.spawn.col, ends.spawn.row))
  for (let i = 0; i < queue.length; i++) {
    const cur = queue[i]!
    for (const d of FLOOD_DIRS) {
      const col = cur.col + d.col
      const row = cur.row + d.row
      const key = cellKey(col, row)
      if (out.has(key) || blocked.has(key) || !isTerrainWalkable(map, col, row)) continue
      out.add(key)
      queue.push({ col, row })
    }
  }
  return out
}

/**
 * Builds legal for the route can still wall a troop into a side pocket, freezing it.
 * Returns a checker that rejects cells which would cut off any currently-connected ground troop.
 */
function pocketGuard(state: GameState, map: MapDef): (cell: GridCell) => boolean {
  const before = floodFromSpawn(map, towerBlockSet(state))
  const connected = state.enemies
    .filter((e) => e.hp > 0 && !ENEMIES[e.type].traits?.flying)
    .map((e) => {
      const c = worldToCell(map, e.x, e.y)
      return cellKey(c.col, c.row)
    })
    .filter((key) => before.has(key))
  return (cell) => {
    if (connected.length === 0) return true
    const after = floodFromSpawn(map, towerBlockSetWithExtra(state, cell))
    return connected.every((key) => after.has(key))
  }
}

function aiBuildable(map: MapDef, col: number, row: number, occupied: Set<string>, troops: Set<string>): boolean {
  if (col >= map.cols - 1 || row < 0 || row >= map.rows) return false
  if (!canBuildOnSide('ai', col)) return false
  if (!canBuild(map, col, row, occupied)) return false
  return !troops.has(cellKey(col, row))
}

/** Easy: cheap towers dropped on random open cells of the AI half. */
function placeSpamTower(state: GameState, map: MapDef): boolean {
  const gold = sideGold(state, 'ai')
  const pool = SPAM_TOWERS.filter((id) => TOWERS[id].cost <= gold)
  if (pool.length === 0) return false
  const type = pool[Math.floor(Math.random() * pool.length)]!

  const occupied = towerBlockSet(state)
  const troops = troopCells(state, map)
  const keepsTroopsConnected = pocketGuard(state, map)
  const cols = shuffled(Array.from({ length: map.cols - 1 - DUEL_MID_COL }, (_, i) => DUEL_MID_COL + i))
  for (const col of cols) {
    for (const row of shuffled(Array.from({ length: map.rows }, (_, i) => i))) {
      if (!aiBuildable(map, col, row, occupied, troops)) continue
      if (!canPlaceWithoutBlocking(map, state, col, row)) continue
      if (!keepsTroopsConnected({ col, row })) continue
      commitAiTower(state, map, type, col, row)
      return true
    }
  }
  return false
}

function pickChokeType(
  state: GameState,
  map: MapDef,
  profile: DuelAiProfile,
  focus: PlacementFocus,
  focusCells: GridCell[],
): TowerId | null {
  const gold = sideGold(state, 'ai')
  const afford = (id: TowerId) => TOWER_ORDER.includes(id) && TOWERS[id].cost <= gold
  const mine = state.towers.filter((t) => t.owner === 'ai')
  const count = (id: TowerId) => mine.filter((t) => t.type === id).length

  if (focus === 'intercept') {
    const pts = focusCells.map((c) => tileCenter(map, c.col, c.row))
    const slowCovers = mine.some(
      (t) => t.type === 'slow' && pts.some((p) => Math.hypot(p.x - t.x, p.y - t.y) <= TOWERS.slow.range),
    )
    if (!slowCovers && afford('slow')) return 'slow'
    return INTERCEPT_TOWERS.find(afford) ?? null
  }

  const playerFlyers = state.enemies.filter(
    (e) => e.hp > 0 && e.owner === 'player' && ENEMIES[e.type].traits?.flying,
  ).length
  if (playerFlyers >= 3 && count('flak') < 2 && afford('flak')) return 'flak'
  if (count('slow') * 5 < mine.length && afford('slow')) return 'slow'
  if (focus === 'guard' && count('slow') === 0 && afford('slow')) return 'slow'

  const prefs = profile.siegeTowers ? SIEGE_TOWERS : CHOKE_TOWERS
  const options = prefs.filter(afford)
  if (options.length === 0) return afford('slow') ? 'slow' : null
  return options[Math.floor(Math.random() * Math.min(2, options.length))]!
}

/** Route cells the placement should cover, depending on what the AI is trying to do. */
function focusCellsFor(state: GameState, map: MapDef, focus: PlacementFocus): GridCell[] {
  if (focus === 'intercept') {
    const flag = flagForHome(state, 'ai')
    const carrier = flag?.carrierId != null ? state.enemies.find((e) => e.id === flag.carrierId) : null
    if (!carrier || carrier.hp <= 0) return []
    const ahead = carrier.waypoints.slice(carrier.pathIndex + 1, carrier.pathIndex + 12)
    return ahead
      .map((p) => worldToCell(map, p.x, p.y))
      .filter((c) => c.col >= DUEL_MID_COL)
  }
  if (focus === 'guard') {
    const ends = findSpawnExit(map)
    if (!ends) return []
    return state.routeCells.filter(
      (c) => Math.abs(c.col - ends.exit.col) <= 4 && Math.abs(c.row - ends.exit.row) <= 3,
    )
  }
  return state.routeCells.filter((c) => c.col >= DUEL_MID_COL)
}

/**
 * Normal/Hard: sample cells around the focus route, score by how much of it the tower
 * covers plus how far the detour grows, and build the best legal one.
 */
function placeChokeTower(
  state: GameState,
  map: MapDef,
  profile: DuelAiProfile,
  focus: PlacementFocus,
): boolean {
  const focusCells = focusCellsFor(state, map, focus)
  if (focusCells.length === 0) {
    return focus === 'route' ? placeSpamTower(state, map) : false
  }
  const type = pickChokeType(state, map, profile, focus, focusCells)
  if (!type) return false

  const occupied = towerBlockSet(state)
  const troops = troopCells(state, map)
  const seen = new Set<string>()
  const candidates: GridCell[] = []
  for (const c of focusCells) {
    for (let dc = -2; dc <= 2; dc++) {
      for (let dr = -2; dr <= 2; dr++) {
        const col = c.col + dc
        const row = c.row + dr
        const key = cellKey(col, row)
        if (seen.has(key)) continue
        seen.add(key)
        if (aiBuildable(map, col, row, occupied, troops)) candidates.push({ col, row })
      }
    }
  }
  if (candidates.length === 0) return false

  const range = TOWERS[type].range
  const focusPts = focusCells.map((c) => tileCenter(map, c.col, c.row))
  const playerTowers = state.towers.filter((t) => t.owner === 'player')
  const ends = findSpawnExit(map)
  const carrier =
    focus === 'intercept'
      ? state.enemies.find((e) => e.id === flagForHome(state, 'ai')?.carrierId && e.hp > 0)
      : undefined
  const carrierStart = carrier ? worldToCell(map, carrier.x, carrier.y) : null
  const baseLen =
    carrierStart && ends
      ? (findPathFromCell(map, occupied, carrierStart, ends.spawn)?.length ?? 0)
      : state.routeCells.length

  const scored: { cell: GridCell; score: number }[] = []
  for (const cell of shuffled(candidates).slice(0, profile.chokeSamples)) {
    const blocked = towerBlockSetWithExtra(state, cell)
    const path =
      carrierStart && ends
        ? findPathFromCell(map, blocked, carrierStart, ends.spawn)
        : findShortestPath(map, blocked)
    if (!path) continue
    const center = tileCenter(map, cell.col, cell.row)
    let coverage = 0
    for (const p of focusPts) if (Math.hypot(p.x - center.x, p.y - center.y) <= range) coverage += 1
    if (coverage === 0) continue
    const detour = Math.max(0, path.length - baseLen)
    let score = coverage + detour * (focus === 'intercept' ? 2 : 1.2)
    if (profile.siegeTowers && focus === 'route') {
      const inReach = playerTowers.filter((t) => Math.hypot(t.x - center.x, t.y - center.y) <= range).length
      score += inReach * 1.5
    }
    scored.push({ cell, score: score + Math.random() * 0.5 })
  }
  scored.sort((a, b) => b.score - a.score)

  const keepsTroopsConnected = pocketGuard(state, map)
  for (const { cell } of scored.slice(0, 6)) {
    if (!canPlaceWithoutBlocking(map, state, cell.col, cell.row)) continue
    if (!keepsTroopsConnected(cell)) continue
    commitAiTower(state, map, type, cell.col, cell.row)
    return true
  }
  return false
}

function shuffled<T>(items: T[]): T[] {
  const out = [...items]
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
