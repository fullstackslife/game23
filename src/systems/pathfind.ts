import { tileAt } from '../content/maps'
import { ENEMIES } from '../content/enemies'
import type { EnemyInstance, GameState, MapDef, Vec2 } from '../core/types'
import { computeOpenBaselineTiles, routeTileCount } from './mazing'

export interface GridCell {
  col: number
  row: number
}

const NEIGHBORS: GridCell[] = [
  { col: 1, row: 0 },
  { col: -1, row: 0 },
  { col: 0, row: 1 },
  { col: 0, row: -1 },
]

export function cellKey(col: number, row: number): string {
  return `${col},${row}`
}

export function findSpawnExit(map: MapDef): { spawn: GridCell; exit: GridCell } | null {
  let spawn: GridCell | null = null
  let exit: GridCell | null = null
  for (let row = 0; row < map.rows; row++) {
    for (let col = 0; col < map.cols; col++) {
      const t = map.tiles[row * map.cols + col]
      if (t === 'spawn') spawn = { col, row }
      if (t === 'exit') exit = { col, row }
    }
  }
  if (!spawn || !exit) return null
  return { spawn, exit }
}

/** Tiles enemies may traverse (towers are extra blockers passed separately). */
export function isTerrainWalkable(map: MapDef, col: number, row: number): boolean {
  const t = tileAt(map, col, row)
  return t === 'build' || t === 'spawn' || t === 'exit'
}

export function towerBlockSet(state: GameState): Set<string> {
  return new Set(state.towers.map((t) => cellKey(t.col, t.row)))
}

export function towerBlockSetWithExtra(
  state: GameState,
  extra?: GridCell,
): Set<string> {
  const set = towerBlockSet(state)
  if (extra) set.add(cellKey(extra.col, extra.row))
  return set
}

export function worldToCell(map: MapDef, x: number, y: number): GridCell {
  const col = Math.max(0, Math.min(map.cols - 1, Math.floor(x / map.tileSize)))
  const row = Math.max(0, Math.min(map.rows - 1, Math.floor(y / map.tileSize)))
  return { col, row }
}

/**
 * BFS from `start` to `exit` on a 4-connected grid. `blocked` contains tower cell keys.
 */
export function findPathFromCell(
  map: MapDef,
  blocked: Set<string>,
  start: GridCell,
  exit: GridCell,
): GridCell[] | null {
  const startKey = cellKey(start.col, start.row)
  if (!isTerrainWalkable(map, start.col, start.row) || blocked.has(startKey)) return null

  const queue: GridCell[] = [start]
  const prev = new Map<string, string | null>()
  prev.set(startKey, null)

  while (queue.length) {
    const cur = queue.shift()!
    if (cur.col === exit.col && cur.row === exit.row) {
      return reconstructPath(prev, cur)
    }
    for (const d of NEIGHBORS) {
      const nc = cur.col + d.col
      const nr = cur.row + d.row
      const key = cellKey(nc, nr)
      if (prev.has(key)) continue
      if (!isTerrainWalkable(map, nc, nr)) continue
      if (blocked.has(key)) continue
      prev.set(key, cellKey(cur.col, cur.row))
      queue.push({ col: nc, row: nr })
    }
  }
  return null
}

/**
 * BFS shortest path on a 4-connected grid. `blocked` contains tower cell keys.
 * Returns tile coordinates from spawn through exit, inclusive.
 */
export function findShortestPath(
  map: MapDef,
  blocked: Set<string>,
): GridCell[] | null {
  const ends = findSpawnExit(map)
  if (!ends) return null
  return findPathFromCell(map, blocked, ends.spawn, ends.exit)
}

function reconstructPath(prev: Map<string, string | null>, end: GridCell): GridCell[] {
  const cells: GridCell[] = []
  let key: string | null = cellKey(end.col, end.row)
  while (key != null) {
    const [col, row] = key.split(',').map(Number)
    cells.push({ col, row })
    key = prev.get(key) ?? null
  }
  cells.reverse()
  return cells
}

export function tileCenter(map: MapDef, col: number, row: number): Vec2 {
  return {
    x: col * map.tileSize + map.tileSize / 2,
    y: row * map.tileSize + map.tileSize / 2,
  }
}

