import { canBuild } from '../content/maps'
import { advanceTutorial, markTutorialDone } from '../content/tutorial'
import { isTowerUnlocked } from '../content/unlocks'
import { needsPathChoice, TOWERS, towerStats } from '../content/towers'
import { createTower } from '../entities'
import type { GameState, MapDef, TowerId, UpgradePath } from '../core/types'
import {
  canPlaceWithoutBlocking,
  recomputeRoute,
  showPlacementToast,
  towerBlockSet,
} from './pathfind'
import { sfxPlace, sfxSell, sfxUndo, sfxUpgrade } from './audio'
import { placementPop, sellPuff, showToast } from './juice'
import { isBuildPhase, sellRefundMultiplier } from './mazing'
import { canBuildOnSide, isVersus } from './duel'
import { cancelProjectilesTargetingTower, refreshTowerHpForLevel } from './siege'

export function occupiedSet(state: GameState): Set<string> {
  return towerBlockSet(state)
}

export function tryPlaceTower(state: GameState, map: MapDef, col: number, row: number): boolean {
  if (!state.selectedTower) return false
  if (state.phase === 'won' || state.phase === 'lost') return false
  if (!isTowerUnlocked(state.unlockedTowers, state.selectedTower)) {
    showPlacementToast(state, 'Tower locked')
    return false
  }
  if (isVersus(state) && !canBuildOnSide('player', col)) {
    showPlacementToast(state, 'Build on your half')
    return false
  }
  const def = TOWERS[state.selectedTower]
  if (state.gold < def.cost) return false
  if (!canBuild(map, col, row, occupiedSet(state))) return false
  if (!canPlaceWithoutBlocking(map, state, col, row)) {
    showPlacementToast(state, 'Blocks path')
    return false
  }
  const beforeRoute = state.routeTileCount
  state.gold -= def.cost
  const tower = createTower(state, state.selectedTower, col, row, map, 'player')
  state.towers.push(tower)
  state.placeUndoStack.push(tower.id)
  if (state.placeUndoStack.length > 24) state.placeUndoStack.shift()
  recomputeRoute(state, map)
  placementPop(state, tower.x, tower.y, def.color)
  sfxPlace()
  const gained = state.routeTileCount - beforeRoute
  if (gained > 0) showToast(state, `${def.name} · Route +${gained}`, 'success', 1.1)
  else showToast(state, `${def.name} placed`, 'success', 0.9)
  state.selectedTowerId = null
  state.upgradeChoiceTowerId = null
  advanceTutorial(state, 1)
  if (state.routeTileCount > state.tutorialRouteSeen) {
    state.tutorialRouteSeen = state.routeTileCount
    advanceTutorial(state, 2)
  }
  return true
}

/**
 * Undo last placement during BUILD / versus misclick window.
 * Full cost refund only for untouched level-1 towers that have not fired or taken damage.
 * Otherwise refunds sell value (same as intentional sell) so combat cannot be free-rolled.
 */
export function undoLastPlacement(state: GameState, map: MapDef): boolean {
  if (!isBuildPhase(state) && !isVersus(state)) {
    showToast(state, 'Undo only during BUILD', 'info', 0.9)
    return false
  }
  while (state.placeUndoStack.length) {
    const id = state.placeUndoStack.pop()!
    const idx = state.towers.findIndex((t) => t.id === id)
    if (idx < 0) continue
    const tower = state.towers[idx]!
    const def = TOWERS[tower.type]
    const pristine =
      tower.level === 1 &&
      tower.upgradePath == null &&
      !tower.engaged &&
      tower.hp >= tower.maxHp - 0.5
    const refund = pristine
      ? def.cost
      : sellValueFor(state, id) || Math.floor(def.cost * 0.65)
    state.gold += refund
    state.towers.splice(idx, 1)
    if (state.selectedTowerId === id) state.selectedTowerId = null
    if (state.upgradeChoiceTowerId === id) state.upgradeChoiceTowerId = null
    cancelProjectilesTargetingTower(state, id)
    recomputeRoute(state, map)
    sellPuff(state, tower.x, tower.y)
    sfxUndo()
    showToast(state, `Undo +$${refund}`, 'info', 1.1)
    return true
  }
  showToast(state, 'Nothing to undo', 'info', 0.9)
  return false
}

