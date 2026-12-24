import { describe, expect, it } from 'vitest'
import { MAPS } from '../content/maps'
import { TOWERS } from '../content/towers'
import { createEnemy, createTower } from '../entities'
import type { GameState } from '../core/types'
import { createInitialState } from './waves'
import {
  applyUpgradePath,
  beginUpgrade,
  repairCostFor,
  sellValueFor,
  tryPlaceTower,
  tryRepairTower,
  trySellTower,
  undoLastPlacement,
} from './economy'
import { cellKey, computeRoute } from './pathfind'
import {
  BOSS_PATH_BONUS_CHUNK,
  coveredExtraPathTiles,
  runnerSpeedMul,
  waveClearPathBonus,
} from './mazing'
import { handleEnemyDeath } from './combat'
import { hitTestHud } from '../ui/hud'

const map = MAPS.openYard!
const duelArena = MAPS.duelArena!

describe('economy, undo, upgrades', () => {
  it('places a tower, spends gold, and updates the route', () => {
    const state = createInitialState('classic', map.id, map)
    const before = state.gold
    state.selectedTower = 'basic'
    const ok = tryPlaceTower(state, map, 3, 3)
    expect(ok).toBe(true)
    expect(state.gold).toBe(before - TOWERS.basic.cost)
    expect(state.towers).toHaveLength(1)
    expect(state.placeUndoStack).toContain(state.towers[0]!.id)
  })

  it('undo of a pristine tower refunds full cost', () => {
    const state = createInitialState('classic', map.id, map)
    state.selectedTower = 'basic'
    tryPlaceTower(state, map, 3, 3)
    const goldAfterPlace = state.gold
    const ok = undoLastPlacement(state, map)
    expect(ok).toBe(true)
    expect(state.towers).toHaveLength(0)
    expect(state.gold).toBe(goldAfterPlace + TOWERS.basic.cost)
  })

  it('undo of an engaged tower refunds sell value', () => {
    const state = createInitialState('classic', map.id, map)
    state.selectedTower = 'basic'
    tryPlaceTower(state, map, 3, 3)
    const tower = state.towers[0]!
    tower.engaged = true
    const expected = sellValueFor(state, tower.id)
    const goldBefore = state.gold
    undoLastPlacement(state, map)
    expect(state.gold - goldBefore).toBe(expected)
  })

  it('undo of an upgraded tower refunds full sell value (not capped at base cost)', () => {
    const state = createInitialState('classic', map.id, map)
    state.gold = 500
    state.selectedTower = 'basic'
    tryPlaceTower(state, map, 5, 5)
    const id = state.towers[0]!.id
    beginUpgrade(state, id)
    applyUpgradePath(state, id, 'a')
    const expected = sellValueFor(state, id)
    expect(expected).toBeGreaterThan(TOWERS.basic.cost)
    const goldBefore = state.gold
    // Upgraded towers stay on the undo stack until wave start.
    state.placeUndoStack.push(id)
    undoLastPlacement(state, map)
    expect(state.gold - goldBefore).toBe(expected)
  })

  it('sell returns ~65% base + upgrade spend share', () => {
    const state = createInitialState('classic', map.id, map)
    state.gold = 500
    state.selectedTower = 'basic'
    tryPlaceTower(state, map, 4, 4)
    const id = state.towers[0]!.id
    state.selectedTowerId = id
    beginUpgrade(state, id)
    applyUpgradePath(state, id, 'a')
    const sell = sellValueFor(state, id)
    expect(sell).toBeGreaterThan(Math.floor(TOWERS.basic.cost * 0.5))
    const goldBefore = state.gold
    trySellTower(state, map, id)
    expect(state.gold).toBe(goldBefore + sell)
    expect(state.towers).toHaveLength(0)
  })

  it('maze bonus pays only for covered extra route tiles and is capped', () => {
    const state = createInitialState('classic', map.id, map)
    const baseline = computeRoute(map, new Set())!
    const baselineKeys = new Set(baseline.cells.map((c) => cellKey(c.col, c.row)))
    // Spaced 3 tiles apart so one Basic (range 120 < 126) cannot cover two of them.
    const extra: { col: number; row: number }[] = []
    for (let row = 1; row < map.rows; row += 3) {
      for (let col = 1; col < map.cols; col += 3) {
        if (extra.length >= 30) break
        if (!baselineKeys.has(cellKey(col, row))) extra.push({ col, row })
      }
    }
    expect(extra.length).toBeGreaterThanOrEqual(25)
    state.routeCells = [...baseline.cells.map((c) => ({ ...c })), ...extra]
    state.baselineRouteTiles = baseline.cells.length
    state.routeTileCount = state.routeCells.length

    // Cheap walls with no tower coverage add length but pay nothing.
    expect(coveredExtraPathTiles(state)).toBe(0)
    expect(waveClearPathBonus(state, 'classic', 3)).toBe(0)

    // Air-only Flak does not cover the ground route.
    state.towers.push(createTower(state, 'flak', extra[0]!.col, extra[0]!.row, map, 'player'))
    expect(coveredExtraPathTiles(state)).toBe(0)
    state.towers = []

    for (let i = 0; i < 4; i++) {
      const c = extra[i]!
      state.towers.push(createTower(state, 'basic', c.col, c.row, map, 'player'))
    }
    expect(coveredExtraPathTiles(state)).toBe(4)
    expect(waveClearPathBonus(state, 'classic', 3)).toBe(8)

    for (let i = 4; i < 24; i++) {
      const c = extra[i]!
      state.towers.push(createTower(state, 'basic', c.col, c.row, map, 'player'))
    }
    expect(coveredExtraPathTiles(state)).toBe(24)
    expect(waveClearPathBonus(state, 'classic', 3)).toBe(48)

    // Paid tiles still cannot exceed the route's extra length.
    state.routeTileCount = state.baselineRouteTiles + 2
    expect(coveredExtraPathTiles(state)).toBe(2)
    expect(waveClearPathBonus(state, 'classic', 3)).toBe(4)
  })

  it('repair costs rise with missing HP and are cheaper during prep', () => {
    const state = createInitialState('duel', duelArena.id, duelArena)
    state.gold = 1000
    const tower = createTower(state, 'basic', 2, 1, duelArena, 'player')
    state.towers.push(tower)
    tower.hp = tower.maxHp - 40
    state.phase = 'playing'
    const defendCost = repairCostFor(state, tower.id)
    state.phase = 'betweenWaves'
    const prepCost = repairCostFor(state, tower.id)
    expect(defendCost).toBeGreaterThan(0)
    expect(prepCost).toBeLessThan(defendCost)
    tower.hp = tower.maxHp - 10
    expect(repairCostFor(state, tower.id)).toBeLessThan(prepCost)

    tower.hp = tower.maxHp - 40
    state.phase = 'playing'
    state.gold = defendCost
    expect(tryRepairTower(state, tower.id)).toBe(true)
    expect(tower.hp).toBe(tower.maxHp)
    expect(state.gold).toBe(0)
    expect(repairCostFor(state, tower.id)).toBe(0)

    tower.hp = tower.maxHp - 20
    expect(tryRepairTower(state, tower.id)).toBe(false)
    expect(tower.hp).toBe(tower.maxHp - 20)

    const aiTower = createTower(state, 'basic', 12, 1, duelArena, 'ai')
    state.towers.push(aiTower)
    aiTower.hp = aiTower.maxHp - 20
    state.gold = 999
    expect(tryRepairTower(state, aiTower.id)).toBe(false)
  })

  it('HUD exposes Repair only for damaged selected player towers', () => {
    const state = createInitialState('duel', duelArena.id, duelArena)
    state.gold = 999
    const tower = createTower(state, 'basic', 2, 1, duelArena, 'player')
    state.towers.push(tower)
    state.selectedTowerId = tower.id
    // Desktop action row: Repair x=434..522, Target x=534..650, center y=648.
    expect(hitTestHud(478, 648, duelArena, state)).toBeNull()
    expect(hitTestHud(592, 648, duelArena, state)).toEqual({ kind: 'priority' })
    tower.hp = tower.maxHp - 30
    expect(hitTestHud(478, 648, duelArena, state)).toEqual({ kind: 'repair' })
    expect(hitTestHud(592, 648, duelArena, state)).toEqual({ kind: 'priority' })
  })

  it('repair is unavailable outside Duel and CTF', () => {
    const state = createInitialState('classic', map.id, map)
    state.gold = 999
    const tower = createTower(state, 'basic', 3, 3, map, 'player')
    state.towers.push(tower)
    tower.hp = tower.maxHp - 20
    expect(tryRepairTower(state, tower.id)).toBe(false)
    expect(tower.hp).toBe(tower.maxHp - 20)
  })

  it('Boss Rush maze chunk requires a tower-covered detour', () => {
    const gauntlet = MAPS.gauntlet!
    const setup = (covered: boolean) => {
      const state = createInitialState('bossRush', gauntlet.id, gauntlet)
      const baseline = computeRoute(gauntlet, new Set())!
      const keys = new Set(baseline.cells.map((c) => cellKey(c.col, c.row)))
      const extra: { col: number; row: number }[] = []
      for (let row = 1; row < gauntlet.rows; row += 3) {
        for (let col = 1; col < gauntlet.cols; col += 3) {
          if (!keys.has(cellKey(col, row))) extra.push({ col, row })
        }
      }
      state.routeCells = [...baseline.cells.map((c) => ({ ...c })), ...extra]
      state.baselineRouteTiles = baseline.cells.length
      state.routeTileCount = state.routeCells.length
      if (covered) {
        const c = extra[0]!
        state.towers.push(createTower(state, 'basic', c.col, c.row, gauntlet, 'player'))
      }
      return state
    }
    const killBoss = (state: GameState) => {
      const boss = createEnemy(state, 'boss', gauntlet, 1, 'bossRush', false)
      boss.gold = 0
      boss.hp = 1
      state.enemies.push(boss)
      const before = state.gold
      handleEnemyDeath(state, gauntlet, boss)
      return state.gold - before
    }
    expect(killBoss(setup(false))).toBe(0)
    expect(killBoss(setup(true))).toBe(BOSS_PATH_BONUS_CHUNK)
  })

  it('runner speed slows on long mazes and surges on short ones', () => {
    expect(runnerSpeedMul(10, 20)).toBeGreaterThan(1.2)
    expect(runnerSpeedMul(30, 20)).toBeLessThan(0.9)
  })
})
