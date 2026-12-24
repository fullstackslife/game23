import { applyDifficultyToStart } from '../content/difficulty'
import { waveCountScale } from '../content/enemies'
import { getWave } from '../content/modes'
import { MODES } from '../content/modes'
import { MAP_FOR_MODE } from '../content/maps'
import { CTF_CAPTURES_TO_WIN } from '../content/ctf'
import { troopOrderForMode } from '../content/troops'
import { loadTutorialDone } from '../content/tutorial'
import { emptyAbilityCooldowns } from '../content/abilities'
import { isBriefingMode, loadBriefingSeen } from '../content/briefings'
import { startingUnlockedTowers, towersUnlockedAtWave } from '../content/unlocks'
import { TOWERS } from '../content/towers'
import { createEnemy } from '../entities'
import type { DailyRunMeta, DifficultyId, GameState, MapDef, ModeConfig } from '../core/types'
import { initRoute } from './pathfind'
import { isAudioMuted, sfxWaveClear, sfxWaveStart } from './audio'
import { triggerWaveBanner, showToast, spawnGoldFloater } from './juice'
import { waveClearPathBonus } from './mazing'
import { beginDuelBout, duelPrepSeconds, isVersus } from './duel'
import { createFlags } from './ctf'
import { isCompactLayout } from '../ui/layout'
import { getSettings } from '../ui/settings'

/** End BUILD / PREP early (tap Start or press Enter). */
export function skipPrep(state: GameState): boolean {
  if (state.phase !== 'betweenWaves' || state.paused || state.settingsOpen) return false
  if (state.briefingOpen) return false
  if (state.upgradeChoiceTowerId != null) return false
  state.waveTimer = 0
  if (isVersus(state)) {
    beginDuelBout(state)
    return true
  }
  const mode = MODES[state.mode]
  if (!queueWave(state, mode)) {
    if (mode.winOnClearWaves) state.phase = 'won'
  }
  return true
}

/** Phones get a bit more auto-start time; Start Wave still skips early. */
function prepSeconds(base: number): number {
  return isCompactLayout() ? Math.round(base * 1.55 * 10) / 10 : base
}

/** Auto-start delay used only when the player turns on Auto-start waves. */
function autoPrepBase(modeId: GameState['mode']): number {
  if (modeId === 'survival') return 6
  if (modeId === 'bossRush') return 8
  if (modeId === 'duel' || modeId === 'ctf') return duelPrepSeconds()
  return 8
}

export function queueWave(state: GameState, mode: ModeConfig): boolean {
  const waveDef = getWave(mode, state.wave)
  if (!waveDef) return false
  state.spawnQueue = []
  let t = state.elapsed + 0.4
  const waveNum = state.wave + 1
  for (const spawn of waveDef.spawns) {
    const start = t + (spawn.delay ?? 0)
    const count = waveCountScale(mode.id, waveNum, spawn.count)
    const interval =
      mode.id === 'survival' ? spawn.interval * Math.max(0.75, 1 - waveNum * 0.008) : spawn.interval
    for (let i = 0; i < count; i++) {
      state.spawnQueue.push({ enemy: spawn.enemy, at: start + i * interval })
    }
  }
  state.spawnQueue.sort((a, b) => a.at - b.at)
  state.waveActive = true
  state.phase = 'playing'
  state.placeUndoStack = []
  triggerWaveBanner(state, waveNum)
  if (!isAudioMuted()) sfxWaveStart()
  return true
}

export function updateWaves(state: GameState, map: MapDef, mode: ModeConfig, dt: number): void {
  void dt
  if (state.phase === 'won' || state.phase === 'lost') return
  if (isVersus(state)) return

  while (state.spawnQueue.length && state.spawnQueue[0].at <= state.elapsed) {
    const job = state.spawnQueue.shift()!
    state.enemies.push(createEnemy(state, job.enemy, map, state.wave + 1, state.mode, !!mode.endless))
  }

  if (!state.waveActive) return

  const waveDone = state.spawnQueue.length === 0 && state.enemies.length === 0
  if (!waveDone) return

  state.waveActive = false
  state.wavesCompleted += 1
  if (!state.leakedThisRun) state.cleanWaves = state.wavesCompleted
  const bonus = waveClearPathBonus(state, mode.id, state.wavesCompleted)
  if (bonus > 0) {
    state.gold += bonus
    spawnGoldFloater(state, state.routePath[0]?.x ?? 0, state.routePath[0]?.y ?? 0, bonus)
    showToast(state, `Maze bonus +$${bonus}`, 'success', 1.6)
  }
  const unlockedNow = towersUnlockedAtWave(mode.id, state.wavesCompleted)
  for (const id of unlockedNow) {
    if (!state.unlockedTowers.includes(id)) {
      state.unlockedTowers.push(id)
      showToast(state, `Unlocked: ${TOWERS[id].name}`, 'success', 2.2)
    }
  }
  state.wave += 1

  if (mode.endless) {
    state.phase = 'betweenWaves'
    state.waveTimer = prepSeconds(autoPrepBase(mode.id))
    if (!isAudioMuted()) sfxWaveClear()
    return
  }

  const next = getWave(mode, state.wave)
  if (!next) {
    // Final wave: the victory cue plays from finishRun instead of stacking with wave_clear.
    if (mode.winOnClearWaves) state.phase = 'won'
    return
  }

  state.phase = 'betweenWaves'
  state.waveTimer = prepSeconds(autoPrepBase(mode.id))
  if (!isAudioMuted()) sfxWaveClear()
}

