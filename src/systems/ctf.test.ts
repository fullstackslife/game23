import { describe, expect, it } from 'vitest'
import {
  CTF_CAPTURES_TO_WIN,
  CTF_CAPTURE_SCORE,
  CTF_DROP_RETURN_SECONDS,
  CTF_PICKUP_RADIUS,
} from '../content/ctf'
import { MAPS } from '../content/maps'
import type { EnemyInstance, GameState, SideId } from '../core/types'
import { createEnemy } from '../entities'
import { beginDuelBout } from './duel'
import { findSpawnExit, tileCenter } from './pathfind'
import { createInitialState } from './waves'
import {
  createFlags,
  ctfCapturesLabel,
  dropFlagFromEnemy,
  sideCarryingEnemyFlag,
  updateCtf,
} from './ctf'

const flagField = MAPS.flagField!
const ends = findSpawnExit(flagField)!
const playerHome = tileCenter(flagField, ends.spawn.col, ends.spawn.row)
const aiHome = tileCenter(flagField, ends.exit.col, ends.exit.row)

function startCtf(): GameState {
  const state = createInitialState('ctf', flagField.id, flagField)
  beginDuelBout(state)
  return state
}

function spawnTroop(
  state: GameState,
  owner: SideId,
  at: { x: number; y: number },
  carrying = false,
): EnemyInstance {
  const troop = createEnemy(state, 'runner', flagField, 1, 'ctf', false, at, owner)
  troop.carryingFlag = carrying
  state.enemies.push(troop)
  return troop
}

function setCarried(state: GameState, home: SideId, carrier: EnemyInstance) {
  const flag = state.flags.find((f) => f.home === home)!
  flag.status = 'carried'
  flag.carrierId = carrier.id
  flag.x = carrier.x
  flag.y = carrier.y
  flag.returnTimer = 0
  return flag
}

