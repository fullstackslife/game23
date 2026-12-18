import { describe, expect, it } from 'vitest'
import { MAPS } from '../content/maps'
import { CTF_CAPTURES_TO_WIN, CTF_PICKUP_RADIUS } from '../content/ctf'
import { createInitialState, queueWave } from './waves'
import { MODES } from '../content/modes'
import { createFlags, updateCtf } from './ctf'
import { createEnemy } from '../entities'
import { findSpawnExit, tileCenter } from './pathfind'
import { beginDuelBout } from './duel'

const yard = MAPS.openYard!
const flagField = MAPS.flagField!
const duelArena = MAPS.duelArena!

describe('waves and boss transitions', () => {
  it('queueWave clears the undo stack and starts combat', () => {
    const state = createInitialState('classic', yard.id, yard)
    state.selectedTower = 'basic'
    // seed undo stack
    state.placeUndoStack = [99]
    const ok = queueWave(state, MODES.classic)
    expect(ok).toBe(true)
    expect(state.waveActive).toBe(true)
    expect(state.placeUndoStack).toEqual([])
    expect(state.spawnQueue.length).toBeGreaterThan(0)
  })
})

describe('Duel & CTF rules', () => {
  it('creates CTF flags at both bases with first-to-N win target', () => {
    const state = createInitialState('ctf', flagField.id, flagField)
    expect(state.flags).toHaveLength(2)
    expect(state.capturesToWin).toBe(CTF_CAPTURES_TO_WIN)
    expect(state.flags.every((f) => f.status === 'home')).toBe(true)
  })

  it('scores a capture when a carrier reaches home', () => {
    const state = createInitialState('ctf', flagField.id, flagField)
    beginDuelBout(state)
    const ends = findSpawnExit(flagField)!
    const home = tileCenter(flagField, ends.spawn.col, ends.spawn.row)
    const carrier = createEnemy(state, 'runner', flagField, 1, 'ctf', false, home, 'player')
    carrier.carryingFlag = true
    state.enemies.push(carrier)
    const aiFlag = state.flags.find((f) => f.home === 'ai')!
    aiFlag.status = 'carried'
    aiFlag.carrierId = carrier.id
    aiFlag.x = carrier.x
    aiFlag.y = carrier.y

    updateCtf(state, flagField, 0.05)
    expect(state.playerCaptures).toBe(1)
    expect(state.flags.every((f) => f.status === 'home')).toBe(true)
  })

  it('awards both captures when both carriers score the same frame', () => {
    const state = createInitialState('ctf', flagField.id, flagField)
    beginDuelBout(state)
    const ends = findSpawnExit(flagField)!
    const playerHome = tileCenter(flagField, ends.spawn.col, ends.spawn.row)
    const aiHome = tileCenter(flagField, ends.exit.col, ends.exit.row)

    const pCarrier = createEnemy(state, 'runner', flagField, 1, 'ctf', false, playerHome, 'player')
    pCarrier.carryingFlag = true
    const aCarrier = createEnemy(state, 'runner', flagField, 1, 'ctf', false, aiHome, 'ai')
    aCarrier.carryingFlag = true
    state.enemies.push(pCarrier, aCarrier)

    const aiFlag = state.flags.find((f) => f.home === 'ai')!
    const playerFlag = state.flags.find((f) => f.home === 'player')!
    aiFlag.status = 'carried'
    aiFlag.carrierId = pCarrier.id
    playerFlag.status = 'carried'
    playerFlag.carrierId = aCarrier.id

    updateCtf(state, flagField, 0.05)
    expect(state.playerCaptures).toBe(1)
    expect(state.aiCaptures).toBe(1)
  })

  it('pickup radius is finite and duel bout leaves build phase active', () => {
    expect(CTF_PICKUP_RADIUS).toBeGreaterThan(10)
    const state = createInitialState('duel', duelArena.id, duelArena)
    beginDuelBout(state)
    expect(state.phase).toBe('playing')
    expect(createFlags(duelArena)).toHaveLength(2)
  })
})
