import { describe, expect, it } from 'vitest'
import { MAPS } from '../content/maps'
import { createInitialState } from './waves'
import { hashString, nextSeeded, rollChance, seedFromDateKey } from './rng'

describe('seeded daily rng', () => {
  it('hashes the same date to the same non-zero seed', () => {
    const a = seedFromDateKey('2026-10-24')
    const b = seedFromDateKey('2026-10-24')
    const c = seedFromDateKey('2026-10-25')
    expect(a).toBe(b)
    expect(a).not.toBe(0)
    expect(a).not.toBe(c)
    expect(hashString('abc')).toBe(hashString('abc'))
  })

  it('produces the same roll sequence from the same seed', () => {
    let s1 = seedFromDateKey('2026-10-24')
    let s2 = s1
    const seq1: number[] = []
    const seq2: number[] = []
    for (let i = 0; i < 20; i++) {
      const r1 = nextSeeded(s1)
      s1 = r1.next
      seq1.push(r1.value)
      const r2 = nextSeeded(s2)
      s2 = r2.next
      seq2.push(r2.value)
    }
    expect(seq1).toEqual(seq2)
    expect(seq1.every((v) => v >= 0 && v < 1)).toBe(true)
  })

  it('advances the saved state for Daily runs and keeps the same crit results', () => {
    const yard = MAPS.openYard!
    const meta = { date: '2026-10-24', seed: seedFromDateKey('2026-10-24') }
    const a = createInitialState('classic', yard.id, yard, 'normal', meta)
    const b = createInitialState('classic', yard.id, yard, 'normal', meta)
    expect(a.daily).toEqual(meta)
    expect(a.rngState).toBe(meta.seed)
    const rollsA: boolean[] = []
    const rollsB: boolean[] = []
    for (let i = 0; i < 50; i++) {
      rollsA.push(rollChance(a, 0.25))
      rollsB.push(rollChance(b, 0.25))
    }
    expect(rollsA).toEqual(rollsB)
    expect(rollsA.some(Boolean)).toBe(true)
    expect(rollsA.some((v) => !v)).toBe(true)
    expect(a.rngState).not.toBe(meta.seed)
  })

  it('leaves normal runs without a daily seed and handles edge chances', () => {
    const yard = MAPS.openYard!
    const state = createInitialState('classic', yard.id, yard)
    expect(state.daily).toBeUndefined()
    expect(rollChance(state, 0)).toBe(false)
    expect(rollChance(state, 1)).toBe(true)
    expect(typeof rollChance(state, 0.5)).toBe('boolean')
  })
})