/** Orthogonal polyline through tile centers (one waypoint per grid step). */
export function cellsToRoutePolyline(map: MapDef, cells: GridCell[]): Vec2[] {
  return cells.map((c) => tileCenter(map, c.col, c.row))
}

export function computeRoute(
  map: MapDef,
  blocked: Set<string>,
): { cells: GridCell[]; path: Vec2[] } | null {
  const cells = findShortestPath(map, blocked)
  if (!cells || cells.length < 2 || !pathCellsAvoidBlockers(cells, blocked)) return null
  const path = cellsToRoutePolyline(map, cells)
  if (!polylineAvoidsTowerCenters(map, path, blocked)) return null
  return { cells, path }
}

export function computeRoutePolyline(map: MapDef, blocked: Set<string>): Vec2[] | null {
  return computeRoute(map, blocked)?.path ?? null
}

/** True when no waypoint sits on a tower tile center. */
export function polylineAvoidsTowerCenters(
  map: MapDef,
  path: Vec2[],
  blocked: Set<string>,
): boolean {
  for (const p of path) {
    const col = Math.floor(p.x / map.tileSize)
    const row = Math.floor(p.y / map.tileSize)
    if (!blocked.has(cellKey(col, row))) continue
    const center = tileCenter(map, col, row)
    if (Math.hypot(p.x - center.x, p.y - center.y) < 0.5) return false
  }
  return true
}

/** Ensure BFS cells never include a blocked tower tile. */
export function pathCellsAvoidBlockers(cells: GridCell[], blocked: Set<string>): boolean {
  for (const c of cells) {
    if (blocked.has(cellKey(c.col, c.row))) return false
  }
  return true
}

/** Empty blocker set — flyers ignore tower tiles and skim above the maze. */
export function emptyBlockSet(): Set<string> {
  return new Set()
}

export function blocksForEnemy(state: GameState, flying: boolean): Set<string> {
  return flying ? emptyBlockSet() : towerBlockSet(state)
}

/**
 * Pick the waypoint index for an enemy position.
 * Prefer the nearest waypoint; only advance one step when the unit is clearly past that
 * corner on the same straight segment (avoids cutting inside corners on repath).
 */
export function snapPathIndex(path: Vec2[], x: number, y: number, tileSize: number): number {
  if (path.length === 0) return 0
  if (path.length === 1) return 0

  let bestI = 0
  let bestD = Infinity
  for (let i = 0; i < path.length; i++) {
    const d = Math.hypot(path[i].x - x, path[i].y - y)
    if (d < bestD - 0.01 || (Math.abs(d - bestD) <= 0.01 && i < bestI)) {
      bestD = d
      bestI = i
    }
  }

  let idx = Math.min(bestI, path.length - 2)
  // Advance only when almost on the waypoint and closer to the next point on that segment.
  if (idx < path.length - 2 && bestD < tileSize * 0.2) {
    const here = path[idx]!
    const next = path[idx + 1]!
    const along = (next.x - here.x) * (x - here.x) + (next.y - here.y) * (y - here.y)
    const segLen2 = (next.x - here.x) ** 2 + (next.y - here.y) ** 2
    if (segLen2 > 1 && along > segLen2 * 0.55) idx += 1
  }
  return Math.min(idx, path.length - 2)
}

/** Remaining path length in tiles (from current index to goal). */
export function remainingPathTiles(e: EnemyInstance): number {
  if (e.waypoints.length < 2) return 0
  return Math.max(0, e.waypoints.length - 1 - e.pathIndex)
}

/** Distance remaining along personal polyline (world units). */
export function remainingPathDistance(e: EnemyInstance): number {
  if (e.waypoints.length < 2) return Infinity
  let dist = 0
  const i0 = Math.min(e.pathIndex, e.waypoints.length - 1)
  const cur = e.waypoints[i0]!
  dist += Math.hypot(cur.x - e.x, cur.y - e.y)
  for (let i = i0; i < e.waypoints.length - 1; i++) {
    const a = e.waypoints[i]!
    const b = e.waypoints[i + 1]!
    dist += Math.hypot(b.x - a.x, b.y - a.y)
  }
  return dist
}

export function nearestPathIndex(path: Vec2[], x: number, y: number, tileSize: number): number {
  return snapPathIndex(path, x, y, tileSize)
}