describe('CTF flag rules', () => {
  it('puts both flags at base centers and uses the content capture target', () => {
    const created = createFlags(flagField)
    const playerFlag = created.find((f) => f.home === 'player')!
    const aiFlag = created.find((f) => f.home === 'ai')!

    expect(created).toHaveLength(2)
    expect(CTF_CAPTURES_TO_WIN).toBe(3)
    expect(playerFlag).toMatchObject({
      status: 'home',
      carrierId: null,
      x: playerHome.x,
      y: playerHome.y,
      returnTimer: 0,
    })
    expect(aiFlag).toMatchObject({
      status: 'home',
      carrierId: null,
      x: aiHome.x,
      y: aiHome.y,
      returnTimer: 0,
    })

    const state = startCtf()
    expect(state.capturesToWin).toBe(CTF_CAPTURES_TO_WIN)
    expect(ctfCapturesLabel(state, 'player')).toBe('0/3')
    expect(ctfCapturesLabel(state, 'ai')).toBe('0/3')
    expect(sideCarryingEnemyFlag(state, 'player')).toBe(false)
    expect(sideCarryingEnemyFlag(state, 'ai')).toBe(false)
  })

  it('only picks up a flag inside CTF_PICKUP_RADIUS and sends the carrier home', () => {
    const state = startCtf()
    const aiFlag = state.flags.find((f) => f.home === 'ai')!

    const far = spawnTroop(state, 'player', {
      x: aiHome.x - (CTF_PICKUP_RADIUS + 1),
      y: aiHome.y,
    })
    updateCtf(state, flagField, 0.05)
    expect(aiFlag.status).toBe('home')
    expect(far.carryingFlag).toBe(false)

    const near = spawnTroop(state, 'player', {
      x: aiHome.x - (CTF_PICKUP_RADIUS - 1),
      y: aiHome.y,
    })
    updateCtf(state, flagField, 0.05)
    expect(aiFlag.status).toBe('carried')
    expect(aiFlag.carrierId).toBe(near.id)
    expect(near.carryingFlag).toBe(true)
    expect(sideCarryingEnemyFlag(state, 'player')).toBe(true)
    expect(near.waypoints.length).toBeGreaterThanOrEqual(2)
    expect(near.waypoints.at(-1)).toEqual(playerHome)
  })

  it('auto-returns a dropped flag after CTF_DROP_RETURN_SECONDS', () => {
    const state = startCtf()
    const aiFlag = state.flags.find((f) => f.home === 'ai')!
    aiFlag.status = 'dropped'
    aiFlag.carrierId = null
    aiFlag.x = aiHome.x - 120
    aiFlag.y = aiHome.y
    aiFlag.returnTimer = CTF_DROP_RETURN_SECONDS

    updateCtf(state, flagField, CTF_DROP_RETURN_SECONDS - 0.01)
    expect(aiFlag.status).toBe('dropped')
    expect(aiFlag.x).toBe(aiHome.x - 120)

    updateCtf(state, flagField, 0.02)
    expect(aiFlag.status).toBe('home')
    expect(aiFlag.x).toBe(aiHome.x)
    expect(aiFlag.y).toBe(aiHome.y)
    expect(aiFlag.returnTimer).toBe(0)
  })

  it('lets a friendly troop return a dropped flag to its stand', () => {
    const state = startCtf()
    const aiFlag = state.flags.find((f) => f.home === 'ai')!
    aiFlag.status = 'dropped'
    aiFlag.carrierId = null
    aiFlag.x = aiHome.x - 100
    aiFlag.y = aiHome.y
    aiFlag.returnTimer = 4

    spawnTroop(state, 'ai', {
      x: aiFlag.x + CTF_PICKUP_RADIUS - 1,
      y: aiFlag.y,
    })
    updateCtf(state, flagField, 0.05)
    expect(aiFlag.status).toBe('home')
    expect(aiFlag.x).toBe(aiHome.x)
    expect(aiFlag.y).toBe(aiHome.y)
    expect(aiFlag.returnTimer).toBe(0)
  })

  it('dropFlagFromEnemy leaves the flag at the troop and clears carryingFlag', () => {
    const state = startCtf()
    const carrier = spawnTroop(state, 'player', { x: 300, y: 300 }, true)
    const aiFlag = setCarried(state, 'ai', carrier)

    dropFlagFromEnemy(state, flagField, carrier.id)
    expect(aiFlag.status).toBe('dropped')
    expect(aiFlag.carrierId).toBeNull()
    expect(aiFlag.x).toBe(carrier.x)
    expect(aiFlag.y).toBe(carrier.y)
    expect(aiFlag.returnTimer).toBe(CTF_DROP_RETURN_SECONDS)
    expect(carrier.carryingFlag).toBe(false)
  })

  it('awards CTF_CAPTURE_SCORE per player capture, resets flags, and wins at 3', () => {
    const state = startCtf()
    state.score = 0

    for (let i = 1; i <= CTF_CAPTURES_TO_WIN; i++) {
      const carrier = spawnTroop(state, 'player', playerHome, true)
      const aiFlag = setCarried(state, 'ai', carrier)

      updateCtf(state, flagField, 0.05)
      expect(state.playerCaptures).toBe(i)
      expect(state.score).toBe(i * CTF_CAPTURE_SCORE)
      expect(aiFlag.status).toBe('home')
      expect(aiFlag.x).toBe(aiHome.x)
      expect(state.flags.every((f) => f.status === 'home')).toBe(true)
      expect(carrier.hp).toBe(0)
      expect(carrier.carryingFlag).toBe(false)

      if (i === CTF_CAPTURES_TO_WIN - 1) {
        expect(state.phase).toBe('playing')
        expect(state.placementToast).toContain('Match point')
      }
    }

    expect(state.phase).toBe('won')
    expect(state.playerCaptures).toBe(CTF_CAPTURES_TO_WIN)
    expect(ctfCapturesLabel(state, 'player')).toBe('3/3')
  })

  it('credits AI captures without adding to the player score', () => {
    const state = startCtf()
    const scoreBefore = state.score
    const carrier = spawnTroop(state, 'ai', aiHome, true)
    const playerFlag = setCarried(state, 'player', carrier)

    updateCtf(state, flagField, 0.05)
    expect(state.aiCaptures).toBe(1)
    expect(state.score).toBe(scoreBefore)
    expect(playerFlag.status).toBe('home')
    expect(playerFlag.x).toBe(playerHome.x)
    expect(playerFlag.y).toBe(playerHome.y)
    expect(ctfCapturesLabel(state, 'ai')).toBe('1/3')
  })
})
