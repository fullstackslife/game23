import { describe, expect, it } from 'vitest'
import { MAPS } from '../content/maps'
import { TOWERS } from '../content/towers'
import { createInitialState } from './waves'
import {
  applyUpgradePath,
  beginUpgrade,
  sellValueFor,
  tryPlaceTower,
  trySellTower,
  undoLastPlacement,
} from './economy'
import { runnerSpeedMul, waveClearPathBonus } from './mazing'

const map = MAPS.openYard!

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

  it('maze length bonus scales with extra tiles and is capped', () => {
    const state = createInitialState('classic', map.id, map)
    state.routeTileCount = state.baselineRouteTiles + 30
    const bonus = waveClearPathBonus(state, 'classic', 3)
    expect(bonus).toBeGreaterThan(0)
    expect(bonus).toBeLessThanOrEqual(48)
  })

  it('runner speed slows on long mazes and surges on short ones', () => {
    expect(runnerSpeedMul(10, 20)).toBeGreaterThan(1.2)
    expect(runnerSpeedMul(30, 20)).toBeLessThan(0.9)
  })
})
