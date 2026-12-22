import { TOWERS } from '../content/towers'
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
import type {
  EnemyId,
  EnemyInstance,
  GameState,
  MapDef,
  TowerId,
  TowerInstance,
  UpgradePath,
} from '../core/types'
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
import { refreshTowerHpForLevel } from './siege'
import { towerStats } from '../content/towers'
import { placementPop, showToast } from './juice'

/** Per-bout AI scratch state (keyed by GameState so a new run starts clean). */
interface AiMemory {
  packQueue: EnemyId[]
  lastToastAt: number
  attacksSent: number
}

const memory = new WeakMap<GameState, AiMemory>()

function memoryFor(state: GameState): AiMemory {
  let mem = memory.get(state)
  if (!mem) {
    mem = { packQueue: [], lastToastAt: -99, attacksSent: 0 }
    memory.set(state, mem)
  }
  return mem
}

interface BoardRead {
  gold: number
  lives: number
  foeLives: number
  mine: TowerInstance[]
  theirs: TowerInstance[]
  incoming: EnemyInstance[]
  air: number
  ground: number
  deep: number
  leakThreat: number
  swarm: number
  heavy: number
  healers: number
  mazeExtra: number
  theirSplash: number
  theirFlak: number
  theirSingle: number
  myFlak: number
  mySlow: number
  mySupport: number
  emergency: boolean
}

