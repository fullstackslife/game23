import type { GameState } from '../core/types'

/** FNV-1a 32-bit hash for stable string seeds. */
export function hashString(input: string): number {
  let h = 0x811c9dc5
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i)
    h = Math.imul(h, 0x01000193)
  }
  return h >>> 0
}

/** Stable non-zero seed for a Daily Challenge date key (YYYY-MM-DD). */
export function seedFromDateKey(dateKey: string): number {
  const seed = hashString(`lane-defense:daily:${dateKey}`)
  return seed === 0 ? 0x9e3779b9 : seed
}

/** Advance one xorshift32 step. Returns a value in [0, 1) and the next state. */
export function nextSeeded(seed: number): { value: number; next: number } {
  let x = seed | 0
  if (x === 0) x = 0x9e3779b9
  x ^= x << 13
  x ^= x >>> 17
  x ^= x << 5
  return { value: (x >>> 0) / 4294967296, next: x >>> 0 }
}

/**
 * Random roll for gameplay effects such as crits.
 * Daily runs use their saved seed so every player gets the same sequence;
 * normal runs keep using Math.random, so ordinary gameplay is unchanged.
 */
export function rollChance(state: GameState, chance: number): boolean {
  if (!(chance > 0)) return false
  if (chance >= 1) return true
  if (!state.daily) return Math.random() < chance
  let seed = state.rngState | 0
  if (seed === 0) seed = state.daily.seed | 0
  const roll = nextSeeded(seed)
  state.rngState = roll.next
  return roll.value < chance
}
