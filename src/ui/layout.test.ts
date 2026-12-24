import { afterEach, describe, expect, it } from 'vitest'
import { getMenuCardLayout, type MenuCardLayout } from './layout'

interface FakeWindow {
  innerWidth: number
  innerHeight: number
  matchMedia: (q: string) => { matches: boolean }
  visualViewport: { width: number; height: number }
}

const originalWindow = (globalThis as { window?: unknown }).window

function setViewport(width: number, height: number, coarse = false): void {
  const fake: FakeWindow = {
    innerWidth: width,
    innerHeight: height,
    matchMedia: (q: string) => ({ matches: coarse && q.includes('coarse') }),
    visualViewport: { width, height },
  }
  Object.defineProperty(globalThis, 'window', { value: fake, configurable: true })
}

afterEach(() => {
  if (originalWindow === undefined) {
    Reflect.deleteProperty(globalThis, 'window')
  } else {
    Object.defineProperty(globalThis, 'window', { value: originalWindow, configurable: true })
  }
})

function overlaps(a: { x: number; y: number; w: number; h: number }, b: { x: number; y: number; w: number; h: number }): boolean {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y
}

function inside(r: { x: number; y: number; w: number; h: number }, w: number, h: number): boolean {
  return r.x >= 0 && r.y >= 0 && r.x + r.w <= w && r.y + r.h <= h
}

function checkLayout(cards: MenuCardLayout, width: number, height: number): void {
  const rects = Array.from({ length: 5 }, (_, i) => cards.rectAt(i))
  for (const r of rects) {
    expect(inside(r, width, height)).toBe(true)
    expect(r.w).toBeGreaterThan(0)
    expect(r.h).toBeGreaterThan(0)
  }
  for (let i = 0; i < rects.length; i++) {
    for (let j = i + 1; j < rects.length; j++) expect(overlaps(rects[i]!, rects[j]!)).toBe(false)
  }
  const diffEnd = cards.diffX + 3 * cards.chipW + 2 * cards.chipGap
  expect(cards.diffX).toBeGreaterThanOrEqual(0)
  expect(diffEnd).toBeLessThanOrEqual(width)
  expect(cards.diffY + cards.chipH).toBeLessThanOrEqual(height)
  expect(inside(cards.strip, width, height)).toBe(true)
  expect(cards.strip.y + cards.strip.h).toBeLessThanOrEqual(height)
  for (const r of rects) expect(r.y + r.h).toBeLessThanOrEqual(Math.min(cards.diffY, cards.strip.y) + 0.01)

  // Continue + Daily cards sit in the utility row under the Classic hero.
  expect(inside(cards.utility, width, height)).toBe(true)
  const [cont, daily] = cards.utilityCards
  for (const card of cards.utilityCards) {
    expect(inside(card, width, height)).toBe(true)
    expect(card.w).toBeGreaterThan(80)
    expect(card.h).toBeGreaterThan(36)
    expect(card.x).toBeGreaterThanOrEqual(cards.utility.x - 0.01)
    expect(card.x + card.w).toBeLessThanOrEqual(cards.utility.x + cards.utility.w + 0.01)
    expect(card.y).toBeGreaterThanOrEqual(cards.utility.y - 0.01)
    expect(card.y + card.h).toBeLessThanOrEqual(cards.utility.y + cards.utility.h + 0.01)
  }
  expect(overlaps(cont, daily)).toBe(false)
  for (const r of rects) expect(overlaps(cards.utility, r)).toBe(false)
  expect(cards.utility.y).toBeGreaterThanOrEqual(rects[0]!.y + rects[0]!.h)
  expect(cards.utility.y + cards.utility.h).toBeLessThanOrEqual(Math.min(cards.diffY, cards.strip.y) + 0.01)

  if (cards.wide) {
    // Desktop shares one bottom row: difficulty chips left, achievements right.
    expect(cards.strip.x).toBeGreaterThanOrEqual(diffEnd)
  } else {
    expect(cards.strip.y).toBeGreaterThanOrEqual(cards.diffY + cards.chipH - 1)
  }
}

