import { canBuild } from '../content/maps'
import { needsPathChoice, TOWERS, towerStats } from '../content/towers'
import { createTower } from '../entities'
import type { GameState, MapDef, TowerId, UpgradePath } from '../core/types'
import {
  canPlaceWithoutBlocking,
  recomputeRoute,
  showPlacementToast,
  towerBlockSet,
} from './pathfind'

export function occupiedSet(state: GameState): Set<string> {
  return towerBlockSet(state)
}

export function tryPlaceTower(state: GameState, map: MapDef, col: number, row: number): boolean {
  if (!state.selectedTower) return false
  if (state.phase === 'won' || state.phase === 'lost') return false
  const def = TOWERS[state.selectedTower]
  if (state.gold < def.cost) return false
  if (!canBuild(map, col, row, occupiedSet(state))) return false
  if (!canPlaceWithoutBlocking(map, state, col, row)) {
    showPlacementToast(state, 'Blocks path')
    return false
  }
  state.gold -= def.cost
  state.towers.push(createTower(state, state.selectedTower, col, row, map))
  recomputeRoute(state, map)
  state.selectedTowerId = null
  state.upgradeChoiceTowerId = null
  return true
}

export function beginUpgrade(state: GameState, towerId: number): boolean {
  const tower = state.towers.find((t) => t.id === towerId)
  if (!tower || tower.level >= 3) return false
  const def = TOWERS[tower.type]
  const cost = towerStats(def, tower.level, tower.upgradePath).upgradeCost
  if (state.gold < cost) return false

  if (needsPathChoice(tower.level)) {
    state.upgradeChoiceTowerId = towerId
    return true
  }
  if (tower.level === 2 && tower.upgradePath) {
    state.gold -= cost
    tower.level = 3
    state.upgradeChoiceTowerId = null
    return true
  }
  return false
}

export function applyUpgradePath(state: GameState, towerId: number, path: UpgradePath): boolean {
  const tower = state.towers.find((t) => t.id === towerId)
  if (!tower || tower.level !== 1 || state.upgradeChoiceTowerId !== towerId) return false
  const def = TOWERS[tower.type]
  const cost = towerStats(def, 1, null).upgradeCost
  if (state.gold < cost) return false
  state.gold -= cost
  tower.level = 2
  tower.upgradePath = path
  state.upgradeChoiceTowerId = null
  return true
}

export function cancelUpgradeChoice(state: GameState): void {
  state.upgradeChoiceTowerId = null
}

/** @deprecated use beginUpgrade */
export function tryUpgradeTower(state: GameState, towerId: number): boolean {
  return beginUpgrade(state, towerId)
}

export function trySellTower(state: GameState, map: MapDef, towerId: number): boolean {
  const idx = state.towers.findIndex((t) => t.id === towerId)
  if (idx < 0) return false
  const tower = state.towers[idx]
  const def = TOWERS[tower.type]
  state.gold += towerStats(def, tower.level, tower.upgradePath).sellValue
  state.towers.splice(idx, 1)
  if (state.selectedTowerId === towerId) state.selectedTowerId = null
  if (state.upgradeChoiceTowerId === towerId) state.upgradeChoiceTowerId = null
  recomputeRoute(state, map)
  return true
}

export function selectBuildTower(state: GameState, type: TowerId | null): void {
  state.selectedTower = type
  state.selectedTowerId = null
  state.upgradeChoiceTowerId = null
}