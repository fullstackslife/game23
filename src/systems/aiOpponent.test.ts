import { describe, expect, it } from 'vitest'
import { MAPS } from '../content/maps'
import { createEnemy } from '../entities'
import { createInitialState } from './waves'
import { beginDuelBout, tryDispatchTroop } from './duel'
import { updateAiOpponent } from './aiOpponent'
import { updateDuelEconomy } from './duel'
import { updatePathing } from './pathing'
import { updateCtf } from './ctf'
import { tileCenter } from './pathfind'
import type { DifficultyId, GameState, MapDef, ModeId } from '../core/types'

const duel = MAPS.duelArena!
const flags = MAPS.flagField!

function startBout(mode: ModeId, map: MapDef, difficulty: DifficultyId): GameState {
  const state = createInitialState(mode, map.id, map, difficulty)
  beginDuelBout(state)
  state.aiThinkTimer = 0
  return state
}

function stepAi(state: GameState, map: MapDef, seconds: number): void {
  const dt = 0.2
  for (let t = 0; t < seconds; t += dt) {
    state.elapsed += dt
    updateDuelEconomy(state, dt)
    updateAiOpponent(state, map, dt)
    updatePathing(state, map, dt)
  }
}

describe('versus AI', () => {
  it('builds a maze on its own half and keeps gold non-negative', () => {
    const state = startBout('duel', duel, 'normal')
    stepAi(state, duel, 32)
    const aiTowers = state.towers.filter((t) => t.owner === 'ai')
    expect(aiTowers.length).toBeGreaterThanOrEqual(4)
    expect(state.routeTileCount).toBeGreaterThan(state.baselineRouteTiles)
    expect(aiTowers.every((t) => t.col >= 10)).toBe(true)
    expect(state.aiGold).toBeGreaterThanOrEqual(0)
    expect(state.routeTileCount).toBeGreaterThan(state.baselineRouteTiles)
  })

  it('sends troops in Duel instead of only turtling', () => {
    const state = startBout('duel', duel, 'normal')
    stepAi(state, duel, 22)
    const sent = state.enemies.filter((e) => e.owner === 'ai')
    expect(sent.length).toBeGreaterThan(0)
  })

  it('upgrades a covering tower once the wall is up', () => {
    const state = startBout('duel', duel, 'normal')
    state.aiGold = 900
    stepAi(state, duel, 28)
    expect(state.towers.some((t) => t.owner === 'ai' && t.level >= 2)).toBe(true)
  })

  it('answers flyers with Flak', () => {
    const state = startBout('duel', duel, 'normal')
    stepAi(state, duel, 6)
    const at = tileCenter(duel, 14, 4)
    const flyer = createEnemy(state, 'flyer', duel, 1, 'duel', false, at, 'player')
    state.enemies.push(flyer)
    state.aiGold = 400
    for (let i = 0; i < 8; i++) {
      flyer.x = at.x
      flyer.y = at.y
      flyer.hp = flyer.maxHp
      state.aiThinkTimer = 0
      updateAiOpponent(state, duel, 0.2)
    }
    expect(state.towers.some((t) => t.owner === 'ai' && t.type === 'flak')).toBe(true)
  })

  it('goes for the flag in Capture the Flag', () => {
    const state = startBout('ctf', flags, 'normal')
    let pickedUp = false
    const dt = 0.2
    for (let t = 0; t < 40; t += dt) {
      state.elapsed += dt
      updateDuelEconomy(state, dt)
      updateAiOpponent(state, flags, dt)
      updateCtf(state, flags, dt)
      updatePathing(state, flags, dt)
      const playerFlag = state.flags.find((f) => f.home === 'player')
      const carrier = playerFlag?.carrierId != null ? state.enemies.find((e) => e.id === playerFlag.carrierId) : null
      if (playerFlag?.status === 'carried' && carrier?.owner === 'ai') pickedUp = true
      if (state.aiCaptures > 0) pickedUp = true
    }
    expect(pickedUp).toBe(true)
  })

  it('still plays on Easy without upgrading immediately', () => {
    const state = startBout('duel', duel, 'easy')
    stepAi(state, duel, 12)
    expect(state.towers.filter((t) => t.owner === 'ai').length).toBeGreaterThan(0)
    expect(state.towers.filter((t) => t.owner === 'ai').every((t) => t.level === 1)).toBe(true)
  })

  it('does not dispatch before the bout starts', () => {
    const state = createInitialState('duel', duel.id, duel, 'normal')
    state.aiThinkTimer = 0
    stepAi(state, duel, 3)
    expect(state.enemies.filter((e) => e.owner === 'ai')).toHaveLength(0)
    expect(state.towers.some((t) => t.owner === 'ai')).toBe(true)
    expect(tryDispatchTroop(state, duel, 'ai', 'grunt')).toBe(false)
  })
})
