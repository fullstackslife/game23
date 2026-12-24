import { ABILITY_ORDER } from '../content/abilities'
import type { AbilityId, GameState, MapDef } from '../core/types'
import { isCompactLayout, touchCanvasPx } from './layout'

export interface AbilityRect {
  id: AbilityId
  x: number
  y: number
  w: number
  h: number
}

/** Bottom-right map overlay bar, shared by drawing and hit tests. */
export function abilityBarRects(map: MapDef): AbilityRect[] {
  const compact = isCompactLayout()
  const mapW = map.cols * map.tileSize
  const mapH = map.rows * map.tileSize
  const gap = compact ? Math.max(8, touchCanvasPx(6, mapW)) : 8
  const w = compact ? Math.max(116, touchCanvasPx(84, mapW)) : 100
  const h = compact ? Math.max(54, touchCanvasPx(44, mapW)) : 40
  const total = ABILITY_ORDER.length * w + (ABILITY_ORDER.length - 1) * gap
  const x0 = mapW - 12 - total
  const y = mapH - 10 - h
  return ABILITY_ORDER.map((id, i) => ({
    id,
    x: x0 + i * (w + gap),
    y,
    w,
    h,
  }))
}

/** Ability clicks only land while a bout / wave is live (bar is hidden otherwise). */
export function hitTestAbilityBar(
  x: number,
  y: number,
  map: MapDef,
  state: GameState,
): AbilityId | null {
  if (state.phase !== 'playing') return null
  for (const rect of abilityBarRects(map)) {
    if (x >= rect.x && x <= rect.x + rect.w && y >= rect.y && y <= rect.y + rect.h) {
      return rect.id
    }
  }
  return null
}

