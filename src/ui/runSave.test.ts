import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { MAPS, tileAt } from '../content/maps'
import type { GameState } from '../core/types'
import { createEnemy, createTower } from '../entities'
import { seedFromDateKey } from '../systems/rng'
import { createInitialState } from '../systems/waves'
import {
  SAVE_KEY,
  SAVE_VERSION,
  clearSavedRun,
  getSavedRunSummary,
  isSavedRunForDaily,
  loadAndRestoreRun,
  loadSavedRun,
  restoreSavedRun,
  saveRun,
} from './runSave'

class MemoryStorage {
  private data = new Map<string, string>()
  getItem(key: string): string | null {
    return this.data.get(key) ?? null
  }
  setItem(key: string, value: string): void {
    this.data.set(key, value)
  }
  removeItem(key: string): void {
    this.data.delete(key)
  }
  clear(): void {
    this.data.clear()
  }
}

const original = globalThis.localStorage

beforeEach(() => {
  const store = new MemoryStorage()
  Object.defineProperty(globalThis, 'localStorage', { value: store, configurable: true })
})

afterEach(() => {
  if (original === undefined) Reflect.deleteProperty(globalThis, 'localStorage')
  else Object.defineProperty(globalThis, 'localStorage', { value: original, configurable: true })
})

/** First build tile that is not on the active route (optionally restricted by column). */
function pickBuildCell(
  state: GameState,
  map: NonNullable<(typeof MAPS)[string]>,
  colFilter: (col: number) => boolean = () => true,
): { col: number; row: number } {
  const onRoute = new Set(state.routeCells.map((c) => `${c.col},${c.row}`))
  for (let row = 0; row < map.rows; row++) {
    for (let col = 0; col < map.cols; col++) {
      if (colFilter(col) && tileAt(map, col, row) === 'build' && !onRoute.has(`${col},${row}`)) return { col, row }
    }
  }
  throw new Error('no free build cell')
}

function classicWithTower(): { state: GameState; map: NonNullable<(typeof MAPS)[string]> } {
  const map = MAPS.openYard!
  const state = createInitialState('classic', map.id, map, 'normal')
  const cell = pickBuildCell(state, map)
  state.towers.push(createTower(state, 'basic', cell.col, cell.row, map))
  state.gold = 245
  state.wave = 2
  state.wavesCompleted = 2
  state.score = 1340
  state.lives = 18
  state.cleanWaves = 2
  state.maxKillStreak = 4
  return { state, map }
}