export function updateAiOpponent(state: GameState, map: MapDef, dt: number): void {
  if (!isVersus(state)) return
  if (state.paused) return
  if (state.phase !== 'playing' && state.phase !== 'betweenWaves') return

  state.aiThinkTimer -= dt
  if (state.aiThinkTimer > 0) return

  const profile = DUEL_AI_PROFILES[state.difficulty]
  const agg = duelAiAggressiveness(state.difficulty)
  const mem = memoryFor(state)
  state.aiThinkTimer = (state.phase === 'betweenWaves' ? 0.55 : DUEL_AI_THINK_INTERVAL) / Math.max(0.6, agg)

  if (state.phase === 'playing' && drainPack(state, map, mem)) return

  const board = readBoard(state, map)
  if (isCtf(state)) thinkCtf(state, map, profile, board, mem)
  else thinkDuel(state, map, profile, board, mem)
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

function readBoard(state: GameState, map: MapDef): BoardRead {
  const midX = DUEL_MID_COL * map.tileSize
  const ends = findSpawnExit(map)
  const baseX = ends ? tileCenter(map, ends.exit.col, ends.exit.row).x : map.cols * map.tileSize
  const incoming = state.enemies.filter((e) => e.hp > 0 && e.owner === 'player')
  const onHalf = incoming.filter((e) => e.x >= midX)
  const air = onHalf.filter((e) => ENEMIES[e.type].traits?.flying).length
  const ground = onHalf.length - air
  const deep = onHalf.filter((e) => e.x >= (midX + baseX) / 2).length
  const leakThreat = incoming.filter((e) => e.x >= baseX - map.tileSize * 4).length
  const swarm = onHalf.filter((e) => e.type === 'swarm' || e.type === 'fast' || e.type === 'runner').length
  const heavy = onHalf.filter((e) => e.type === 'armored' || e.type === 'tank' || e.type === 'breacher' || e.type === 'regenerator').length
  const healers = onHalf.filter((e) => e.type === 'healer').length
  const mine = state.towers.filter((t) => t.owner === 'ai' && t.hp > 0)
  const theirs = state.towers.filter((t) => t.owner === 'player' && t.hp > 0)
  const countType = (list: TowerInstance[], ids: TowerId[]) => list.filter((t) => ids.includes(t.type)).length
  const lives = state.aiLives
  const emergency =
    leakThreat > 0 ||
    deep >= 2 ||
    (state.difficulty !== 'easy' && onHalf.length >= 3) ||
    (state.mode === 'duel' && lives <= Math.max(6, Math.floor(state.lives * 0.45)))

  return {
    gold: sideGold(state, 'ai'),
    lives,
    foeLives: state.lives,
    mine,
    theirs,
    incoming,
    air,
    ground,
    deep,
    leakThreat,
    swarm,
    heavy,
    healers,
    mazeExtra: Math.max(0, state.routeTileCount - state.baselineRouteTiles),
    theirSplash: countType(theirs, ['splash', 'bomb', 'flame', 'multishot']),
    theirFlak: countType(theirs, ['flak']),
    theirSingle: countType(theirs, ['basic', 'sniper', 'laser', 'poison']),
    myFlak: countType(mine, ['flak']),
    mySlow: countType(mine, ['slow']),
    mySupport: countType(mine, ['support']),
    emergency,
  }
}

function defenseTarget(state: GameState, profile: DuelAiProfile): number {
  const pace = profile.build === 'spam' ? 48 : 34
  const floor = profile.build === 'spam' ? 3 : state.difficulty === 'hard' ? 6 : 5
  return Math.min(16, floor + Math.floor(state.elapsed / pace))
}

function mazeTarget(state: GameState): number {
  if (state.difficulty === 'easy') return 4
  if (state.difficulty === 'hard') return 12
  return 8
}

function troopReserve(state: GameState, board: BoardRead, profile: DuelAiProfile, mem: AiMemory): number {
  if (state.phase !== 'playing') return 0
  if (board.emergency && state.difficulty !== 'easy') return 0
  if (isCtf(state)) {
    if (state.elapsed < profile.ctfWarmupSeconds) return 0
    const squad = planFlagSquad(state, profile, board)
    return packCost(squad, state)
  }
  return packCost(planDuelPack(state, profile, board, mem), state)
}

function note(state: GameState, mem: AiMemory, text: string): void {
  if (state.elapsed - mem.lastToastAt < 7) return
  mem.lastToastAt = state.elapsed
  showToast(state, text, 'info', 1.4)
}

// ---------------------------------------------------------------------------
// Duel
// ---------------------------------------------------------------------------

function thinkDuel(
  state: GameState,
  map: MapDef,
  profile: DuelAiProfile,
  board: BoardRead,
  mem: AiMemory,
): void {
  const reserve = troopReserve(state, board, profile, mem)

  if (board.emergency) {
    if (tryCounterBuild(state, map, profile, board, 0)) return
    if (profile.upgrades && tryUpgrade(state, map, board, 0)) return
    if (state.phase === 'playing' && board.deep >= 1 && board.gold >= troopCost('armored', state.mode)) {
      // A body on the lane buys time while towers rebuild.
      if (tryDispatchTroop(state, map, 'ai', affordableBody(state, board))) return
    }
  }

  const minWall = state.difficulty === 'hard' ? 4 : state.difficulty === 'easy' ? 2 : 3
  if (board.mine.length < minWall && tryCounterBuild(state, map, profile, board, 0)) return

  // Answer a live threat before spending the bank on another push.
  if (counterTower(state, board) && tryCounterBuild(state, map, profile, board, 0)) return

  // Stretch the lane across the half before sinking gold into upgrades.
  if (board.mazeExtra < mazeTarget(state) && tryCounterBuild(state, map, profile, board, reserve)) return

  if (profile.upgrades && board.mine.length >= 3 && tryUpgrade(state, map, board, reserve)) {
    return
  }

  // Once a wall exists, spend on the attack before another tower. Otherwise income never banks.
  if (state.phase === 'playing' && tryAttack(state, map, profile, board, mem)) return

  const needMaze = board.mazeExtra < mazeTarget(state) || board.mine.length < defenseTarget(state, profile)
  if (needMaze && tryCounterBuild(state, map, profile, board, reserve)) return

  if (profile.upgrades && board.mine.length >= 4 && tryUpgrade(state, map, board, reserve)) return

  if (board.gold > reserve + TOWERS.basic.cost) {
    if (tryCounterBuild(state, map, profile, board, reserve)) return
    if (profile.upgrades) tryUpgrade(state, map, board, 0)
  }
}

function affordableBody(state: GameState, board: BoardRead): EnemyId {
  const gold = board.gold
  if (gold >= troopCost('tank', state.mode) && board.heavy + board.deep >= 2) return 'tank'
  if (gold >= troopCost('armored', state.mode)) return 'armored'
  if (gold >= troopCost('grunt', state.mode)) return 'grunt'
  return 'swarm'
}

function tryAttack(
  state: GameState,
  map: MapDef,
  profile: DuelAiProfile,
  board: BoardRead,
  mem: AiMemory,
): boolean {
  if (board.emergency && board.leakThreat > 0) return false
  const oursOut = state.enemies.filter((e) => e.hp > 0 && e.owner === 'ai').length
  const finishing = state.mode === 'duel' && board.foeLives <= 6
  if (!finishing && oursOut >= (state.difficulty === 'hard' ? 6 : 4)) return false
  const pack = planDuelPack(state, profile, board, mem)
  if (pack.length === 0) return false
  const cost = packCost(pack, state)
  if (board.gold < cost) {
    // Hold gold for the planned push unless a cheap poke is all we can do and the lane is quiet.
    if (state.difficulty === 'easy' && board.gold >= troopCost('swarm', state.mode) && mem.attacksSent === 0) {
      return tryDispatchTroop(state, map, 'ai', 'swarm')
    }
    return false
  }
  if (!finishing && board.mine.length < 2) return false
  mem.attacksSent += 1
  if (pack.length > 1) note(state, mem, finishing ? 'AI is finishing the push' : 'AI push incoming')
  if (pack.length === 1) return tryDispatchTroop(state, map, 'ai', pack[0]!)
  return queuePack(state, map, mem, pack)
}

function planDuelPack(state: GameState, profile: DuelAiProfile, board: BoardRead, mem: AiMemory): EnemyId[] {
  const roster = new Set(troopsForMode(state.mode).map((t) => t.id))
  const has = (id: EnemyId) => roster.has(id)
  const finishing = board.foeLives <= 6
  const longMaze = board.theirs.length >= 5 || board.mazeExtra >= 6
  const airOpen = board.theirFlak === 0 && has('flyer')
  const pack: EnemyId[] = []

  if (state.difficulty === 'easy') {
    if (airOpen && longMaze && state.elapsed > 18) return ['flyer']
    const cheap: EnemyId[] = ['swarm', 'grunt', 'fast']
    return [cheap[mem.attacksSent % cheap.length]!]
  }

  if (finishing) {
    if (has('runner')) pack.push('runner')
    if (has('fast')) pack.push('fast')
    if (has('grunt')) pack.push('grunt')
    return pack.filter(has)
  }

  if (board.theirSplash >= 2 && has('armored')) pack.push(board.theirs.length >= 7 && has('tank') ? 'tank' : 'armored')
  else if (board.theirs.length >= 6 && has('breacher')) pack.push('breacher')
  else if (has('grunt')) pack.push('grunt')

  if (board.theirSingle >= 3 && board.theirSplash === 0 && has('swarm')) pack.push('swarm', 'swarm')
  else if (has('fast')) pack.push('fast')

  if (airOpen && (longMaze || state.elapsed > 22)) pack.push('flyer')
  if (profile.siegePacks && state.elapsed > 28 && has('healer')) pack.push('healer')
  if (profile.siegePacks && has('grunt')) pack.push('grunt')

  const uniqueEnough = pack.filter(has)
  if (uniqueEnough.length === 0 && has('grunt')) return ['grunt']
  if (!profile.siegePacks && uniqueEnough.length > 3) return uniqueEnough.slice(0, 3)
  return uniqueEnough
}

// ---------------------------------------------------------------------------
// Capture the Flag
// ---------------------------------------------------------------------------

function thinkCtf(
  state: GameState,
  map: MapDef,
  profile: DuelAiProfile,
  board: BoardRead,
  mem: AiMemory,
): void {
  const ourFlag = flagForHome(state, 'ai')
  const weCarry = sideCarryingEnemyFlag(state, 'ai')
  const theyCarry = ourFlag?.status === 'carried'
  const dropped = ourFlag?.status === 'dropped'
  const warmup = state.elapsed < profile.ctfWarmupSeconds
  const reserve = warmup ? 0 : troopReserve(state, board, profile, mem)

  if (theyCarry && profile.ctfInterceptTowers && focusCellsFor(state, map, 'intercept', board).length > 0) {
    if (placeAiTower(state, map, profile, board, 'intercept', 0)) return
  }
  if (profile.ctfGuardStand && needsStandGuard(state, map)) {
    if (placeAiTower(state, map, profile, board, 'guard', 0)) return
  }

  if (board.emergency || theyCarry || dropped) {
    if (tryCounterBuild(state, map, profile, board, 0)) return
    if (profile.upgrades && tryUpgrade(state, map, board, 0)) return
  }

  if (state.phase === 'playing' && !warmup) {
    if (weCarry) {
      if (profile.ctfSquads) {
        if (dispatchCtfEscort(state, map, mem)) return
      } else if (dispatchCtfSingleEscort(state, map)) {
        return
      }
    } else if (dropped || theyCarry) {
      if (dispatchCtfReclaim(state, map)) return
    } else if (tryCtfGrab(state, map, profile, board, mem)) {
      return
    }
  }

  const minWall = state.difficulty === 'easy' ? 2 : 3
  if ((warmup || board.mine.length < minWall) && tryCounterBuild(state, map, profile, board, warmup ? 0 : reserve)) return

  const needWall = board.mine.length < defenseTarget(state, profile) || board.mazeExtra < mazeTarget(state)
  if (needWall && tryCounterBuild(state, map, profile, board, reserve)) return
  if (profile.upgrades && board.mine.length >= 4 && tryUpgrade(state, map, board, reserve)) return
  if (board.gold > reserve + TOWERS.slow.cost) tryCounterBuild(state, map, profile, board, reserve)
}

function needsStandGuard(state: GameState, map: MapDef): boolean {
  const ends = findSpawnExit(map)
  if (!ends) return false
  const home = ends.exit
  const guards = state.towers.filter(
    (t) => t.owner === 'ai' && Math.abs(t.col - home.col) <= 4 && Math.abs(t.row - home.row) <= 3,
  ).length
  const target = state.difficulty === 'hard' ? 3 : 2
  return guards < target
}

function dispatchCtfReclaim(state: GameState, map: MapDef): boolean {
  const gold = sideGold(state, 'ai')
  const pick: EnemyId | null =
    gold >= troopCost('flyer', state.mode)
      ? 'flyer'
      : gold >= troopCost('runner', state.mode)
        ? 'runner'
        : null
  return pick ? tryDispatchTroop(state, map, 'ai', pick) : false
}

function tryCtfGrab(
  state: GameState,
  map: MapDef,
  profile: DuelAiProfile,
  board: BoardRead,
  mem: AiMemory,
): boolean {
  const squad = planFlagSquad(state, profile, board)
  const cost = packCost(squad, state)
  if (board.gold < cost) return false
  // Keep a flag runner cycling — do not sit on a full bank while the score is open.
  const oursOut = state.enemies.some((e) => e.hp > 0 && e.owner === 'ai')
  if (oursOut && state.difficulty !== 'hard') return false
  mem.attacksSent += 1
  note(state, mem, 'AI is running your flag')
  if (squad.length === 1) return tryDispatchTroop(state, map, 'ai', squad[0]!)
  return queuePack(state, map, mem, squad)
}

function planFlagSquad(state: GameState, profile: DuelAiProfile, board: BoardRead): EnemyId[] {
  const airGrab = board.mazeExtra >= 8 || board.theirFlak === 0
  if (state.difficulty === 'easy') return [airGrab && state.elapsed > 16 ? 'flyer' : 'runner']
  if (!profile.ctfSquads) {
    // Keep flag runs coming. A full escort waits until the bank can actually pay for it.
    const runner: EnemyId = airGrab ? 'flyer' : 'runner'
    if (board.gold >= packCost(['armored', runner], state) && board.theirs.length >= 5) return ['armored', runner]
    return [runner]
  }
  const courier: EnemyId = airGrab ? 'flyer' : 'runner'
  if (state.elapsed < 36) return ['armored', courier]
  const lead: EnemyId = state.elapsed > 80 ? 'tank' : 'armored'
  return [lead, 'healer', courier]
}

/** Easy and Normal send one escort, not a grouped squad. */
function dispatchCtfSingleEscort(state: GameState, map: MapDef): boolean {
  const gold = sideGold(state, 'ai')
  const pick: EnemyId | null =
    gold >= troopCost('healer', state.mode)
      ? 'healer'
      : gold >= troopCost('armored', state.mode)
        ? 'armored'
        : gold >= troopCost('runner', state.mode)
          ? 'runner'
          : null
  return pick ? tryDispatchTroop(state, map, 'ai', pick) : false
}

function dispatchCtfEscort(state: GameState, map: MapDef, mem: AiMemory): boolean {
  const gold = sideGold(state, 'ai')
  const playerTowers = state.towers.filter((t) => t.owner === 'player').length
  const wanted: EnemyId[] = ['healer', playerTowers >= 4 ? 'breacher' : 'armored']
  const pack: EnemyId[] = []
  for (const id of wanted) {
    if (packCost([...pack, id], state) <= gold) pack.push(id)
  }
  if (pack.length === 0) {
    if (gold >= troopCost('runner', state.mode)) return tryDispatchTroop(state, map, 'ai', 'runner')
    return false
  }
  return queuePack(state, map, mem, pack)
}

// ---------------------------------------------------------------------------
// Build, counter, upgrade
// ---------------------------------------------------------------------------

type PlacementFocus = 'route' | 'guard' | 'intercept'

function counterTower(state: GameState, board: BoardRead): TowerId | null {
  const airNeed = state.difficulty === 'easy' ? 2 : 1
  if (board.air >= airNeed && board.myFlak < (state.difficulty === 'hard' ? 2 : 1)) return 'flak'
  if (board.swarm >= 3 && !board.mine.some((t) => t.type === 'splash' || t.type === 'flame' || t.type === 'multishot')) {
    return 'splash'
  }
  if (board.heavy >= 2 && !board.mine.some((t) => t.type === 'laser' || t.type === 'flame' || t.type === 'sniper')) {
    return state.difficulty === 'easy' ? 'sniper' : 'laser'
  }
  if (board.healers >= 1 && !board.mine.some((t) => t.type === 'sniper' || t.type === 'poison')) return 'sniper'
  if (board.mySlow === 0 && board.mine.length >= 2) return 'slow'
  if (
    state.difficulty !== 'easy' &&
    board.mySupport === 0 &&
    board.mine.filter((t) => TOWERS[t.type].kind !== 'support').length >= 5
  ) {
    return 'support'
  }
  return null
}

function tryCounterBuild(
  state: GameState,
  map: MapDef,
  profile: DuelAiProfile,
  board: BoardRead,
  reserve: number,
): boolean {
  return placeAiTower(state, map, profile, board, 'route', reserve)
}

function chooseTowerType(state: GameState, _profile: DuelAiProfile, board: BoardRead, focus: PlacementFocus, goldBudget: number): TowerId | null {
  const afford = (id: TowerId) => TOWERS[id].cost <= goldBudget
  if (focus === 'intercept') {
    if (afford('slow') && board.mySlow === 0) return 'slow'
    const intercept: TowerId[] = ['sniper', 'multishot', 'splash', 'poison', 'basic']
    return intercept.find(afford) ?? (afford('basic') ? 'basic' : null)
  }
  const counter = counterTower(state, board)
  if (counter && afford(counter)) return counter
  if (focus === 'guard' && afford('slow') && board.mySlow < 2) return 'slow'

  if (board.mazeExtra < mazeTarget(state) && afford('basic')) {
    // Cheap walls stretch the maze; mix in a slow so the longer route is actually covered.
    if (board.mySlow * 4 < board.mine.length && afford('slow')) return 'slow'
    return 'basic'
  }

  const prefs: TowerId[] =
    state.difficulty === 'hard'
      ? ['sniper', 'splash', 'laser', 'bomb', 'poison', 'multishot', 'flame', 'basic']
      : state.difficulty === 'easy'
        ? ['basic', 'slow', 'splash', 'sniper']
        : ['splash', 'sniper', 'slow', 'flame', 'poison', 'basic', 'multishot']
  const pick = prefs.find(afford)
  if (pick) return pick
  if (afford('slow')) return 'slow'
  if (afford('basic')) return 'basic'
  return null
}

function placeAiTower(
  state: GameState,
  map: MapDef,
  profile: DuelAiProfile,
  board: BoardRead,
  focus: PlacementFocus,
  reserve: number,
): boolean {
  // Hold the next push only when that push is already affordable. Otherwise keep building.
  const budget = spendableGold(board.gold, reserve)
  if (budget < TOWERS.basic.cost) return false
  const type = chooseTowerType(state, profile, board, focus, budget)
  if (!type) return false
  const cell = pickPlacement(state, map, profile, board, focus, type)
  if (!cell) return false
  commitAiTower(state, map, type, cell.col, cell.row)
  return true
}

function commitAiTower(state: GameState, map: MapDef, type: TowerId, col: number, row: number): void {
  addSideGold(state, 'ai', -TOWERS[type].cost)
  const tower = createTower(state, type, col, row, map, 'ai')
  state.towers.push(tower)
  recomputeRoute(state, map)
  placementPop(state, tower.x, tower.y, TOWERS[type].color)
}

/** Gold free to spend on towers. Bank the next push instead of spending it on another wall. */
function spendableGold(gold: number, reserve: number): number {
  if (reserve <= 0) return gold
  if (gold >= reserve) return gold - reserve
  return 0
}

function tryUpgrade(state: GameState, map: MapDef, board: BoardRead, reserve: number): boolean {
  const budget = spendableGold(board.gold, reserve)
  const focus = state.routeCells.filter((c) => c.col >= DUEL_MID_COL)
  const ranked = board.mine
    .filter((t) => t.level < 3 && t.hp >= t.maxHp * 0.4)
    .map((t) => ({ tower: t, cover: routeCoverage(map, t, focus) }))
    .sort((a, b) => b.cover - a.cover || b.tower.level - a.tower.level)

  for (const { tower, cover } of ranked) {
    if (cover <= 0 && tower.type !== 'flak' && tower.type !== 'support') continue
    const def = TOWERS[tower.type]
    const cost = towerStats(def, tower.level, tower.upgradePath).upgradeCost
    if (cost <= 0 || cost > budget) continue
    // Stretch the maze first; once the lane is long enough, spend on the guns already covering it.
    if (tower.level === 1 && board.mazeExtra < 3 && !board.emergency) continue
    addSideGold(state, 'ai', -cost)
    if (tower.level === 1) {
      tower.level = 2
      tower.upgradePath = pickPath(tower, board)
    } else {
      tower.level = 3
    }
    refreshTowerHpForLevel(tower)
    placementPop(state, tower.x, tower.y, def.color)
    if (state.difficulty !== 'easy') note(state, memoryFor(state), `AI upgraded ${def.name}`)
    return true
  }
  return false
}

function routeCoverage(map: MapDef, tower: TowerInstance, focus: GridCell[]): number {
  const range = towerStats(TOWERS[tower.type], tower.level, tower.upgradePath).range
  let n = 0
  for (const c of focus) {
    const p = tileCenter(map, c.col, c.row)
    if (Math.hypot(tower.x - p.x, tower.y - p.y) <= range) n++
  }
  return n
}

function pickPath(tower: TowerInstance, board: BoardRead): UpgradePath {
  switch (tower.type) {
    case 'basic':
      return board.heavy > board.swarm ? 'b' : 'a'
    case 'sniper':
      return board.swarm >= 2 ? 'a' : 'b'
    case 'splash':
      return board.swarm >= 2 ? 'a' : 'b'
    case 'slow':
      return board.ground >= 2 ? 'b' : 'a'
    case 'flame':
      return board.heavy > 0 ? 'a' : 'b'
    case 'flak':
      return board.air >= 3 ? 'a' : 'b'
    case 'bomb':
      return 'a'
    case 'laser':
      return board.heavy > 0 ? 'a' : 'b'
    case 'poison':
      return 'a'
    case 'multishot':
      return board.swarm >= 2 ? 'b' : 'a'
    case 'support':
      return 'a'
    default:
      return 'a'
  }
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

function focusCellsFor(state: GameState, map: MapDef, focus: PlacementFocus, board: BoardRead): GridCell[] {
  if (focus === 'intercept') {
    const flag = flagForHome(state, 'ai')
    const carrier = flag?.carrierId != null ? state.enemies.find((e) => e.id === flag.carrierId) : null
    if (!carrier || carrier.hp <= 0) return []
    const ahead = carrier.waypoints.slice(carrier.pathIndex + 1, carrier.pathIndex + 12)
    return ahead.map((p) => worldToCell(map, p.x, p.y)).filter((c) => c.col >= DUEL_MID_COL)
  }
  if (focus === 'guard') {
    const ends = findSpawnExit(map)
    if (!ends) return []
    return state.routeCells.filter((c) => Math.abs(c.col - ends.exit.col) <= 4 && Math.abs(c.row - ends.exit.row) <= 3)
  }
  const lane = state.routeCells.filter((c) => c.col >= DUEL_MID_COL)
  if (!board.emergency || board.incoming.length === 0) return lane
  // Under pressure, bias candidates toward the threatened stretch of the lane.
  const threatened = board.incoming
    .filter((e) => e.hp > 0)
    .map((e) => worldToCell(map, e.x, e.y))
    .filter((c) => c.col >= DUEL_MID_COL)
  return threatened.length ? [...threatened, ...lane] : lane
}

function pickPlacement(
  state: GameState,
  map: MapDef,
  profile: DuelAiProfile,
  board: BoardRead,
  focus: PlacementFocus,
  type: TowerId,
): GridCell | null {
  const focusCells = focusCellsFor(state, map, focus, board)
  const occupied = towerBlockSet(state)
  const troops = troopCells(state, map)
  const seen = new Set<string>()
  const candidates: GridCell[] = []

  const consider = (col: number, row: number) => {
    const key = cellKey(col, row)
    if (seen.has(key)) return
    seen.add(key)
    if (aiBuildable(map, col, row, occupied, troops)) candidates.push({ col, row })
  }

  const seeds = focusCells.length ? focusCells : state.routeCells.filter((c) => c.col >= DUEL_MID_COL)
  for (const c of seeds) {
    for (let dc = -2; dc <= 2; dc++) {
      for (let dr = -2; dr <= 2; dr++) consider(c.col + dc, c.row + dr)
    }
  }
  // If the lane sample is empty, scan the AI half so the opening wall still goes down.
  if (candidates.length === 0) {
    for (let col = DUEL_MID_COL; col < map.cols - 1; col++) {
      for (let row = 0; row < map.rows; row++) consider(col, row)
    }
  }
  if (candidates.length === 0) return null

  const range = TOWERS[type].range
  const focusPts = (focusCells.length ? focusCells : seeds).map((c) => tileCenter(map, c.col, c.row))
  const baseLen = state.routeCells.length
  const ends = findSpawnExit(map)
  const sampleCap = Math.max(8, profile.chokeSamples || 10)
  const prelim = candidates
    .map((cell) => {
      const center = tileCenter(map, cell.col, cell.row)
      let coverage = 0
      for (const p of focusPts) if (Math.hypot(p.x - center.x, p.y - center.y) <= range) coverage++
      const depth = cell.col - DUEL_MID_COL
      const crowding = board.mine.filter((t) => Math.hypot(t.x - center.x, t.y - center.y) < map.tileSize * 1.6).length
      return { cell, coverage, depth, crowding }
    })
    .filter((c) => c.coverage > 0 || type === 'flak' || type === 'support')
    .sort((a, b) => b.coverage - a.coverage || b.depth - a.depth)
    .slice(0, sampleCap)

  const keepsTroopsConnected = pocketGuard(state, map)
  let best: { cell: GridCell; score: number } | null = null
  for (const item of prelim) {
    if (!canPlaceWithoutBlocking(map, state, item.cell.col, item.cell.row)) continue
    if (!keepsTroopsConnected(item.cell)) continue
    const blocked = towerBlockSetWithExtra(state, item.cell)
    const path = findShortestPath(map, blocked)
    if (!path) continue
    const detour = Math.max(0, path.length - baseLen)
    const center = tileCenter(map, item.cell.col, item.cell.row)
    let score = item.coverage * 1.2 + detour * (board.mazeExtra < mazeTarget(state) ? 1.6 : 1.0)
    // Prefer bends out on the lane, not a tiny pocket glued to the base.
    const freshCover = focusCells.filter((c) => {
      const p = tileCenter(map, c.col, c.row)
      if (Math.hypot(p.x - center.x, p.y - center.y) > range) return false
      return !board.mine.some((t) => Math.hypot(t.x - p.x, t.y - p.y) <= TOWERS[t.type].range)
    }).length
    score += freshCover * 2.2
    score -= item.crowding * 2.4
    const distToBase = ends ? Math.abs(item.cell.col - ends.exit.col) : item.depth
    if (board.mazeExtra < mazeTarget(state) && distToBase <= 2) score -= 6
    if (item.depth <= 1) score -= 1.2
    if (type === 'support') {
      const friends = board.mine.filter((t) => Math.hypot(t.x - center.x, t.y - center.y) <= TOWERS.support.range).length
      score += friends * 2.2
    }
    if (type === 'flak') {
      const air = board.incoming.filter((e) => ENEMIES[e.type].traits?.flying)
      score += air.filter((e) => Math.hypot(e.x - center.x, e.y - center.y) <= range).length * 3
    }
    if (profile.siegeTowers && focus === 'route') {
      score += board.theirs.filter((t) => Math.hypot(t.x - center.x, t.y - center.y) <= range).length * 1.4
    }
    if (ends && focus === 'guard') {
      score += Math.max(0, 6 - Math.abs(item.cell.col - ends.exit.col) - Math.abs(item.cell.row - ends.exit.row))
    }
    if (focus === 'intercept') {
      const carrier = state.enemies.find((e) => e.id === flagForHome(state, 'ai')?.carrierId && e.hp > 0)
      if (carrier && ends) {
        const start = worldToCell(map, carrier.x, carrier.y)
        const home = findPathFromCell(map, blocked, start, ends.spawn)
        const before = findPathFromCell(map, towerBlockSet(state), start, ends.spawn)
        if (home && before) score += Math.max(0, home.length - before.length) * 2
      }
    }
    if (!best || score > best.score) best = { cell: item.cell, score }
  }
  return best?.cell ?? null
}

/** Debug helper — AI spawn world position. */
export function aiSpawnWorld(map: MapDef): { x: number; y: number } {
  return tileCenter(map, map.cols - 1, Math.floor(map.rows / 2))
}
