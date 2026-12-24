import { DUEL_MID_COL } from '../content/maps'
import {
  DUEL_INCOME_INTERVAL,
  DUEL_PLAYER_DISPATCH_CD,
  DUEL_PREP_SECONDS,
  duelIncomeAmount,
  duelTroopWave,
} from '../content/duel'
import { troopOrderForMode, troopCost } from '../content/troops'
import { createEnemy } from '../entities'
import type { EnemyId, GameState, MapDef, SideId } from '../core/types'
import { findSpawnExit, tileCenter } from './pathfind'
import { showToast, spawnGoldFloater } from './juice'
import { isAudioMuted, sfxDispatch, sfxWaveStart } from './audio'
import { getSettings } from '../ui/settings'

export function isDuel(state: GameState): boolean {
  return state.mode === 'duel'
}

export function isCtf(state: GameState): boolean {
  return state.mode === 'ctf'
}

/** Shared mirrored-arena loop: Duel + Capture the Flag. */
export function isVersus(state: GameState): boolean {
  return state.mode === 'duel' || state.mode === 'ctf'
}

export function oppositeSide(side: SideId): SideId {
  return side === 'player' ? 'ai' : 'player'
}

export function sideGold(state: GameState, side: SideId): number {
  return side === 'player' ? state.gold : state.aiGold
}

export function setSideGold(state: GameState, side: SideId, amount: number): void {
  if (side === 'player') state.gold = amount
  else state.aiGold = amount
}

export function addSideGold(state: GameState, side: SideId, delta: number): void {
  setSideGold(state, side, sideGold(state, side) + delta)
}

export function sideLives(state: GameState, side: SideId): number {
  return side === 'player' ? state.lives : state.aiLives
}

export function setSideLives(state: GameState, side: SideId, amount: number): void {
  if (side === 'player') state.lives = amount
  else state.aiLives = amount
}

/** Player builds strictly left of mid; AI builds on mid and right. */
export function canBuildOnSide(side: SideId, col: number): boolean {
  if (side === 'player') return col < DUEL_MID_COL
  return col >= DUEL_MID_COL
}

export function spawnPointForSide(map: MapDef, side: SideId): { x: number; y: number } | null {
  const ends = findSpawnExit(map)
  if (!ends) return null
  const cell = side === 'player' ? ends.spawn : ends.exit
  return tileCenter(map, cell.col, cell.row)
}

export function tryDispatchTroop(
  state: GameState,
  map: MapDef,
  side: SideId,
  troop: EnemyId,
): boolean {
  if (!isVersus(state)) return false
  if (state.phase === 'won' || state.phase === 'lost') return false
  if (state.phase === 'betweenWaves') {
    showToast(state, 'Prep — wait for the bout', 'info', 1.1)
    return false
  }
  if (side === 'player' && state.playerDispatchCd > 0) return false

  const cost = troopCost(troop, state.mode)
  if (sideGold(state, side) < cost) {
    if (side === 'player') showToast(state, 'Not enough gold', 'error', 0.9)
    return false
  }

  const at = spawnPointForSide(map, side)
  if (!at) return false

  addSideGold(state, side, -cost)
  const wave = duelTroopWave(state.elapsed)
  const enemy = createEnemy(state, troop, map, wave, state.mode, false, at, side)
  state.enemies.push(enemy)
  if (side === 'player') {
    state.playerDispatchCd = DUEL_PLAYER_DISPATCH_CD
    if (!isAudioMuted()) sfxDispatch()
  }
  return true
}

export function selectTroop(state: GameState, troop: EnemyId | null): void {
  state.selectedTroop = troop
  if (troop) {
    state.hudPanel = 'troops'
    state.selectedTower = null
    state.selectedTowerId = null
  }
}

export function setHudPanel(state: GameState, panel: GameState['hudPanel']): void {
  state.hudPanel = panel
  if (panel === 'towers') {
    state.selectedTroop = null
  } else {
    state.selectedTower = null
    state.selectedTowerId = null
    if (!state.selectedTroop) {
      state.selectedTroop = troopOrderForMode(state.mode)[0] ?? null
    }
  }
}

export function updateDuelEconomy(state: GameState, dt: number): void {
  if (!isVersus(state)) return
  if (state.phase === 'won' || state.phase === 'lost' || state.paused) return

  state.playerDispatchCd = Math.max(0, state.playerDispatchCd - dt)

  if (state.phase === 'betweenWaves') return

  state.duelIncomeTimer -= dt
  if (state.duelIncomeTimer > 0) return

  const amount = duelIncomeAmount(state.difficulty, state.elapsed)
  state.duelIncomeTimer = DUEL_INCOME_INTERVAL
  addSideGold(state, 'player', amount)
  addSideGold(state, 'ai', amount)
  const ends = state.routePath
  const px = ends[0]?.x ?? 40
  const py = ends[0]?.y ?? 40
  spawnGoldFloater(state, px, py, amount)
  showToast(state, `Income +$${amount}`, 'success', 1.1)
}

export function beginDuelBout(state: GameState): void {
  state.phase = 'playing'
  state.waveActive = true
  state.duelIncomeTimer = DUEL_INCOME_INTERVAL * 0.55
  if (isCtf(state)) {
    showToast(state, 'Steal their flag and bring it home!', 'info', 2.2)
  } else {
    showToast(state, 'Bout started — push their base!', 'info', 2)
  }
  if (!isAudioMuted()) sfxWaveStart()
}

export function updateDuelPrep(state: GameState, dt: number): void {
  if (!isVersus(state) || state.phase !== 'betweenWaves') return
  // Countdown pauses while the upgrade-path picker or first-time briefing is open.
  if (state.upgradeChoiceTowerId != null || state.briefingOpen) return
  // Player-paced by default: PREP waits for Start Bout / Enter.
  if (!getSettings().autoStartWaves) return
  state.waveTimer -= dt
  if (state.waveTimer > 0) return
  beginDuelBout(state)
}

export function duelPrepSeconds(): number {
  return DUEL_PREP_SECONDS
}

export function damageBase(
  state: GameState,
  targetSide: SideId,
  amount: number,
): void {
  const next = Math.max(0, sideLives(state, targetSide) - amount)
  setSideLives(state, targetSide, next)
  if (next <= 0) {
    if (targetSide === 'player') state.phase = 'lost'
    else state.phase = 'won'
  }
}