/** Progress for targeting — flyers use their air route; ground uses the maze line. */
export function enemyGlobalProgress(state: GameState, map: MapDef, e: EnemyInstance): number {
  const flying = !!ENEMIES[e.type].traits?.flying
  if (flying && e.waypoints.length >= 2) {
    return snapPathIndex(e.waypoints, e.x, e.y, map.tileSize) + e.pathIndex * 0.001
  }
  const path = state.routePath
  if (path.length < 2) return e.pathIndex
  return snapPathIndex(path, e.x, e.y, map.tileSize)
}

/**
 * Rebuild each enemy's grid path from their current tile to their goal base.
 * PvE: always spawn→exit. Duel: player units → AI base (exit); AI units → player base (spawn).
 * Flyers path with no tower blockers (above the maze). Ground units never snap onto
 * the global polyline through tower cells.
 */
export function assignEnemyWaypoints(
  e: EnemyInstance,
  map: MapDef,
  blocked: Set<string>,
  versus = false,
): void {
  const ends = findSpawnExit(map)
  if (!ends) {
    e.waypoints = []
    e.pathIndex = 0
    return
  }

  const flying = !!ENEMIES[e.type].traits?.flying
  const effectiveBlocked = flying ? emptyBlockSet() : blocked

  // Versus: AI marches left (spawn). CTF carriers reverse — bring the flag home.
  let goal = versus && e.owner === 'ai' ? ends.spawn : ends.exit
  if (versus && e.carryingFlag) {
    goal = e.owner === 'player' ? ends.spawn : ends.exit
  }
  let start = worldToCell(map, e.x, e.y)
  if (!flying && effectiveBlocked.has(cellKey(start.col, start.row))) {
    start = nearestOpenNeighbor(map, effectiveBlocked, start, e.x, e.y) ?? start
  }
  // Already on the goal tile (common after a siege repath mid-arrival) — mark arrived.
  if (start.col === goal.col && start.row === goal.row) {
    const c = tileCenter(map, goal.col, goal.row)
    e.waypoints = [c, c]
    e.pathIndex = 1
    return
  }
  const cells = findPathFromCell(map, effectiveBlocked, start, goal)
  if (
    !cells ||
    cells.length < 2 ||
    (!flying && !pathCellsAvoidBlockers(cells, effectiveBlocked))
  ) {
    e.waypoints = [tileCenter(map, start.col, start.row)]
    e.pathIndex = 0
    return
  }

  const wp = cellsToRoutePolyline(map, cells)
  if (!flying && !polylineAvoidsTowerCenters(map, wp, effectiveBlocked)) {
    e.waypoints = [tileCenter(map, start.col, start.row)]
    e.pathIndex = 0
    return
  }

  e.waypoints = wp
  // Start at the nearest waypoint — movement walks to it before advancing, so we never
  // skip an unreached corner after a mid-wave repath.
  e.pathIndex = snapPathIndex(e.waypoints, e.x, e.y, map.tileSize)
}

/**
 * A ground unit can end up on a tower tile (built over it, or a corner cut mid-repath);
 * BFS can't start from a blocked cell, so step out to the closest open neighbor instead.
 */
function nearestOpenNeighbor(
  map: MapDef,
  blocked: Set<string>,
  cell: GridCell,
  x: number,
  y: number,
): GridCell | null {
  let best: GridCell | null = null
  let bestD = Infinity
  for (const d of NEIGHBORS) {
    const col = cell.col + d.col
    const row = cell.row + d.row
    if (!isTerrainWalkable(map, col, row) || blocked.has(cellKey(col, row))) continue
    const c = tileCenter(map, col, row)
    const dist = Math.hypot(c.x - x, c.y - y)
    if (dist < bestD) {
      bestD = dist
      best = { col, row }
    }
  }
  return best
}

/**
 * Threat score for targeting — closer to goal = higher priority.
 * Uses remaining distance so repath resets of pathIndex do not demote deep troops.
 */
export function enemyThreatProgress(e: EnemyInstance): number {
  if (e.waypoints.length < 2) return -e.pathIndex
  // Higher is more threatening: invert remaining distance.
  return -remainingPathDistance(e) + 0.001 * (e.id % 100)
}

