import { describe, expect, it } from 'vitest'
import { canTargetEnemy, damageMultiplier, resolveDamage } from './damage'
import { towerStats, TOWERS } from '../content/towers'

describe('combat damage types & targeting', () => {
  it('Flame melts Wagons and Flak melts Flyers', () => {
    expect(damageMultiplier('wagon', 'fire')).toBeGreaterThan(1.2)
    expect(damageMultiplier('flyer', 'flak')).toBeGreaterThan(1.5)
    expect(damageMultiplier('hauler', 'explosive')).toBeGreaterThan(1.2)
    expect(damageMultiplier('armored', 'energy')).toBeGreaterThan(1.2)
  })

  it('bullet resists on Wagon / Hauler / Armored feel decisive', () => {
    expect(damageMultiplier('wagon', 'bullet')).toBeLessThan(0.6)
    expect(damageMultiplier('hauler', 'bullet')).toBeLessThan(0.75)
    expect(damageMultiplier('armored', 'bullet')).toBeLessThan(0.75)
  })

  it('resolveDamage applies the resistance table', () => {
    const raw = 100
    expect(resolveDamage(raw, 'wagon', 'fire')).toBeGreaterThan(raw)
    expect(resolveDamage(raw, 'wagon', 'bullet')).toBeLessThan(raw)
  })

  it('ground-only and air-only targeting gates correctly', () => {
    expect(canTargetEnemy('ground', false)).toBe(true)
    expect(canTargetEnemy('ground', true)).toBe(false)
    expect(canTargetEnemy('air', true)).toBe(true)
    expect(canTargetEnemy('air', false)).toBe(false)
    expect(canTargetEnemy('any', true)).toBe(true)
    expect(canTargetEnemy(undefined, true)).toBe(true)
  })

  it('Flame is ground-only and Flak is air-only', () => {
    expect(TOWERS.flame.targeting).toBe('ground')
    expect(TOWERS.flak.targeting).toBe('air')
  })
})

describe('upgrade path distinctness', () => {
  it('Path A vs Path B change different stats for Basic', () => {
    const a = towerStats(TOWERS.basic, 2, 'a')
    const b = towerStats(TOWERS.basic, 2, 'b')
    expect(a.fireRate).toBeGreaterThan(b.fireRate)
    expect(b.damage).toBeGreaterThan(a.damage)
    expect(a.pathLabel).toBe('Rapid')
    expect(b.pathLabel).toBe('Heavy')
  })

  it('Support level 3 actually boosts buff multipliers', () => {
    const l2 = towerStats(TOWERS.support, 2, 'a')
    const l3 = towerStats(TOWERS.support, 3, 'a')
    expect(l3.buffDamageMul).toBeGreaterThan(l2.buffDamageMul)

    const over2 = towerStats(TOWERS.support, 2, 'b')
    const over3 = towerStats(TOWERS.support, 3, 'b')
    expect(over3.buffFireRateMul).toBeGreaterThan(over2.buffFireRateMul)
  })

  it('Sniper Pierce vs Crit fork is distinct', () => {
    const pierce = towerStats(TOWERS.sniper, 2, 'a')
    const crit = towerStats(TOWERS.sniper, 2, 'b')
    expect(pierce.pierce).toBe(true)
    expect(crit.pierce).toBe(false)
    expect(crit.critChance).toBeGreaterThan(0)
  })
})
