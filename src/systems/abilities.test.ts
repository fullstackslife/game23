import { describe, expect, it } from 'vitest'
import {
  ABILITY_BY_ID,
  FROST_RADIUS,
  RALLY_DURATION,
  RALLY_FIRE_RATE_MUL,
  STRIKE_RADIUS,
} from '../content/abilities'
import { MAPS } from '../content/maps'
import { TOWERS, towerStats } from '../content/towers'
import { createEnemy, createTower } from '../entities'
import type { GameState, MapDef } from '../core/types'
import { castAbility, updateAbilities } from './abilities'
import { abilityBarRects, hitTestAbilityBar } from '../ui/abilityBar'
import { updateCombat } from './combat'
import { createInitialState } from './waves'

function activeState(map: MapDef, mode: GameState['mode'] = 'classic'): GameState {
  const state = createInitialState(mode, map.id, map)
  state.phase = 'playing'
  state.waveActive = true
  state.elapsed = 10
  state.gold = 500
  return state
}

describe('active DEFEND abilities', () => {
  it('Rally boosts fire rate, starts a cooldown, and is blocked during BUILD', () => {
    const map = MAPS.openYard!
    const build = createInitialState('classic', map.id, map)
    expect(castAbility(build, map, 'rally')).toBe(false)
    expect(build.abilityCooldowns.rally).toBe(0)

    const state = activeState(map)
    const tower = createTower(state, 'basic', 10, 7, map, 'player')
    state.towers.push(tower)
    const enemy = createEnemy(state, 'grunt', map, 1, 'classic', false, {
      x: tower.x + 12,
      y: tower.y,
    })
    state.enemies.push(enemy)

    expect(castAbility(state, map, 'rally')).toBe(true)
    expect(state.rallyUntil).toBe(state.elapsed + RALLY_DURATION)
    expect(state.abilityCooldowns.rally).toBe(ABILITY_BY_ID.rally.cooldown)
    expect(castAbility(state, map, 'rally')).toBe(false)

    updateCombat(state, map, 0.01)
    const baseRate = towerStats(TOWERS.basic, 1, null).fireRate
    expect(tower.cooldown).toBeCloseTo(1 / (baseRate * RALLY_FIRE_RATE_MUL), 4)

    updateAbilities(state, 2)
    expect(state.abilityCooldowns.rally).toBe(ABILITY_BY_ID.rally.cooldown - 2)
  })

  it('Frost Field slows the cluster inside its area and fails cleanly with no targets', () => {
    const map = MAPS.openYard!
    const empty = activeState(map)
    expect(castAbility(empty, map, 'frost')).toBe(false)
    expect(empty.abilityCooldowns.frost).toBe(0)

    const state = activeState(map)
    const a = createEnemy(state, 'grunt', map, 1, 'classic', false, { x: 200, y: 200 })
    const b = createEnemy(state, 'fast', map, 1, 'classic', false, { x: 320, y: 220 })
    const far = createEnemy(state, 'grunt', map, 1, 'classic', false, { x: 600, y: 300 })
    state.enemies.push(a, b, far)
    expect(castAbility(state, map, 'frost')).toBe(true)
    expect(a.slowFactor).toBeLessThan(1)
    expect(b.slowFactor).toBeLessThan(1)
    expect(a.slowUntil).toBeGreaterThanOrEqual(state.elapsed + 3.9)
    expect(b.slowUntil).toBeGreaterThanOrEqual(state.elapsed + 3.9)
    expect(far.slowUntil).toBeLessThanOrEqual(state.elapsed)
    expect(state.abilityFx.at(-1)?.radius).toBe(FROST_RADIUS)
    expect(castAbility(state, map, 'frost')).toBe(false)
  })

  it('Artillery Strike hits the best cluster and leaves distant enemies alone', () => {
    const map = MAPS.openYard!
    const state = activeState(map)
    const nearA = createEnemy(state, 'grunt', map, 1, 'classic', false, { x: 300, y: 300 })
    const nearB = createEnemy(state, 'grunt', map, 1, 'classic', false, {
      x: 300 + STRIKE_RADIUS - 10,
      y: 300,
    })
    const far = createEnemy(state, 'grunt', map, 1, 'classic', false, { x: 620, y: 300 })
    for (const e of [nearA, nearB, far]) {
      e.hp = 500
      e.maxHp = 500
    }
    state.enemies.push(nearA, nearB, far)

    expect(castAbility(state, map, 'strike')).toBe(true)
    expect(nearA.hp).toBeLessThan(500)
    expect(nearB.hp).toBeLessThan(500)
    expect(far.hp).toBe(500)
    expect(state.abilityCooldowns.strike).toBe(ABILITY_BY_ID.strike.cooldown)
    expect(castAbility(state, map, 'strike')).toBe(false)
  })

  it('versus abilities only affect hostile troops, and pause blocks casting', () => {
    const map = MAPS.flagField!
    const state = activeState(map, 'ctf')
    const mine = createEnemy(state, 'grunt', map, 1, 'ctf', false, { x: 250, y: 250 }, 'player')
    const theirs = createEnemy(state, 'grunt', map, 1, 'ctf', false, { x: 350, y: 250 }, 'ai')
    state.enemies.push(mine, theirs)
    expect(castAbility(state, map, 'frost')).toBe(true)
    expect(mine.slowUntil).toBeLessThanOrEqual(state.elapsed)
    expect(theirs.slowFactor).toBeLessThan(1)

    state.paused = true
    state.abilityCooldowns.rally = 0
    expect(castAbility(state, map, 'rally')).toBe(false)
  })

  it('ability bar hit testing only accepts live gameplay', () => {
    const map = MAPS.openYard!
    const state = createInitialState('classic', map.id, map)
    const rects = abilityBarRects(map)
    const rally = rects[0]!
    const strike = rects[2]!
    const cx = rally.x + rally.w / 2
    const cy = rally.y + rally.h / 2
    const sx = strike.x + strike.w / 2
    expect(hitTestAbilityBar(cx, cy, map, state)).toBeNull()
    state.phase = 'playing'
    state.waveActive = true
    expect(hitTestAbilityBar(cx, cy, map, state)).toBe('rally')
    expect(hitTestAbilityBar(sx, cy, map, state)).toBe('strike')
  })
})