export function retargetEnemiesOnPath(state: GameState, map: MapDef): void {
  if (state.routePath.length < 2) return
  const blocked = towerBlockSet(state)
  const versus = state.mode === 'duel' || state.mode === 'ctf'
  for (const e of state.enemies) {
    if (e.hp <= 0) continue
    assignEnemyWaypoints(e, map, blocked, versus)
  }
}

/** True if placing a tower at (col,row) would leave no spawn→exit route. */
export function wouldBlockRoute(
  map: MapDef,
  state: GameState,
  col: number,
  row: number,
): boolean {
  const blocked = towerBlockSetWithExtra(state, { col, row })
  return findShortestPath(map, blocked) === null
}

/** CTF: reject placements that cut a ground flag carrier off from home. */
function wouldStrandCtfCarriers(
  map: MapDef,
  state: GameState,
  col: number,
  row: number,
): boolean {
  if (state.mode !== 'ctf') return false
  const ends = findSpawnExit(map)
  if (!ends) return false
  const blocked = towerBlockSetWithExtra(state, { col, row })
  for (const e of state.enemies) {
    if (e.hp <= 0 || !e.carryingFlag) continue
    if (ENEMIES[e.type].traits?.flying) continue
    const start = worldToCell(map, e.x, e.y)
    // Occupying the carrier's tile also strands them.
    if (start.col === col && start.row === row) return true
    const goal = e.owner === 'player' ? ends.spawn : ends.exit
    if (start.col === goal.col && start.row === goal.row) continue
    const cells = findPathFromCell(map, blocked, start, goal)
    if (!cells || cells.length < 2) return true
  }
  return false
}

/** Reject placements that pocket a living ground unit off its goal (freezes PvE waves). */
function wouldPocketGroundUnits(
  map: MapDef,
  state: GameState,
  col: number,
  row: number,
): boolean {
  const ends = findSpawnExit(map)
  if (!ends) return false
  const blocked = towerBlockSetWithExtra(state, { col, row })
  const versus = state.mode === 'duel' || state.mode === 'ctf'
  for (const e of state.enemies) {
    if (e.hp <= 0) continue
    if (ENEMIES[e.type].traits?.flying) continue
    const start = worldToCell(map, e.x, e.y)
    // Cannot build on top of a ground unit.
    if (start.col === col && start.row === row) return true
    let goal = versus && e.owner === 'ai' ? ends.spawn : ends.exit
    if (versus && e.carryingFlag) {
      goal = e.owner === 'player' ? ends.spawn : ends.exit
    }
    if (start.col === goal.col && start.row === goal.row) continue
    // Unit already on a blocked tile needs an open neighbor path.
    let from = start
    if (blocked.has(cellKey(from.col, from.row))) {
      const open = nearestOpenNeighbor(map, blocked, from, e.x, e.y)
      if (!open) return true
      from = open
    }
    const cells = findPathFromCell(map, blocked, from, goal)
    if (!cells || cells.length < 2) return true
  }
  return false
}

export function canPlaceWithoutBlocking(
  map: MapDef,
  state: GameState,
  col: number,
  row: number,
): boolean {
  if (wouldBlockRoute(map, state, col, row)) return false
  if (wouldStrandCtfCarriers(map, state, col, row)) return false
  if (wouldPocketGroundUnits(map, state, col, row)) return false
  return true
}

/**
 * Rebuild global route from current towers; re-paths each enemy from their tile via BFS.
 * Returns false if no valid path (should not happen mid-game if placement is validated).
 */
export function recomputeRoute(state: GameState, map: MapDef): boolean {
  const route = computeRoute(map, towerBlockSet(state))
  if (!route) {
    state.routeCells = []
    state.routePath = []
    return false
  }
  state.routeCells = route.cells
  state.routePath = route.path
  state.routeTileCount = routeTileCount(route.cells)
  const extra = Math.max(0, state.routeTileCount - state.baselineRouteTiles)
  if (extra > state.maxExtraRoute) state.maxExtraRoute = extra
  retargetEnemiesOnPath(state, map)
  return true
}

export function initRoute(state: GameState, map: MapDef): void {
  state.baselineRouteTiles = computeOpenBaselineTiles(map)
  state.routeTileCount = state.baselineRouteTiles
  recomputeRoute(state, map)
}

export function showPlacementToast(state: GameState, message: string, duration = 1.4): void {
  state.placementToast = message
  state.placementToastKind = 'error'
  state.placementToastUntil = state.elapsed + duration
}