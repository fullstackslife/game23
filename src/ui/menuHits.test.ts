import { afterEach, describe, expect, it } from 'vitest'
import {
  menuCosmeticHitTest,
  menuRewardsTabHit,
  menuUtilityHitTest,
} from '../systems/render'
import { getMenuCardLayout } from './layout'

interface FakeWindow {
  innerWidth: number
  innerHeight: number
  matchMedia: (q: string) => { matches: boolean }
  visualViewport: { width: number; height: number }
}

const originalWindow = (globalThis as { window?: unknown }).window

function setViewport(width: number, height: number): void {
  const fake: FakeWindow = {
    innerWidth: width,
    innerHeight: height,
    matchMedia: () => ({ matches: false }),
    visualViewport: { width, height },
  }
  Object.defineProperty(globalThis, 'window', { value: fake, configurable: true })
}

afterEach(() => {
  if (originalWindow === undefined) Reflect.deleteProperty(globalThis, 'window')
  else Object.defineProperty(globalThis, 'window', { value: originalWindow, configurable: true })
})

function center(r: { x: number; y: number; w: number; h: number }): [number, number] {
  return [r.x + r.w / 2, r.y + r.h / 2]
}

describe('menu utility cards (Continue / Daily) hit testing', () => {
  it.each([
    [1440, 900],
    [800, 450],
    [390, 844],
  ])('finds Continue and Daily at %ix%i and misses outside', (width, height) => {
    setViewport(width, height)
    const layout = getMenuCardLayout(width, 5, height)
    const [cont, daily] = layout.utilityCards
    expect(menuUtilityHitTest(...center(cont), width, height)).toBe('continue')
    expect(menuUtilityHitTest(...center(daily), width, height)).toBe('daily')
    const hero = layout.rectAt(0)
    expect(menuUtilityHitTest(...center(hero), width, height)).toBeNull()
    expect(menuUtilityHitTest(2, 2, width, height)).toBeNull()
  })
})

describe('rewards overlay tabs and cosmetic rows', () => {
  it('uses the current tab geometry so both tabs switch without closing the overlay', () => {
    setViewport(1440, 900)
    // Achievements panel: tabs at y 201..225; Cosmetics panel: tabs at y 275..299.
    expect(menuRewardsTabHit(410, 213, 1440, 900, 'achievements')).toBe('achievements')
    expect(menuRewardsTabHit(538, 213, 1440, 900, 'achievements')).toBe('cosmetics')
    expect(menuRewardsTabHit(410, 287, 1440, 900, 'cosmetics')).toBe('achievements')
    expect(menuRewardsTabHit(538, 287, 1440, 900, 'cosmetics')).toBe('cosmetics')
    // Body clicks miss both tabs.
    expect(menuRewardsTabHit(700, 450, 1440, 900, 'achievements')).toBeNull()
    expect(menuRewardsTabHit(410, 213, 1440, 900, 'cosmetics')).toBeNull()
  })

  it('keeps tab targets aligned with each panel in a short 800x450 frame', () => {
    setViewport(800, 450)
    // Achievements tabs y 62..86; Cosmetics tabs y 90..114.
    expect(menuRewardsTabHit(90, 74, 800, 450, 'achievements')).toBe('achievements')
    expect(menuRewardsTabHit(220, 74, 800, 450, 'achievements')).toBe('cosmetics')
    expect(menuRewardsTabHit(90, 102, 800, 450, 'cosmetics')).toBe('achievements')
    expect(menuRewardsTabHit(220, 102, 800, 450, 'cosmetics')).toBe('cosmetics')
  })

  it('finds cosmetic rows only inside the Cosmetics panel at desktop, dense and compact sizes', () => {
    // Desktop 1440x900: rows start at y=315 with height 64.
    setViewport(1440, 900)
    expect(menuCosmeticHitTest(500, 347, 1440, 900)).toBe('slate')
    expect(menuCosmeticHitTest(500, 411, 1440, 900)).toBe('gilded')
    expect(menuCosmeticHitTest(500, 603, 1440, 900)).toBe('royal')
    expect(menuCosmeticHitTest(500, 180, 1440, 900)).toBeNull()
    expect(menuCosmeticHitTest(100, 411, 1440, 900)).toBeNull()

    // Dense 800x450: rows start at y=120 with height 50.
    setViewport(800, 450)
    expect(menuCosmeticHitTest(300, 145, 800, 450)).toBe('slate')
    expect(menuCosmeticHitTest(300, 195, 800, 450)).toBe('gilded')
    expect(menuCosmeticHitTest(300, 345, 800, 450)).toBe('royal')
    expect(menuCosmeticHitTest(300, 80, 800, 450)).toBeNull()

    // Compact 390x844: rows start at y=289 with height 64.
    setViewport(390, 844)
    expect(menuCosmeticHitTest(100, 297, 390, 844)).toBe('slate')
    expect(menuCosmeticHitTest(100, 385, 390, 844)).toBe('gilded')
    expect(menuCosmeticHitTest(100, 577, 390, 844)).toBe('royal')
    expect(menuCosmeticHitTest(100, 200, 390, 844)).toBeNull()
  })

  it('switches tabs on the compact overlay at each tab position', () => {
    setViewport(390, 844)
    // Achievements tabs y 58..82; Cosmetics tabs y 249..273.
    expect(menuRewardsTabHit(70, 70, 390, 844, 'achievements')).toBe('achievements')
    expect(menuRewardsTabHit(180, 70, 390, 844, 'achievements')).toBe('cosmetics')
    expect(menuRewardsTabHit(70, 261, 390, 844, 'cosmetics')).toBe('achievements')
    expect(menuRewardsTabHit(180, 261, 390, 844, 'cosmetics')).toBe('cosmetics')
  })
})
