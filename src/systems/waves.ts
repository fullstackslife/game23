import { waveCountScale } from '../content/enemies'
import { getWave } from '../content/modes'
import { MODES } from '../content/modes'
import { MAP_FOR_MODE } from '../content/maps'
import { createEnemy } from '../entities'
import type { GameState, MapDef, ModeConfig } from '../core/types'
import { initRoute } from './pathfind'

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
  return true
}

export function updateWaves(state: GameState, map: MapDef, mode: ModeConfig, dt: number): void {
  void dt
  if (state.phase === 'won' || state.phase === 'lost') return

  while (state.spawnQueue.length && state.spawnQueue[0].at <= state.elapsed) {
    const job = state.spawnQueue.shift()!
    state.enemies.push(createEnemy(state, job.enemy, map, state.wave + 1, state.mode, !!mode.endless))
  }

  if (!state.waveActive) return

  const waveDone = state.spawnQueue.length === 0 && state.enemies.length === 0
  if (!waveDone) return

  state.waveActive = false
  state.wavesCompleted += 1
  state.wave += 1

  if (mode.endless) {
    state.phase = 'betweenWaves'
    state.waveTimer = 2.5
    return
  }

  const next = getWave(mode, state.wave)
  if (!next) {
    if (mode.winOnClearWaves) state.phase = 'won'
    return
  }

  state.phase = 'betweenWaves'
  state.waveTimer = mode.id === 'bossRush' ? 3.5 : 2.2
}

export function updateBetweenWaves(state: GameState, mode: ModeConfig, dt: number): void {
  if (state.phase !== 'betweenWaves') return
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
): GameState {
  const mode = MODES[modeId]
  const resolvedMap = mapId ?? mode.mapId ?? MAP_FOR_MODE[modeId]
  const state: GameState = {
    mode: modeId,
    mapId: resolvedMap,
    gold: mode.startingGold,
    lives: mode.startingLives,
    wave: 0,
    score: 0,
    phase: 'betweenWaves',
    paused: false,
    speed: 1,
    selectedTower: 'basic',
    selectedTowerId: null,
    hoverCol: -1,
    hoverRow: -1,
    towers: [],
    enemies: [],
    projectiles: [],
    particles: [],
    nextEntityId: 1,
    waveTimer: modeId === 'bossRush' ? 5 : modeId === 'survival' ? 3.2 : 3.8,
    spawnQueue: [],
    waveActive: false,
    wavesCompleted: 0,
    elapsed: 0,
    upgradeChoiceTowerId: null,
    hudTowerScroll: 0,
    routeCells: [],
    routePath: [],
    placementToast: '',
    placementToastUntil: 0,
  }
  if (map) initRoute(state, map)
  return state
}