describe('menu layout', () => {
  it('fills 1440x900 with a large Classic hero, utility row and 2x2 side grid', () => {
    setViewport(1440, 900)
    const cards = getMenuCardLayout(1440, 5, 900)
    expect(cards.wide).toBe(true)
    expect(cards.short).toBe(false)
    const hero = cards.rectAt(0)
    const survival = cards.rectAt(1)
    expect(hero.w).toBeGreaterThan(survival.w * 2)
    expect(hero.h).toBeGreaterThan(survival.h)
    expect(cards.rectAt(2).y).toBe(survival.y)
    expect(cards.rectAt(3).y).toBeGreaterThan(survival.y)
    expect(cards.rectAt(4).x).toBe(cards.rectAt(2).x)
    expect(hero.h).toBeGreaterThan(560)
    checkLayout(cards, 1440, 900)
  })

  it.each([
    [1280, 720],
    [1024, 576],
    [960, 540],
    [800, 450],
  ])('keeps every card, Continue/Daily slot, difficulty chip and strip inside %ix%i', (width, height) => {
    setViewport(width, height)
    const cards = getMenuCardLayout(width, 5, height)
    expect(cards.wide).toBe(true)
    expect(cards.short).toBe(height < 640)
    if (height < 640) expect(cards.short).toBe(true)
    const hero = cards.rectAt(0)
    const side = cards.rectAt(1)
    expect(hero.w).toBeGreaterThan(side.w * 2)
    expect(hero.h).toBeGreaterThan(side.h)
    expect(side.h).toBeGreaterThanOrEqual(120)
    checkLayout(cards, width, height)
  })

  it('keeps a compact stacked hero, utility row and grid inside a 390x844 phone frame', () => {
    setViewport(390, 844)
    const cards = getMenuCardLayout(390, 5)
    expect(cards.compact).toBe(true)
    expect(cards.short).toBe(false)
    const hero = cards.rectAt(0)
    expect(hero.w).toBeGreaterThan(cards.rectAt(1).w)
    expect(cards.utility.y).toBeGreaterThan(hero.y + hero.h)
    expect(cards.rectAt(1).y).toBeGreaterThan(cards.utility.y + cards.utility.h)
    expect(cards.rectAt(2).y).toBe(cards.rectAt(1).y)
    expect(cards.rectAt(2).x).toBeGreaterThan(cards.rectAt(1).x)
    expect(cards.rectAt(3).y).toBeGreaterThan(cards.rectAt(1).y)
    checkLayout(cards, 390, 844)
  })

  it('uses the compact portrait overlay for a 844x390 landscape phone', () => {
    setViewport(844, 390, true)
    const cards = getMenuCardLayout(430, 5, 560)
    expect(cards.compact).toBe(true)
    const hero = cards.rectAt(0)
    expect(hero.w).toBeGreaterThan(cards.rectAt(1).w)
    // Tall enough for the CLASSIC tag pill and title without overlap; side cards stay usable.
    expect(hero.h).toBeGreaterThanOrEqual(132)
    for (let i = 1; i < 5; i++) expect(cards.rectAt(i).h).toBeGreaterThanOrEqual(54)
    expect(cards.utility.y).toBeGreaterThan(hero.y + hero.h)
    expect(cards.rectAt(1).y).toBeGreaterThan(cards.utility.y + cards.utility.h)
    checkLayout(cards, 430, 560)
  })

  it('keeps the smallest compact overlay (320x560) inside the frame', () => {
    setViewport(320, 560)
    const cards = getMenuCardLayout(320, 5, 560)
    expect(cards.compact).toBe(true)
    expect(cards.rectAt(0).h).toBeGreaterThanOrEqual(132)
    for (const card of cards.utilityCards) expect(card.w).toBeGreaterThanOrEqual(120)
    for (let i = 1; i < 5; i++) expect(cards.rectAt(i).h).toBeGreaterThanOrEqual(54)
    checkLayout(cards, 320, 560)
  })

  it('keeps narrow 720x640 desktop windows usable without overlap', () => {
    setViewport(720, 640)
    const cards = getMenuCardLayout(720, 5, 640)
    expect(cards.wide).toBe(true)
    checkLayout(cards, 720, 640)
  })
})