export function beginUpgrade(state: GameState, towerId: number): boolean {
  const tower = state.towers.find((t) => t.id === towerId)
  if (!tower || tower.level >= 3) return false
  const def = TOWERS[tower.type]
  const cost = towerStats(def, tower.level, tower.upgradePath).upgradeCost
  if (state.gold < cost) return false

  if (needsPathChoice(tower.level)) {
    state.upgradeChoiceTowerId = towerId
    advanceTutorial(state, 4)
    markTutorialDone()
    return true
  }
  if (tower.level === 2 && tower.upgradePath) {
    state.gold -= cost
    tower.level = 3
    refreshTowerHpForLevel(tower)
    state.upgradeChoiceTowerId = null
    placementPop(state, tower.x, tower.y, def.color)
    sfxUpgrade(3)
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
  refreshTowerHpForLevel(tower)
  state.upgradeChoiceTowerId = null
  placementPop(state, tower.x, tower.y, def.color)
  sfxUpgrade(2)
  return true
}

export function cancelUpgradeChoice(state: GameState): void {
  state.upgradeChoiceTowerId = null
}

/** @deprecated use beginUpgrade */
export function tryUpgradeTower(state: GameState, towerId: number): boolean {
  return beginUpgrade(state, towerId)
}

export function sellValueFor(state: GameState, towerId: number): number {
  const tower = state.towers.find((t) => t.id === towerId)
  if (!tower) return 0
  const def = TOWERS[tower.type]
  const base = towerStats(def, tower.level, tower.upgradePath).sellValue
  return Math.floor(base * sellRefundMultiplier(state))
}

export function trySellTower(state: GameState, map: MapDef, towerId: number): boolean {
  const idx = state.towers.findIndex((t) => t.id === towerId)
  if (idx < 0) return false
  const tower = state.towers[idx]
  if (isVersus(state) && tower.owner !== 'player') {
    showToast(state, 'Cannot sell AI towers', 'error', 0.9)
    return false
  }
  const sellVal = sellValueFor(state, towerId)
  state.gold += sellVal
  sellPuff(state, tower.x, tower.y)
  sfxSell()
  showToast(state, `Sold +$${sellVal}`, 'info', 0.85)
  state.towers.splice(idx, 1)
  if (state.selectedTowerId === towerId) state.selectedTowerId = null
  if (state.upgradeChoiceTowerId === towerId) state.upgradeChoiceTowerId = null
  cancelProjectilesTargetingTower(state, towerId)
  recomputeRoute(state, map)
  return true
}

/** Repair pricing: gold rises with missing structural HP; PREP gets a discount. */
export const REPAIR_COST_PER_HP = 0.45
export const REPAIR_PREP_DISCOUNT = 0.7

export function repairCostFor(state: GameState, towerId: number): number {
  const tower = state.towers.find((t) => t.id === towerId)
  if (!tower || tower.maxHp <= 0) return 0
  const missing = tower.maxHp - tower.hp
  if (missing <= 0.001) return 0
  const base = Math.ceil(missing * REPAIR_COST_PER_HP)
  const prep = state.phase === 'betweenWaves'
  return Math.max(1, Math.ceil(base * (prep ? REPAIR_PREP_DISCOUNT : 1)))
}

/** Duel / CTF: bring a damaged player tower back to full structural HP. */
export function tryRepairTower(state: GameState, towerId: number): boolean {
  if (!isVersus(state)) return false
  if (state.phase === 'won' || state.phase === 'lost') return false
  const tower = state.towers.find((t) => t.id === towerId)
  if (!tower || tower.owner !== 'player') return false
  if (tower.hp >= tower.maxHp) return false
  const cost = repairCostFor(state, towerId)
  if (state.gold < cost) {
    showToast(state, 'Not enough gold to repair', 'error', 0.9)
    return false
  }
  const healed = Math.ceil(tower.maxHp - tower.hp)
  state.gold -= cost
  tower.hp = tower.maxHp
  tower.engaged = true
  placementPop(state, tower.x, tower.y, '#2ecc71')
  sfxUpgrade(1)
  showToast(state, `Repaired +${healed} HP · −$${cost}`, 'success', 1.1)
  return true
}

export function selectBuildTower(state: GameState, type: TowerId | null): void {
  if (type && !isTowerUnlocked(state.unlockedTowers, type)) {
    showToast(state, 'Locked — clear more waves', 'info', 1.4)
    return
  }
  state.selectedTower = type
  state.selectedTowerId = null
  state.upgradeChoiceTowerId = null
  if (isVersus(state)) {
    state.hudPanel = 'towers'
    state.selectedTroop = null
  }
}