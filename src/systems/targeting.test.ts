import { describe, expect, it } from 'vitest'
import { MAPS } from '../content/maps'
import { createEnemy, createTower } from '../entities'
import type { EnemyId, EnemyInstance, GameState, MapDef } from '../core/types'
import { findSpawnExit, tileCenter } from './pathfind'
import { sortEnemiesByPriority, sortTowerTargetsByPriority, cycleTowerPriority } from './targeting'
import { createInitialState } from './waves'
import { updateCombat } from './combat'

function spawnAt(
  state: GameState,
  map: MapDef,
  type: EnemyId,
  x: number,
  y: number,
  hp: number,
  owner: 'player' | 'ai' = 'ai',
): EnemyInstance {
  const e = createEnemy(state, type, map, 1, state.mode, false, { x, y }, owner)
  e.hp = hp
  e.maxHp = Math.max(e.maxHp, hp)
  state.enemies.push(e)
  return e
}

describe('tower target priority', () => {
  it('orders enemies by First, Last, Strongest, Closest and Air-first', () => {
    const map = MAPS.openYard!
    const state = createInitialState('classic', map.id, map)
    const path = state.routePath
    const end = path[path.length - 1]!
    const mid = path[Math.floor(path.length * 0.5)]!
    const tower = createTower(
      state,
      'basic',
      Math.floor(mid.x / map.tileSize),
      Math.floor(mid.y / map.tileSize),
      map,
      'player',
    )
    state.towers.push(tower)

    const last = spawnAt(state, map, 'grunt', path[0]!.x, path[0]!.y, 50)
    const first = spawnAt(state, map, 'grunt', end.x, end.y, 40)
    const strongest = spawnAt(
      state,
      map,
      'tank',
      path[Math.floor(path.length * 0.65)]!.x,
      path[Math.floor(path.length * 0.65)]!.y,
      300,
    )
    const closest = spawnAt(state, map, 'grunt', tower.x + 2, tower.y, 20)
    const flyer = spawnAt(
      state,
      map,
      'flyer',
      path[Math.floor(path.length * 0.4)]!.x,
      path[Math.floor(path.length * 0.4)]!.y,
      35,
    )
    const all = [last, first, strongest, closest, flyer]

    tower.priority = 'first'
    expect(sortEnemiesByPriority(state, map, all, tower, 9999)[0]!.id).toBe(first.id)
    tower.priority = 'last'
    expect(sortEnemiesByPriority(state, map, all, tower, 9999)[0]!.id).toBe(last.id)
    tower.priority = 'strongest'
    expect(sortEnemiesByPriority(state, map, all, tower, 9999)[0]!.id).toBe(strongest.id)
    tower.priority = 'closest'
    expect(sortEnemiesByPriority(state, map, all, tower, 9999)[0]!.id).toBe(closest.id)
    tower.priority = 'air'
    expect(sortEnemiesByPriority(state, map, all, tower, 9999)[0]!.id).toBe(flyer.id)

    // Range filter still applies and dead enemies are ignored.
    expect(sortEnemiesByPriority(state, map, all, tower, 5).map((e) => e.id)).toContain(closest.id)
    closest.hp = -1
    tower.priority = 'closest'
    expect(sortEnemiesByPriority(state, map, all, tower, 9999)[0]!.id).not.toBe(closest.id)
  })

  it('uses goal progress for Duel troops: First is closest to the base it attacks', () => {
    const map = MAPS.duelArena!
    const state = createInitialState('duel', map.id, map)
    const ends = findSpawnExit(map)!
    const nearGoal = tileCenter(map, ends.spawn.col + 1, ends.spawn.row)
    const farFromGoal = tileCenter(map, ends.spawn.col + 8, ends.spawn.row)
    const tower = createTower(state, 'basic', 3, 1, map, 'player')
    state.towers.push(tower)
    const near = spawnAt(state, map, 'grunt', nearGoal.x, nearGoal.y, 100, 'ai')
    const far = spawnAt(state, map, 'grunt', farFromGoal.x, farFromGoal.y, 100, 'ai')

    tower.priority = 'first'
    expect(sortEnemiesByPriority(state, map, [far, near], tower, 9999)[0]!.id).toBe(near.id)
    tower.priority = 'last'
    expect(sortEnemiesByPriority(state, map, [near, far], tower, 9999)[0]!.id).toBe(far.id)
  })

  it('orders hostile structures by the same priority and cycles tower priority', () => {
    const map = MAPS.duelArena!
    const state = createInitialState('duel', map.id, map)
    const tower = createTower(state, 'basic', 6, 2, map, 'player')
    state.towers.push(tower)
    const near = createTower(state, 'basic', 11, 2, map, 'ai')
    const far = createTower(state, 'basic', 16, 2, map, 'ai')
    near.hp = near.maxHp
    far.hp = far.maxHp
    const targets = [far, near]

    tower.priority = 'first'
    expect(sortTowerTargetsByPriority(tower, targets)[0]!.id).toBe(near.id)
    tower.priority = 'last'
    expect(sortTowerTargetsByPriority(tower, targets)[0]!.id).toBe(far.id)
    tower.priority = 'strongest'
    expect(sortTowerTargetsByPriority(tower, targets)[0]!.id).toBe(near.id)
    tower.priority = 'closest'
    expect(sortTowerTargetsByPriority(tower, targets)[0]!.id).toBe(near.id)

    tower.priority = 'first'
    expect(cycleTowerPriority(state, tower.id)).toBe('last')
    expect(cycleTowerPriority(state, tower.id)).toBe('strongest')
    expect(cycleTowerPriority(state, tower.id)).toBe('closest')
    expect(cycleTowerPriority(state, tower.id)).toBe('air')
    expect(cycleTowerPriority(state, tower.id)).toBe('first')

    const support = createTower(state, 'support', 5, 2, map, 'player')
    state.towers.push(support)
    expect(cycleTowerPriority(state, support.id)).toBeNull()

    const aiTower = createTower(state, 'basic', 12, 2, map, 'ai')
    state.towers.push(aiTower)
    expect(cycleTowerPriority(state, aiTower.id)).toBeNull()

    // AI keeps its original siege targeting: lowest HP fraction first.
    const lowHpFar = createTower(state, 'basic', 1, 3, map, 'player')
    const highHpNear = createTower(state, 'basic', 7, 3, map, 'player')
    lowHpFar.hp = 5
    highHpNear.hp = highHpNear.maxHp
    expect(sortTowerTargetsByPriority(aiTower, [highHpNear, lowHpFar])[0]!.id).toBe(lowHpFar.id)
  })

  it('combat projectiles and lasers use the selected priority', () => {
    const map = MAPS.openYard!
    const state = createInitialState('classic', map.id, map)
    state.phase = 'playing'
    state.waveActive = true
    const path = state.routePath
    const start = path[0]!
    const col = Math.floor(start.x / map.tileSize)
    const row = Math.floor(start.y / map.tileSize)
    // Keep the near target off the tower's center so its projectile stays alive for inspection.
    const near = spawnAt(state, map, 'grunt', start.x + 30, start.y, 500)
    const further = path[Math.min(2, path.length - 1)]!
    const far = spawnAt(state, map, 'grunt', further.x, further.y, 500)

    const tower = createTower(state, 'basic', col, row, map, 'player')
    state.towers.push(tower)
    tower.priority = 'first'
    updateCombat(state, map, 0.01)
    expect(state.projectiles[0]?.targetId).toBe(far.id)

    state.projectiles = []
    tower.cooldown = 0
    tower.priority = 'last'
    updateCombat(state, map, 0.01)
    expect(state.projectiles[0]?.targetId).toBe(near.id)

    state.projectiles = []
    state.towers = []
    const laser = createTower(state, 'laser', col, row, map, 'player')
    laser.priority = 'last'
    state.towers.push(laser)
    updateCombat(state, map, 0.01)
    expect(laser.laserTargetId).toBe(near.id)
  })
})