describe('run save and restore', () => {
  it('saves at build phase and restores towers, gold, wave and score', () => {
    const { state, map } = classicWithTower()
    expect(saveRun(state)).toBe(true)
    const summary = getSavedRunSummary()
    expect(summary).not.toBeNull()
    expect(summary).toMatchObject({
      mode: 'classic',
      difficulty: 'normal',
      mapId: 'openYard',
      wave: 2,
      score: 1340,
    })
    const restored = loadAndRestoreRun()
    expect(restored).not.toBeNull()
    expect(restored!.map.id).toBe(map.id)
    expect(restored!.state.phase).toBe('betweenWaves')
    expect(restored!.state.gold).toBe(245)
    expect(restored!.state.wave).toBe(2)
    expect(restored!.state.score).toBe(1340)
    expect(restored!.state.lives).toBe(18)
    expect(restored!.state.towers).toHaveLength(1)
    expect(restored!.state.towers[0]).toMatchObject({ type: 'basic', col: state.towers[0]!.col, row: state.towers[0]!.row })
    expect(restored!.state.routeCells.length).toBeGreaterThan(1)
    expect(restored!.state.tutorialDismissed).toBe(state.tutorialDismissed)
  })

  it('scrubs hover and pause flags and refuses to save finished runs', () => {
    const { state } = classicWithTower()
    state.paused = true
    state.settingsOpen = true
    state.hoverCol = 4
    state.hoverRow = 5
    state.selectedTowerId = state.towers[0]!.id
    saveRun(state)
    const restored = loadAndRestoreRun()!
    expect(restored.state.paused).toBe(false)
    expect(restored.state.settingsOpen).toBe(false)
    expect(restored.state.hoverCol).toBe(-1)
    expect(restored.state.hoverRow).toBe(-1)
    expect(restored.state.selectedTowerId).toBe(state.towers[0]!.id)
    state.phase = 'lost'
    expect(saveRun(state)).toBe(false)
  })

  it('round-trips a mid-wave save with enemies, queue and Daily seed', () => {
    const map = MAPS.openYard!
    const meta = { date: '2026-10-24', seed: seedFromDateKey('2026-10-24') }
    const state = createInitialState('classic', map.id, map, 'normal', meta)
    state.phase = 'playing'
    state.waveActive = true
    state.wave = 1
    state.elapsed = 12.5
    state.spawnQueue = [{ enemy: 'grunt', at: 13.2 }]
    state.enemies.push(createEnemy(state, 'grunt', map, 2, 'classic', false))
    state.rngState = 987654321
    expect(saveRun(state)).toBe(true)
    const restored = loadAndRestoreRun()!
    expect(restored.daily).toEqual(meta)
    expect(restored.state.daily).toEqual(meta)
    expect(restored.state.rngState).toBe(987654321)
    expect(restored.state.phase).toBe('playing')
    expect(restored.state.waveActive).toBe(true)
    expect(restored.state.spawnQueue).toEqual([{ enemy: 'grunt', at: 13.2 }])
    expect(restored.state.enemies).toHaveLength(1)
    expect(restored.state.enemies[0]!.type).toBe('grunt')
    expect(restored.state.enemies[0]!.waypoints.length).toBeGreaterThan(1)
    expect(isSavedRunForDaily('2026-10-24')).toBe(true)
    expect(isSavedRunForDaily('2026-10-25')).toBe(false)
  })

  it('discards old, future and malformed saves without throwing', () => {
    const { state } = classicWithTower()
    const good = { version: SAVE_VERSION, savedAt: 1, state }
    localStorage.setItem(SAVE_KEY, JSON.stringify({ ...good, version: 0 }))
    expect(loadSavedRun()).toBeNull()
    expect(localStorage.getItem(SAVE_KEY)).toBeNull()
    localStorage.setItem(SAVE_KEY, JSON.stringify({ ...good, version: 99 }))
    expect(loadSavedRun()).toBeNull()
    localStorage.setItem(SAVE_KEY, '{ not valid json')
    expect(loadSavedRun()).toBeNull()
    localStorage.setItem(SAVE_KEY, JSON.stringify({ version: SAVE_VERSION, savedAt: 1, state: 'nope' }))
    expect(loadSavedRun()).toBeNull()
    localStorage.setItem(SAVE_KEY, JSON.stringify({ version: SAVE_VERSION, savedAt: 1, state: { ...state, mapId: 'unknownMap' } }))
    expect(restoreSavedRun(loadSavedRun())).toBeNull()
    // Missing newer optional fields still restore with fresh defaults.
    const partial = { ...state } as Partial<GameState>
    delete partial.daily
    delete partial.rngState
    localStorage.setItem(SAVE_KEY, JSON.stringify({ version: SAVE_VERSION, savedAt: 1, state: partial }))
    const restored = restoreSavedRun(loadSavedRun())
    expect(restored).not.toBeNull()
    expect(restored!.state.rngState).toBe(0)
    expect(restored!.state.phase).toBe('betweenWaves')
    expect(restored!.state.gold).toBe(245)
    expect(restored!.state.towers).toHaveLength(1)
  })

  it('filters invalid towers and rejects saves with impossible state', () => {
    const { state } = classicWithTower()
    const map = MAPS.openYard!
    const badTile = (() => {
      for (let row = 0; row < map.rows; row++) {
        for (let col = 0; col < map.cols; col++) if (tileAt(map, col, row) !== 'build') return { col, row }
      }
      return { col: 0, row: 0 }
    })()
    const corrupted = {
      ...state,
      towers: [...state.towers, { ...state.towers[0]!, id: 999, col: badTile.col, row: badTile.row, type: 'basic' }],
    }
    saveRun(corrupted as GameState)
    const restored = loadAndRestoreRun()
    expect(restored).not.toBeNull()
    expect(restored!.state.towers).toHaveLength(1)

    const negativeGold = { ...state, gold: -50 }
    saveRun(negativeGold as GameState)
    expect(loadAndRestoreRun()).toBeNull()
    clearSavedRun()
    expect(getSavedRunSummary()).toBeNull()
  })

  it('round-trips a CTF bout with player and AI towers plus a carried flag', () => {
    const map = MAPS.flagField!
    const state = createInitialState('ctf', map.id, map, 'normal')
    state.phase = 'playing'
    state.waveActive = true
    state.wave = 2
    const playerCell = pickBuildCell(state, map, (col) => col < 10)
    const aiCell = pickBuildCell(state, map, (col) => col >= 10)
    state.towers.push(createTower(state, 'basic', playerCell.col, playerCell.row, map, 'player'))
    state.towers.push(createTower(state, 'slow', aiCell.col, aiCell.row, map, 'ai'))
    const carrier = createEnemy(state, 'grunt', map, 1, 'ctf', false, { x: 210, y: 210 }, 'ai')
    carrier.carryingFlag = true
    state.enemies.push(carrier)
    state.flags = [
      { home: 'player', status: 'carried', carrierId: carrier.id, x: 210, y: 210, returnTimer: 0 },
      { home: 'ai', status: 'home', carrierId: null, x: 630, y: 210, returnTimer: 0 },
    ]
    state.aiGold = 137
    state.aiLives = 9
    state.playerCaptures = 1
    state.aiCaptures = 2
    expect(saveRun(state)).toBe(true)
    const restored = loadAndRestoreRun()!
    expect(restored.state.mode).toBe('ctf')
    expect(restored.state.phase).toBe('playing')
    expect(restored.state.waveActive).toBe(true)
    expect(restored.state.towers.map((t) => t.owner).sort()).toEqual(['ai', 'player'])
    expect(restored.state.towers.find((t) => t.owner === 'ai')!.type).toBe('slow')
    expect(restored.state.aiGold).toBe(137)
    expect(restored.state.aiLives).toBe(9)
    expect(restored.state.playerCaptures).toBe(1)
    expect(restored.state.aiCaptures).toBe(2)
    expect(restored.state.flags).toHaveLength(2)
    const carried = restored.state.flags.find((f) => f.home === 'player')!
    expect(carried.status).toBe('carried')
    expect(carried.carrierId).toBe(restored.state.enemies[0]!.id)
    expect(restored.state.enemies[0]!.carryingFlag).toBe(true)
    expect(restored.state.enemies[0]!.waypoints.length).toBeGreaterThan(1)
  })

  it('rejects prototype-key IDs and impossible map IDs from corrupt saves', () => {
    const { state, map } = classicWithTower()
    const extra = pickBuildCell(state, map)
    const evil = {
      ...state,
      towers: [
        { ...state.towers[0]!, id: 7, type: 'constructor' },
        { ...state.towers[0]!, id: 8, col: extra.col, row: extra.row, type: 'toString' },
      ],
      unlockedTowers: ['constructor', 'toString'],
      selectedTower: 'constructor',
      selectedTroop: 'toString',
      spawnQueue: [{ enemy: 'toString', at: 5 }],
      upgradeChoiceTowerId: 7,
      selectedTowerId: 8,
      daily: { date: '2026-99-99', seed: 5 },
      rngState: 5,
    }
    localStorage.setItem(SAVE_KEY, JSON.stringify({ version: SAVE_VERSION, savedAt: 1, state: evil }))
    const restored = loadAndRestoreRun()
    expect(restored).not.toBeNull()
    expect(restored!.state.towers).toEqual([])
    expect(restored!.state.unlockedTowers).toContain('basic')
    expect(restored!.state.unlockedTowers).not.toContain('constructor')
    expect(restored!.state.selectedTower).toBe('basic')
    expect(restored!.state.selectedTroop).not.toBe('toString')
    expect(restored!.state.spawnQueue).toEqual([])
    expect(restored!.state.selectedTowerId).toBeNull()
    expect(restored!.state.upgradeChoiceTowerId).toBeNull()
    // A save with an impossible Daily date still restores safely as a non-daily run.
    expect(restored!.daily).toBeUndefined()
    expect(restored!.state.daily).toBeUndefined()
    expect(restored!.state.rngState).toBe(0)

    // Prototype keys never resolve as maps; the invalid save is dropped on menu summary.
    localStorage.setItem(SAVE_KEY, JSON.stringify({ version: SAVE_VERSION, savedAt: 1, state: { ...state, mapId: 'constructor' } }))
    expect(loadAndRestoreRun()).toBeNull()
    expect(getSavedRunSummary()).toBeNull()
    expect(localStorage.getItem(SAVE_KEY)).toBeNull()
  })

  it('never throws when storage throws', () => {
    const { state } = classicWithTower()
    Object.defineProperty(globalThis, 'localStorage', {
      value: {
        getItem() {
          throw new Error('blocked')
        },
        setItem() {
          throw new Error('blocked')
        },
        removeItem() {
          throw new Error('blocked')
        },
      },
      configurable: true,
    })
    expect(saveRun(state)).toBe(false)
    expect(loadSavedRun()).toBeNull()
    expect(getSavedRunSummary()).toBeNull()
    expect(() => clearSavedRun()).not.toThrow()
  })
})
