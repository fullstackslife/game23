import { describe, expect, it } from 'vitest'
import { MAPS } from '../content/maps'
import {
  canPlaceWithoutBlocking,
  cellKey,
  computeRoute,
  findPathFromCell,
  findSpawnExit,
  remainingPathDistance,
  snapPathIndex,
  towerBlockSetWithExtra,
} from './pathfind'
import { createInitialState } from './waves'
import { createTower } from '../entities'
import type { EnemyInstance } from '../core/types'

const map = MAPS.openYard!

function stubEnemy(partial: Partial<EnemyInstance> & { x: number; y: number }): EnemyInstance {
  return {
    id: 1,
    type: 'grunt',
    hp: 10,
    maxHp: 10,
    speed: 40,
    pathIndex: 0,
    waypoints: [],
    slowUntil: 0,
    slowFactor: 1,
    siegeUntil: 0,
    gold: 5,
    radius: 10,
    hitFlash: 0,
    armor: 0,
    maxArmor: 0,
    poisonUntil: 0,
    poisonDps: 0,
    burnUntil: 0,
    burnDps: 0,
    healCooldown: 0,
    bossPhase: 0,
    shieldMul: 1,
    shieldUntil: 0,
    mendTimer: 0,
    mendPulsesLeft: 0,
    owner: 'ai',
    carryingFlag: false,
    ...partial,
  }
}

describe('pathfinding invariants', () => {
  it('finds an open spawn→exit route on Training Ground', () => {
    const ends = findSpawnExit(map)
    expect(ends).not.toBeNull()
    const route = computeRoute(map, new Set())
    expect(route).not.toBeNull()
    expect(route!.cells.length).toBeGreaterThanOrEqual(2)
    expect(route!.cells[0]).toEqual(ends!.spawn)
    expect(route!.cells.at(-1)).toEqual(ends!.exit)
  })

  it('rejects placements that fully seal spawn from exit', () => {
    const state = createInitialState('classic', map.id, map)
    // Wall off the east approach to exit with a vertical barrier leaving only one gap, then seal it.
    const ends = findSpawnExit(map)!
    // Place a contiguous wall from north to south just west of exit, leaving row of exit open first.
    for (let row = 0; row < map.rows; row++) {
      if (row === ends.exit.row) continue
      const t = createTower(state, 'basic', ends.exit.col - 1, row, map)
      state.towers.push(t)
    }
    // Sealing the last gap at exit.row must be rejected.
    expect(canPlaceWithoutBlocking(map, state, ends.exit.col - 1, ends.exit.row)).toBe(false)
    // An open build cell far from the wall remains legal.
    expect(canPlaceWithoutBlocking(map, state, 2, 2)).toBe(true)
  })

  it('rejects building on top of a living ground unit', () => {
    const state = createInitialState('classic', map.id, map)
    const ends = findSpawnExit(map)!
    state.enemies.push(
      stubEnemy({
        x: (ends.spawn.col + 2) * map.tileSize + map.tileSize / 2,
        y: ends.spawn.row * map.tileSize + map.tileSize / 2,
        hp: 20,
      }),
    )
    const col = ends.spawn.col + 2
    const row = ends.spawn.row
    expect(canPlaceWithoutBlocking(map, state, col, row)).toBe(false)
  })

  it('snapPathIndex does not jump past an unreached corner', () => {
    const tile = map.tileSize
    // Horizontal then vertical corner polyline.
    const path = [
      { x: tile * 0.5, y: tile * 0.5 },
      { x: tile * 1.5, y: tile * 0.5 },
      { x: tile * 1.5, y: tile * 1.5 },
    ]
    // Unit halfway to the corner — must stay on index 0 so movement walks to the corner first.
    const idx = snapPathIndex(path, tile * 1.0, tile * 0.5, tile)
    expect(idx).toBe(0)
  })

  it('remainingPathDistance shrinks as pathIndex advances', () => {
    const tile = map.tileSize
    const e = stubEnemy({
      x: tile * 0.5,
      y: tile * 0.5,
      pathIndex: 0,
      waypoints: [
        { x: tile * 0.5, y: tile * 0.5 },
        { x: tile * 1.5, y: tile * 0.5 },
        { x: tile * 2.5, y: tile * 0.5 },
      ],
    })
    const d0 = remainingPathDistance(e)
    e.pathIndex = 1
    e.x = tile * 1.5
    const d1 = remainingPathDistance(e)
    expect(d1).toBeLessThan(d0)
  })

  it('BFS never walks through tower blockers', () => {
    const ends = findSpawnExit(map)!
    const blocked = new Set<string>([cellKey(ends.spawn.col + 1, ends.spawn.row)])
    const cells = findPathFromCell(map, blocked, ends.spawn, ends.exit)
    expect(cells).not.toBeNull()
    for (const c of cells!) {
      expect(blocked.has(cellKey(c.col, c.row))).toBe(false)
    }
  })

  it('towerBlockSetWithExtra includes the preview cell', () => {
    const state = createInitialState('classic', map.id, map)
    state.towers.push(createTower(state, 'basic', 3, 3, map))
    const set = towerBlockSetWithExtra(state, { col: 4, row: 4 })
    expect(set.has(cellKey(3, 3))).toBe(true)
    expect(set.has(cellKey(4, 4))).toBe(true)
  })
})
