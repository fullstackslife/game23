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
 * Extra HUD canvas px for phones. Sized so controls stay ~finger-scale after CSS
 * downscale, without leaving a huge empty panel under the tower bar.
 */
export function compactHudFillHeight(mapPixelH: number, canvasW: number): number {
  const { width: vw, height: vh } = viewSize()
  const cssScale = Math.max(0.35, Math.min(1, vw / canvasW))
  const contentHud = Math.round(520 / cssScale) // ~520 CSS px of controls
  const fill = Math.round(canvasW * (vh / Math.max(1, vw))) - mapPixelH
  return Math.max(280, Math.min(contentHud, fill > 0 ? fill : contentHud))
}

export function getHudLayout(mapPixelH = 14 * 42, canvasW = 20 * 42): HudLayout {
  if (isCompactLayout()) {
    const { width: vw } = viewSize()
    const cssScale = Math.max(0.35, Math.min(1, vw / canvasW))
    /** Target ~44 CSS px touch size → canvas px at current downscale. */
    const touch = Math.round(48 / cssScale)
    const height = compactHudFillHeight(mapPixelH, canvasW)
    const slotH = Math.min(Math.floor(height * 0.2), Math.max(Math.round(touch * 1.35), 110))
    const pillH = Math.max(Math.round(36 / cssScale), 40)
    const chip = Math.max(touch, 64)
    const gap = Math.max(10, Math.round(8 / cssScale))
    const visibleSlots = 3
    const sideChrome = Math.round(touch * 0.85) + gap * 4
    const slotW = Math.floor((canvasW - sideChrome) / visibleSlots) - gap
    return {
      height,
      visibleSlots,
      slotW: Math.max(touch + 24, Math.min(slotW, Math.floor(canvasW / 3.05))),
      slotH,
      slotGap: gap,
      pad: Math.max(12, Math.round(10 / cssScale)),
      chipW: chip,
      chipH: chip,
      hideHints: true,
      pillW: Math.min(
        Math.max(Math.round(92 / cssScale), 120),
        Math.floor((canvasW - chip * 2 - gap * 4) / 3),
      ),
      pillH,
    }
  }
  return {
    height: 108,
    visibleSlots: 5,
    slotW: 64,
    slotH: 44,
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

export interface MenuCardLayout {
  cols: number
  rows: number
  cardW: number
  cardH: number
  gap: number
  startX: number
  startY: number
  cardAt(i: number): { x: number; y: number }
}

/** Mode cards: single row when they fit; otherwise 2-col (or 1-col) grid. Compact always grids. */
export function getMenuCardLayout(width: number, count: number): MenuCardLayout {
  const compact = isCompactLayout()
  const margin = compact ? 14 : 24
  const gap = compact ? 10 : 12
  const avail = Math.max(200, width - margin * 2)
  const desktopCardW = 188
  const desktopCardH = 148
  const rowFits = count * desktopCardW + Math.max(0, count - 1) * gap <= avail

  let cols = count
  if (compact || !rowFits) {
    cols = avail >= 300 && count > 1 ? 2 : 1
    cols = Math.min(cols, count)
  }
  const rows = Math.ceil(count / cols)
  const cardW = Math.floor((avail - (cols - 1) * gap) / cols)
  const { height: vh } = viewSize()
  const cardH = compact
    ? cols === 1
      ? Math.min(140, Math.floor((vh - 240) / Math.max(1, rows)) - gap)
      : Math.min(160, Math.max(130, Math.floor((vh - 260) / Math.max(1, rows)) - gap))
    : cols === count
      ? desktopCardH
      : Math.max(120, Math.min(desktopCardH, 132))
  const totalW = cols * cardW + (cols - 1) * gap
  const startX = (width - totalW) / 2
  const startY = compact ? 110 : 152

  return {
    cols,
    rows,
    cardW,
    cardH,
    gap,
    startX,
    startY,
    cardAt(i: number) {
      const col = i % cols
      const row = Math.floor(i / cols)
      return {
        x: startX + col * (cardW + gap),
        y: startY + row * (cardH + gap),
      }
    },
  }
}

export function menuDifficultyY(cardLayout: MenuCardLayout): number {
  const compact = isCompactLayout()
  const cardsBottom =
    cardLayout.startY + cardLayout.rows * cardLayout.cardH + (cardLayout.rows - 1) * cardLayout.gap
  return cardsBottom + (compact ? 14 : 18)
}
