/** Viewport-aware layout helpers for touch / narrow screens. */

const COMPACT_WIDTH = 720

export function isCompactLayout(): boolean {
  if (typeof window === 'undefined') return false
  const coarse =
    typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches
  return window.innerWidth < COMPACT_WIDTH || (coarse && window.innerWidth < 900)
}

export function viewSize(): { width: number; height: number } {
  if (typeof window === 'undefined') return { width: 1280, height: 800 }
  const vv = window.visualViewport
  return {
    width: Math.floor(vv?.width ?? window.innerWidth),
    height: Math.floor(vv?.height ?? window.innerHeight),
  }
}

/**
 * Portrait-friendly buffer for menu/results on phones so CSS scale stays near 1
 * (avoids tiny text from letterboxing a landscape canvas).
 */
export function compactOverlaySize(): { width: number; height: number } {
  const { width: vw, height: vh } = viewSize()
  const width = Math.max(320, Math.min(430, vw))
  const height = Math.max(560, Math.min(900, vh))
  return { width, height }
}

export interface HudLayout {
  height: number
  visibleSlots: number
  slotW: number
  slotH: number
  slotGap: number
  pad: number
  chipW: number
  chipH: number
  hideHints: boolean
  pillW: number
  pillH: number
}

/**
 * Extra HUD canvas px for phones. Prefer filling leftover viewport height so the
 * canvas is edge-to-edge (no empty strip under the HUD).
 */
/** HUD canvas px that would make the canvas exactly match the viewport aspect. */
export function compactViewportFill(mapPixelH: number, canvasW: number): number {
  const { width: vw, height: vh } = viewSize()
  return Math.round(canvasW * (vh / Math.max(1, vw))) - mapPixelH
}

export function compactHudFillHeight(mapPixelH: number, canvasW: number): number {
  const { width: vw } = viewSize()
  const cssScale = Math.max(0.35, Math.min(1, vw / canvasW))
  const contentHud = Math.round(560 / cssScale) // room for finger-scale controls
  const fill = compactViewportFill(mapPixelH, canvasW)
  if (fill >= contentHud) return fill
  return Math.max(560, fill > 0 ? fill : contentHud)
}

/** Canvas px that land near `cssPx` after the game canvas is CSS-scaled. */
export function touchCanvasPx(cssPx: number, canvasW = 20 * 42): number {
  const { width: vw } = viewSize()
  const cssScale = Math.max(0.35, Math.min(1, vw / canvasW))
  return Math.round(cssPx / cssScale)
}

export function getHudLayout(mapPixelH = 14 * 42, canvasW = 20 * 42): HudLayout {
  if (isCompactLayout()) {
    const { width: vw } = viewSize()
    const cssScale = Math.max(0.35, Math.min(1, vw / canvasW))
    /** Target ~48 CSS px touch size → canvas px at current downscale. */
    const touch = touchCanvasPx(48, canvasW)
    const height = compactHudFillHeight(mapPixelH, canvasW)
    const pad = Math.max(14, Math.round(10 / cssScale))
    const gap = Math.max(10, Math.round(7 / cssScale))
    const slotH = Math.min(Math.floor(height * 0.22), Math.max(Math.round(touch * 1.45), 120))
    const pillH = Math.max(touchCanvasPx(36, canvasW), 44)
    const chip = Math.max(Math.min(touch, 120), 72)
    const visibleSlots = 3
    const scrollBtnW = Math.max(48, Math.round(touch * 0.7))
    const availSlotsW = canvasW - pad * 2 - scrollBtnW * 2 - 20
    const slotW = Math.floor((availSlotsW - (visibleSlots - 1) * gap) / visibleSlots)
    const statsAreaW = canvasW - pad - (chip * 2 + 8 + pad) - 12
    const pillW = Math.max(110, Math.floor((statsAreaW - gap * 2) / 3))
    return {
      height,
      visibleSlots,
      slotW: Math.max(touch + 20, slotW),
      slotH,
      slotGap: gap,
      pad,
      chipW: chip,
      chipH: chip,
      hideHints: true,
      pillW,
      pillH,
    }
  }
  return {
    height: 108,
    visibleSlots: 4,
    slotW: 92,
    slotH: 46,
    slotGap: 6,
    pad: 10,
    chipW: 28,
    chipH: 18,
    hideHints: false,
    pillW: 102,
    pillH: 22,
  }
}

export function hudHeight(mapPixelH = 14 * 42, canvasW = 20 * 42): number {
  return getHudLayout(mapPixelH, canvasW).height
}

export function visibleHudSlots(): number {
  return getHudLayout().visibleSlots
}

export function maxHudScroll(orderLen: number): number {
  return Math.max(0, orderLen - visibleHudSlots())
}

export interface MenuRect {
  x: number
  y: number
  w: number
  h: number
}

export const MENU_DIFF_CHIP_H = 36
export const MENU_DIFF_CHIP_W = 120
export const MENU_DIFF_CHIP_GAP = 12
export const MENU_DIFF_CHIP_H_COMPACT = 52
export const MENU_DIFF_CHIP_W_COMPACT = 112

/**
 * Menu composition: Classic is the large hero card on the left with its scene art,
 * and the other modes sit in a 2x2 grid beside it. Compact phones stack the hero
 * above the same grid. Bottom controls (difficulty + achievements) share a row on desktop.
 */
export interface MenuCardLayout {
  wide: boolean
  compact: boolean
  /** Wide but short desktop/portal frames use a tighter header, margins and card text. */
  short: boolean
  rects: MenuRect[]
  diffX: number
  diffY: number
  chipW: number
  chipH: number
  chipGap: number
  strip: MenuRect
  /** Row under the Classic hero holding Continue and Daily Challenge. */
  utility: MenuRect
  /** [Continue card, Daily Challenge card]. */
  utilityCards: [MenuRect, MenuRect]
  rectAt(i: number): MenuRect
}

