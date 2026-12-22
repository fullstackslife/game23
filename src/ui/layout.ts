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

/** Mode cards: single row on desktop when they fit; 2-col (or 1-col) grid on compact/narrow screens. */
export function getMenuCardLayout(width: number, count: number): MenuCardLayout {
  const compact = isCompactLayout()
  const margin = compact ? 14 : 24
  const gap = compact ? 10 : count > 4 ? 8 : 12
  const avail = Math.max(200, width - margin * 2)
  const desktopCardW = 188
  const desktopMinCardW = 144
  const desktopCardH = 148
  const rowFits = count * desktopMinCardW + Math.max(0, count - 1) * gap <= avail

  let cols = count
  if (!compact && count === 5 && rowFits) {
    // Five narrow cards clip their blurbs; two rows give each mode room to read.
    cols = 3
  } else if (compact || !rowFits) {
    cols = avail >= 260 && count > 1 ? 2 : 1
    cols = Math.min(cols, count)
  }
  const rows = Math.ceil(count / cols)
  const rawCardW = Math.floor((avail - (cols - 1) * gap) / cols)
  const cardW = !compact && cols === count ? Math.min(desktopCardW, rawCardW) : rawCardW
  const overlayH = compact ? compactOverlaySize().height : viewSize().height
  const cardH = compact
    ? cols === 1
      ? Math.min(132, Math.max(82, Math.floor((overlayH - 220) / Math.max(1, rows)) - gap))
      : Math.min(156, Math.max(92, Math.floor((overlayH - 226) / Math.max(1, rows)) - gap))
    : cols === count
      ? desktopCardH
      : 136
  const totalW = cols * cardW + (cols - 1) * gap
  const startX = (width - totalW) / 2
  const startY = compact ? 108 : 152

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
      const itemsInRow = row === rows - 1 ? count - row * cols : cols
      const rowW = itemsInRow * cardW + Math.max(0, itemsInRow - 1) * gap
      const rowStartX = (width - rowW) / 2
      return {
        x: rowStartX + col * (cardW + gap),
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