export function updateBetweenWaves(state: GameState, mode: ModeConfig, dt: number): void {
  if (state.phase !== 'betweenWaves') return
  if (isVersus(state)) return
  // Countdown pauses while the upgrade-path picker or first-time briefing is open.
  if (state.upgradeChoiceTowerId != null || state.briefingOpen) return
  // Player-paced by default: BUILD waits for Start Wave / Enter.
  if (!getSettings().autoStartWaves) return
  state.waveTimer -= dt
  if (state.waveTimer > 0) return
  if (!queueWave(state, mode)) {
    if (mode.winOnClearWaves) state.phase = 'won'
  }
}

export function createInitialState(
  modeId: GameState['mode'],
  mapId?: string,
  map?: MapDef,
  difficulty: DifficultyId = 'normal',
  daily?: DailyRunMeta,
): GameState {
  const mode = MODES[modeId]
  const resolvedMap = mapId ?? mode.mapId ?? MAP_FOR_MODE[modeId]
  const start = applyDifficultyToStart(mode, difficulty)
  const tutorialDone = loadTutorialDone()
  const unlocked = startingUnlockedTowers(modeId)
  const versus = modeId === 'duel' || modeId === 'ctf'
  const troopOrder = troopOrderForMode(modeId)
  const state: GameState = {
    mode: modeId,
    difficulty,
    mapId: resolvedMap,
    gold: start.gold,
    lives: start.lives,
    wave: 0,
    score: 0,
    phase: 'betweenWaves',
    paused: false,
    speed: 1,
    selectedTower: unlocked[0] ?? 'basic',
    selectedTowerId: null,
    hoverCol: -1,
    hoverRow: -1,
    tileFlash: null,
    towers: [],
    enemies: [],
    projectiles: [],
    particles: [],
    nextEntityId: 1,
    waveTimer: prepSeconds(autoPrepBase(modeId)),
    spawnQueue: [],
    waveActive: false,
    wavesCompleted: 0,
    elapsed: 0,
    upgradeChoiceTowerId: null,
    hudTowerScroll: 0,
    routeCells: [],
    routePath: [],
    baselineRouteTiles: 0,
    routeTileCount: 0,
    placementToast: '',
    placementToastUntil: 0,
    placementToastKind: 'info',
    floatTexts: [],
    screenShake: 0,
    waveBannerUntil: 0,
    waveBannerNum: 0,
    audioMuted: isAudioMuted(),
    unlockedTowers: unlocked,
    tutorialStep: tutorialDone || modeId !== 'classic' ? 4 : 0,
    tutorialDismissed: tutorialDone || modeId !== 'classic',
    leakFlash: 0,
    tutorialRouteSeen: 0,
    maxExtraRoute: 0,
    leakedThisRun: false,
    cleanWaves: 0,
    killStreak: 0,
    killStreakTimer: 0,
    comboMul: 1,
    maxKillStreak: 0,
    maxComboMul: 1,
    placeUndoStack: [],
    lowLivesPulse: 0,
    settingsOpen: false,
    bossFlash: 0,
    aiGold: start.gold,
    aiLives: start.lives,
    hudPanel: 'towers',
    selectedTroop: versus ? (troopOrder[0] ?? null) : null,
    duelIncomeTimer: 0,
    playerDispatchCd: 0,
    aiThinkTimer: versus ? 2.2 : 0,
    hudTroopScroll: 0,
    hudHover: null,
    hudPinnedInfo: null,
    flags: [],
    playerCaptures: 0,
    aiCaptures: 0,
    capturesToWin: modeId === 'ctf' ? CTF_CAPTURES_TO_WIN : 0,
    baseMaxLives: start.lives,
    briefingOpen: isBriefingMode(modeId) && !loadBriefingSeen(modeId),
    abilityCooldowns: emptyAbilityCooldowns(),
    rallyUntil: 0,
    abilityFx: [],
    daily: daily ? { date: daily.date, seed: daily.seed >>> 0 } : undefined,
    rngState: daily ? daily.seed >>> 0 : 0,
  }
  if (map) {
    initRoute(state, map)
    if (modeId === 'ctf') state.flags = createFlags(map)
  }
  state.tutorialRouteSeen = state.routeTileCount
  return state
}