/** Frame height is the canvas height; when omitted it falls back to the current viewport. */
export function getMenuCardLayout(width: number, count: number, frameHeight?: number): MenuCardLayout {
  const compact = isCompactLayout()
  const height = frameHeight ?? (compact ? compactOverlaySize().height : viewSize().height)
  const short = !compact && height < 640
  const chipGap = MENU_DIFF_CHIP_GAP
  // Difficulty has three fixed steps (Easy / Normal / Hard).
  const chipCount = 3
  const chipW = compact
    ? Math.min(MENU_DIFF_CHIP_W_COMPACT, Math.floor((width - 28 - (chipCount - 1) * chipGap) / chipCount))
    : MENU_DIFF_CHIP_W
  const chipH = compact ? MENU_DIFF_CHIP_H_COMPACT : MENU_DIFF_CHIP_H
  const stripH = 46
  const rects: MenuRect[] = []
  let diffX = 0
  let diffY = 0
  let strip: MenuRect = { x: 0, y: 0, w: 0, h: 0 }
  let utility: MenuRect = { x: 0, y: 0, w: 0, h: 0 }
  let utilityCards: [MenuRect, MenuRect] = [
    { x: 0, y: 0, w: 0, h: 0 },
    { x: 0, y: 0, w: 0, h: 0 },
  ]

  if (compact) {
    const margin = 14
    const gap = 10
    const flowGap = 8
    const startY = 104
    const availW = width - margin * 2
    const stripY = height - 10 - stripH
    const stripW = Math.min(width - 28, 440)
    strip = { x: (width - stripW) / 2, y: stripY, w: stripW, h: stripH }
    diffY = stripY - 10 - chipH
    const dTotal = chipCount * chipW + (chipCount - 1) * chipGap
    diffX = (width - dTotal) / 2
    const contentH = Math.max(240, diffY - 10 - startY)
    const utilH = height < 620 ? 42 : 46
    const flow = Math.max(180, contentH - utilH - flowGap * 2)
    const heroH = Math.max(136, Math.min(204, Math.round(flow * 0.36)))
    const sideH = Math.max(54, Math.floor((flow - heroH - gap) / 2))
    const cardW = Math.round((availW - gap) / 2)
    rects.push({ x: margin, y: startY, w: availW, h: heroH })
    const utilY = startY + heroH + flowGap
    utility = { x: margin, y: utilY, w: availW, h: utilH }
    const utilCardGap = 8
    const utilCardW = (availW - utilCardGap) / 2
    utilityCards = [
      { x: margin, y: utilY, w: utilCardW, h: utilH },
      { x: margin + utilCardW + utilCardGap, y: utilY, w: utilCardW, h: utilH },
    ]
    const sideTop = utilY + utilH + flowGap
    for (let i = 1; i < count; i++) {
      const idx = i - 1
      const col = idx % 2
      const row = Math.floor(idx / 2)
      rects.push({
        x: margin + col * (cardW + gap),
        y: sideTop + row * (sideH + gap),
        w: cardW,
        h: sideH,
      })
    }
  } else {
    const margin = Math.max(24, Math.min(56, width * 0.04))
    const contentW = width - margin * 2
    const diffTotal = chipCount * MENU_DIFF_CHIP_W + (chipCount - 1) * chipGap
    const stripW = Math.max(160, Math.min(520, Math.round(contentW * 0.42), contentW - diffTotal - 20))
    const stripY = height - (short ? 12 : 26) - stripH
    strip = { x: width - margin - stripW, y: stripY, w: stripW, h: stripH }
    diffX = margin
    diffY = stripY + (stripH - chipH) / 2
    const gap = short ? 14 : 18
    const contentTop = short ? 88 : 132
    const contentBottom = stripY - (short ? 12 : 20)
    const contentH = Math.max(120, contentBottom - contentTop)
    const sideW = Math.max(short ? 250 : 310, Math.min(460, contentW * 0.35))
    const heroW = contentW - gap - sideW
    const sideGap = short ? 12 : 16
    const sideCardW = Math.floor((sideW - sideGap) / 2)
    const sideCardH = Math.floor((contentH - sideGap) / 2)
    const utilH = short ? 46 : 68
    const utilGap = short ? 8 : 12
    const heroH = Math.max(118, contentH - utilH - utilGap)
    rects.push({ x: margin, y: contentTop, w: heroW, h: heroH })
    const utilY = contentTop + heroH + utilGap
    utility = { x: margin, y: utilY, w: heroW, h: utilH }
    const utilCardGap = short ? 8 : 12
    const utilCardW = (heroW - utilCardGap) / 2
    utilityCards = [
      { x: margin, y: utilY, w: utilCardW, h: utilH },
      { x: margin + utilCardW + utilCardGap, y: utilY, w: utilCardW, h: utilH },
    ]
    const sideX = margin + heroW + gap
    for (let i = 1; i < count; i++) {
      const idx = i - 1
      const col = idx % 2
      const row = Math.floor(idx / 2)
      rects.push({
        x: sideX + col * (sideCardW + sideGap),
        y: contentTop + row * (sideCardH + sideGap),
        w: sideCardW,
        h: sideCardH,
      })
    }
  }
  return {
    wide: !compact,
    compact,
    short,
    rects,
    diffX,
    diffY,
    chipW,
    chipH,
    chipGap,
    strip,
    utility,
    utilityCards,
    rectAt(i: number) {
      return rects[Math.max(0, Math.min(rects.length - 1, i))] ?? { x: 0, y: 0, w: 0, h: 0 }
    },
  }
}
