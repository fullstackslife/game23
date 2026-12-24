import { tileAt } from '../content/maps'
import { canvasPixelRatio } from '../core/dpr'
import type { MapDef } from '../core/types'
import type { PathStyle } from '../ui/settings'
import { THEME } from '../ui/theme'
import { mapLook, type MapLook } from './mapLooks'

/** Shared colours for route / preview / heatmap / portals so colorblind mode stays consistent. */
export interface PathPalette {
  route: string
  routeSolid: string
  preview: string
  previewSolid: string
  heat: string
  ok: string
  bad: string
  spawn: string
  spawnDark: string
  exit: string
  exitDark: string
  dashed: boolean
}

const DEFAULT_PALETTE: PathPalette = {
  route: 'rgba(86, 168, 214, 0.5)',
  routeSolid: '#56a8d6',
  preview: 'rgba(104, 204, 134, 0.62)',
  previewSolid: '#68cc86',
  heat: '224, 150, 70',
  ok: '#68cc86',
  bad: '#e0654f',
  spawn: '#6bbf74',
  spawnDark: '#1e3a26',
  exit: '#d9684f',
  exitDark: '#3d1f1a',
  dashed: false,
}

/** Okabe-Ito derived: orange route, sky preview, vermillion/blue portals; dashed strokes carry the cue. */
const COLORBLIND_PALETTE: PathPalette = {
  route: 'rgba(230, 159, 0, 0.62)',
  routeSolid: '#e69f00',
  preview: 'rgba(86, 180, 233, 0.78)',
  previewSolid: '#56b4e9',
  heat: '204, 121, 167',
  ok: '#56b4e9',
  bad: '#d55e00',
  spawn: '#56b4e9',
  spawnDark: '#10303f',
  exit: '#e69f00',
  exitDark: '#3d2b05',
  dashed: true,
}

export function pathPalette(style: PathStyle): PathPalette {
  return style === 'colorblind' ? COLORBLIND_PALETTE : DEFAULT_PALETTE
}

function hash(col: number, row: number, salt = 0): number {
  let h = Math.imul(col + 101, 374761393) ^ Math.imul(row + 211, 668265263) ^ Math.imul(salt + 7, 2147483647)
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}

interface Neighbors {
  n: boolean
  s: boolean
  e: boolean
  w: boolean
}

function neighbors(map: MapDef, col: number, row: number): Neighbors {
  const b = (c: number, r: number) => tileAt(map, c, r) === 'blocked'
  return { n: b(col, row - 1), s: b(col, row + 1), e: b(col + 1, row), w: b(col - 1, row) }
}

type Ctx = CanvasRenderingContext2D

interface StaticLayer {
  key: string
  canvas: HTMLCanvasElement
}

let staticLayer: StaticLayer | null = null

/** Build tiles + blocked terrain never change mid-run, so they are painted once per map. */
export function drawStaticTerrain(ctx: Ctx, map: MapDef, versus: boolean): void {
  const ratio = canvasPixelRatio()
  const key = `${map.id}|${versus ? 1 : 0}|${ratio}`
  const w = map.cols * map.tileSize
  const h = map.rows * map.tileSize
  if (!staticLayer || staticLayer.key !== key) {
    const off = document.createElement('canvas')
    off.width = Math.round(w * ratio)
    off.height = Math.round(h * ratio)
    const octx = off.getContext('2d')
    if (!octx) {
      paintStatic(ctx, map, versus)
      return
    }
    octx.scale(ratio, ratio)
    paintStatic(octx, map, versus)
    staticLayer = { key, canvas: off }
  }
  ctx.drawImage(staticLayer.canvas, 0, 0, w, h)
}

function paintStatic(c: Ctx, map: MapDef, versus: boolean): void {
  const { cols, rows, tileSize: ts } = map
  const mid = Math.floor(cols / 2)
  const look = mapLook(map.id)
  const w = cols * ts
  const h = rows * ts

  c.fillStyle = look.ground
  c.fillRect(0, 0, w, h)

  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      const t = tileAt(map, col, row)
      if (t === 'build') drawBuildTile(c, col, row, ts, versus, mid, look)
      else drawGround(c, col, row, ts, look)
    }
  }

  // Blocks cast a shared down-right ground shadow, then draw their raised body.
  const shDx = ts * 0.17
  const shDy = ts * 0.2
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      if (tileAt(map, col, row) !== 'blocked') continue
      const x = col * ts
      const y = row * ts
      c.save()
      c.beginPath()
      c.rect(0, 0, w, h)
      c.clip()
      c.fillStyle = 'rgba(2, 5, 10, 0.28)'
      c.fillRect(x + shDx, y + shDy, ts, ts)
      c.restore()
    }
  }
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      if (tileAt(map, col, row) !== 'blocked') continue
      drawBlockedTile(c, look, map, col, row, ts)
    }
  }

  paintMapDetails(c, map, look)

  if (versus) {
    c.save()
    c.strokeStyle = 'rgba(236, 208, 143, 0.2)'
    c.lineWidth = 1.5
    c.setLineDash([5, 7])
    c.beginPath()
    c.moveTo(mid * ts + 0.5, 0)
    c.lineTo(mid * ts + 0.5, rows * ts)
    c.stroke()
    c.restore()
  }

  // One light direction for the whole board: soft light from top-left, shade bottom-right.
  const wash = c.createLinearGradient(0, 0, w, h)
  wash.addColorStop(0, hexA(look.light, look.lightAlpha * 1.7))
  wash.addColorStop(0.42, 'rgba(0,0,0,0)')
  wash.addColorStop(1, hexA(look.shade, look.shadeAlpha * 0.85))
  c.fillStyle = wash
  c.fillRect(0, 0, w, h)
  const lamp = c.createRadialGradient(0, 0, 4, 0, 0, w * 0.55)
  lamp.addColorStop(0, hexA(look.light, 0.12))
  lamp.addColorStop(1, hexA(look.light, 0))
  c.fillStyle = lamp
  c.fillRect(0, 0, w, h)

  const vig = c.createRadialGradient(w / 2, h / 2, h * 0.35, w / 2, h / 2, w * 0.62)
  vig.addColorStop(0, 'rgba(0,0,0,0)')
  vig.addColorStop(1, 'rgba(2, 5, 10, 0.34)')
  c.fillStyle = vig
  c.fillRect(0, 0, w, h)
  c.strokeStyle = hexA(THEME.brass, 0.32)
  c.lineWidth = 1.5
  c.strokeRect(0.75, 0.75, w - 1.5, h - 1.5)
}

function drawBuildTile(c: Ctx, col: number, row: number, ts: number, versus: boolean, mid: number, look: MapLook): void {
  const x = col * ts
  const y = row * ts
  const checker = (col + row) & 1
  // Dark joints separate plots; buildable ground stays clearly lighter than blocked earth.
  c.fillStyle = look.buildJoint
  c.fillRect(x, y, ts, ts)
  c.fillStyle = checker ? look.buildA : look.buildB
  c.fillRect(x + 1, y + 1, ts - 2, ts - 2)

  const g = c.createLinearGradient(0, y, 0, y + ts)
  g.addColorStop(0, hexA(look.buildTop, 0.5))
  g.addColorStop(0.45, 'rgba(0,0,0,0)')
  g.addColorStop(1, 'rgba(0,0,0,0.26)')
  c.fillStyle = g
  c.fillRect(x + 1, y + 1, ts - 2, ts - 2)

  if (versus) {
    c.fillStyle = col < mid ? 'rgba(93, 169, 214, 0.14)' : 'rgba(227, 134, 63, 0.13)'
    c.fillRect(x + 1, y + 1, ts - 2, ts - 2)
  }

  // Raised top lip and shaded foot give each plot a readable edge.
  c.fillStyle = look.buildEdge
  c.fillRect(x + 1, y + 1, ts - 2, 1.5)
  c.fillStyle = 'rgba(236, 240, 250, 0.07)'
  c.fillRect(x + 1, y + 2, 1.5, ts - 4)
  c.fillStyle = 'rgba(0,0,0,0.42)'
  c.fillRect(x + 1, y + ts - 3, ts - 2, 2)
  c.fillStyle = 'rgba(0,0,0,0.22)'
  c.fillRect(x + ts - 2, y + 2, 1.5, ts - 4)

  // Inset plot outline + brass corner brackets mark every tile as buildable.
  c.strokeStyle = hexA(THEME.brass, 0.08)
  c.lineWidth = 1
  c.strokeRect(x + 4.5, y + 4.5, ts - 9, ts - 9)
  c.strokeStyle = look.buildBracket
  c.beginPath()
  const k = 5
  for (const [cx, cy, dx, dy] of [
    [x + 3, y + 3, 1, 1],
    [x + ts - 3, y + 3, -1, 1],
    [x + 3, y + ts - 4, 1, -1],
    [x + ts - 3, y + ts - 4, -1, -1],
  ] as const) {
    c.moveTo(cx + dx * k, cy)
    c.lineTo(cx, cy)
    c.lineTo(cx, cy + dy * k)
  }
  c.stroke()

  const n = 2 + Math.floor(hash(col, row, 3) * 3)
  for (let i = 0; i < n; i++) {
    const px = x + 6 + hash(col, row, 10 + i) * (ts - 13)
    const py = y + 6 + hash(col, row, 20 + i) * (ts - 15)
    c.fillStyle = i % 2 ? look.buildEdge : 'rgba(0, 0, 0, 0.16)'
    c.fillRect(px, py, 2.5, 1.5)
  }
  const tufts = 1 + Math.floor(hash(col, row, 31) * 2)
  for (let i = 0; i < tufts; i++) {
    const gx = x + 8 + hash(col, row, 32 + i) * (ts - 16)
    const gy = y + 10 + hash(col, row, 36 + i) * (ts - 20)
    c.strokeStyle = look.buildTuft
    c.lineWidth = 1
    c.beginPath()
    c.moveTo(gx, gy + 2.5)
    c.lineTo(gx - 1.5, gy - 1)
    c.moveTo(gx, gy + 2.5)
    c.lineTo(gx + 1.5, gy - 1.5)
    c.stroke()
  }
}

function drawGround(c: Ctx, col: number, row: number, ts: number, look: MapLook): void {
  const x = col * ts
  const y = row * ts
  c.fillStyle = look.ground
  c.fillRect(x, y, ts, ts)
  c.fillStyle = look.groundShade
  c.fillRect(x, y, ts, ts)
  const h = hash(col, row, 5)
  c.fillStyle = hexA(look.blockHi, 0.06)
  c.fillRect(x + 4 + h * (ts - 12), y + 4 + hash(col, row, 6) * (ts - 12), 3, 2)
  c.strokeStyle = 'rgba(0,0,0,0.36)'
  c.lineWidth = 1
  c.strokeRect(x + 0.5, y + 0.5, ts - 1, ts - 1)
}

function drawBlockedTile(c: Ctx, look: MapLook, map: MapDef, col: number, row: number, ts: number): void {
  const nb = neighbors(map, col, row)
  const x = col * ts
  const y = row * ts
  switch (look.blockedKind) {
    case 'rock':
      drawRock(c, col, row, x, y, ts, look)
      break
    case 'ridge':
      drawRidge(c, col, row, x, y, ts, nb, look)
      break
    case 'ashlar':
      drawAshlar(c, row, x, y, ts, nb, look)
      break
    case 'trench':
      drawForge(c, x, y, ts, nb, look)
      break
    case 'pylon':
      drawPylon(c, x, y, ts, nb, look)
      break
  }
}

function drawRock(c: Ctx, col: number, row: number, x: number, y: number, ts: number, look: MapLook): void {
  const stones = 1 + (hash(col, row, 40) > 0.55 ? 1 : 0)
  for (let s = 0; s < stones; s++) {
    const main = s === 0
    const cx = x + ts * (main ? 0.5 : 0.22 + hash(col, row, 41) * 0.56) + (hash(col, row, 42 + s) - 0.5) * ts * 0.12
    const cy = y + ts * (main ? 0.52 : 0.28 + hash(col, row, 43) * 0.5)
    const rad = ts * (main ? 0.4 + hash(col, row, 44) * 0.07 : 0.16 + hash(col, row, 45) * 0.06)
    const pts: [number, number][] = []
    const n = 9
    const rot = hash(col, row, 46 + s) * Math.PI
    for (let i = 0; i < n; i++) {
      const a = rot + (i / n) * Math.PI * 2
      const rr = rad * (0.78 + hash(col, row, 50 + i + s * 11) * 0.3)
      pts.push([cx + Math.cos(a) * rr, cy + Math.sin(a) * rr * 0.86])
    }
    const poly = (dx: number, dy: number, sc = 1) => {
      c.beginPath()
      pts.forEach(([px, py], i) => {
        const qx = cx + (px - cx) * sc + dx
        const qy = cy + (py - cy) * sc + dy
        if (i === 0) c.moveTo(qx, qy)
        else c.lineTo(qx, qy)
      })
      c.closePath()
    }
    c.fillStyle = 'rgba(2, 5, 10, 0.4)'
    c.beginPath()
    c.ellipse(cx + rad * 0.28, cy + rad * 0.62, rad * 1.02, rad * 0.4, 0, 0, Math.PI * 2)
    c.fill()
    if (main) {
      poly(ts * 0.04, ts * 0.07)
      c.fillStyle = look.blockFace
      c.fill()
    }
    poly(0, 0)
    const g = c.createLinearGradient(cx - rad, cy - rad, cx + rad * 0.6, cy + rad)
    g.addColorStop(0, look.blockHi)
    g.addColorStop(0.5, look.blockTop)
    g.addColorStop(1, look.blockFace)
    c.fillStyle = g
    c.fill()
    c.strokeStyle = 'rgba(8, 10, 14, 0.55)'
    c.lineWidth = 1
    c.stroke()
    poly(-rad * 0.1, -rad * 0.14, 0.55)
    c.fillStyle = hexA(look.blockHi, 0.3)
    c.fill()
    if (main) {
      c.strokeStyle = 'rgba(8, 10, 14, 0.55)'
      c.beginPath()
      const a0 = hash(col, row, 60) * Math.PI * 2
      c.moveTo(cx + Math.cos(a0) * rad * 0.15, cy + Math.sin(a0) * rad * 0.15)
      c.lineTo(cx + Math.cos(a0 + 0.6) * rad * 0.55, cy + Math.sin(a0 + 0.6) * rad * 0.5)
      c.lineTo(cx + Math.cos(a0 + 0.3) * rad * 0.85, cy + Math.sin(a0 + 0.3) * rad * 0.7)
      c.stroke()
    }
  }
}

/** Raised slab with a visible front face when the tile below is open ground. */
function blockBody(
  c: Ctx,
  x: number,
  y: number,
  ts: number,
  nb: Neighbors,
  look: MapLook,
  facePx = 7,
): { x0: number; y0: number; x1: number; y1: number } {
  const inset = 2
  const x0 = nb.w ? x : x + inset
  const x1 = nb.e ? x + ts : x + ts - inset
  const y0 = nb.n ? y : y + inset
  const bottom = nb.s ? y + ts : y + ts - inset
  const surfaceBottom = nb.s ? bottom : bottom - facePx

  if (!nb.s) {
    c.fillStyle = 'rgba(2, 5, 10, 0.34)'
    c.fillRect(x0 + 3, bottom, x1 - x0, 5)
  }
  c.fillStyle = look.blockTop
  c.fillRect(x0, y0, x1 - x0, surfaceBottom - y0)
  const g = c.createLinearGradient(0, y0, 0, surfaceBottom)
  g.addColorStop(0, hexA(look.blockHi, 0.35))
  g.addColorStop(0.4, 'rgba(0,0,0,0)')
  g.addColorStop(1, 'rgba(0,0,0,0.16)')
  c.fillStyle = g
  c.fillRect(x0, y0, x1 - x0, surfaceBottom - y0)
  if (!nb.s) {
    c.fillStyle = look.blockFace
    c.fillRect(x0, surfaceBottom, x1 - x0, facePx)
    c.fillStyle = 'rgba(0,0,0,0.3)'
    c.fillRect(x0, bottom - 2, x1 - x0, 2)
    c.fillStyle = hexA(look.blockHi, 0.18)
    c.fillRect(x0, surfaceBottom, x1 - x0, 1)
  }
  if (!nb.n) {
    c.fillStyle = look.blockHi
    c.fillRect(x0, y0, x1 - x0, 1.5)
  }
  if (!nb.w) {
    c.fillStyle = look.blockHi
    c.globalAlpha = 0.5
    c.fillRect(x0, y0, 1.2, surfaceBottom - y0)
    c.globalAlpha = 1
  }
  if (!nb.e) {
    c.fillStyle = 'rgba(0,0,0,0.28)'
    c.fillRect(x1 - 1.5, y0, 1.5, surfaceBottom - y0)
  }
  return { x0, y0, x1, y1: surfaceBottom }
}

function drawRidge(c: Ctx, col: number, row: number, x: number, y: number, ts: number, nb: Neighbors, look: MapLook): void {
  const r = blockBody(c, x, y, ts, nb, look, 9)
  const bands = 3
  for (let i = 1; i <= bands; i++) {
    const by = r.y0 + ((r.y1 - r.y0) * i) / (bands + 1) + (hash(col, row, 70 + i) - 0.5) * 3
    c.strokeStyle = i % 2 ? 'rgba(8, 12, 20, 0.44)' : hexA(look.blockHi, 0.18)
    c.lineWidth = 1
    c.beginPath()
    c.moveTo(r.x0, by)
    c.lineTo(r.x1, by + (hash(col, row, 80 + i) - 0.5) * 2)
    c.stroke()
  }
  c.fillStyle = 'rgba(8, 12, 20, 0.2)'
  c.fillRect(r.x0 + hash(col, row, 90) * (r.x1 - r.x0 - 6), r.y0 + 4 + hash(col, row, 91) * 6, 5, 2)
}

function drawAshlar(c: Ctx, row: number, x: number, y: number, ts: number, nb: Neighbors, look: MapLook): void {
  const r = blockBody(c, x, y, ts, nb, look, 8)
  const courses = 2
  const ch = (r.y1 - r.y0) / courses
  c.lineWidth = 1
  for (let i = 0; i < courses; i++) {
    const cy = r.y0 + i * ch
    const off = ((row + i) & 1) * (ts / 4)
    c.strokeStyle = 'rgba(6, 10, 18, 0.58)'
    if (i > 0) {
      c.beginPath()
      c.moveTo(r.x0, cy)
      c.lineTo(r.x1, cy)
      c.stroke()
    }
    for (let jx = x + ts / 2 - off; jx < r.x1; jx += ts / 2) {
      if (jx <= r.x0 + 1) continue
      c.beginPath()
      c.moveTo(jx, cy)
      c.lineTo(jx, cy + ch)
      c.stroke()
    }
    c.fillStyle = hexA(look.blockHi, 0.16)
    c.fillRect(r.x0, cy + 1, r.x1 - r.x0, 1)
  }
  if (!nb.n) {
    // Crenellation notches along the top of each wall run.
    c.fillStyle = 'rgba(6, 10, 16, 0.62)'
    for (const f of [0.16, 0.56]) c.fillRect(x + ts * f, r.y0 + 1.5, ts * 0.2, 4)
  }
}

function drawForge(c: Ctx, x: number, y: number, ts: number, nb: Neighbors, look: MapLook): void {
  const r = blockBody(c, x, y, ts, nb, look, 9)
  // Iron plates with riveted edges and a warm seam along the lower face.
  c.strokeStyle = 'rgba(8, 6, 8, 0.62)'
  c.lineWidth = 1
  const mx = (r.x0 + r.x1) / 2
  const my = (r.y0 + r.y1) / 2
  c.beginPath()
  c.moveTo(mx, r.y0 + 2)
  c.lineTo(mx, r.y1 - 2)
  c.stroke()
  c.fillStyle = hexA(look.blockHi, 0.18)
  c.fillRect(r.x0 + 2, my, r.x1 - r.x0 - 4, 1)
  const rivet = look.blockAccent
  for (const [rx, ry] of [
    [r.x0 + 4, r.y0 + 4],
    [r.x1 - 4, r.y0 + 4],
    [r.x0 + 4, r.y1 - 4],
    [r.x1 - 4, r.y1 - 4],
  ] as const) {
    c.fillStyle = 'rgba(10, 7, 7, 0.6)'
    c.beginPath()
    c.arc(rx, ry, 1.9, 0, Math.PI * 2)
    c.fill()
    c.fillStyle = hexA(rivet, 0.75)
    c.beginPath()
    c.arc(rx - 0.4, ry - 0.4, 1.1, 0, Math.PI * 2)
    c.fill()
  }
  c.fillStyle = hexA(look.blockAccent, 0.45)
  if (!nb.s) c.fillRect(r.x0 + 2, r.y1 + 1, r.x1 - r.x0 - 4, 1.5)
}

function drawPylon(c: Ctx, x: number, y: number, ts: number, nb: Neighbors, look: MapLook): void {
  const r = blockBody(c, x, y, ts, nb, look, 7)
  c.save()
  c.beginPath()
  c.rect(r.x0, r.y0, r.x1 - r.x0, r.y1 - r.y0)
  c.clip()
  const stripe = 4
  const edge = (ex: number, ey: number, ew: number, eh: number) => {
    c.fillStyle = 'rgba(8, 12, 14, 0.86)'
    c.fillRect(ex, ey, ew, eh)
    c.fillStyle = look.blockAccent
    c.save()
    c.beginPath()
    c.rect(ex, ey, ew, eh)
    c.clip()
    c.beginPath()
    for (let k = -ts; k < ts * 2; k += 10) {
      c.moveTo(ex + k, ey)
      c.lineTo(ex + k + 5, ey)
      c.lineTo(ex + k + 5 - eh, ey + eh)
      c.lineTo(ex + k - eh, ey + eh)
      c.closePath()
    }
    c.fill()
    c.restore()
  }
  if (!nb.n) edge(r.x0, r.y0, r.x1 - r.x0, stripe)
  if (!nb.s) edge(r.x0, r.y1 - stripe, r.x1 - r.x0, stripe)
  c.restore()

  const cx = x + ts / 2
  const cy = (r.y0 + r.y1) / 2
  c.fillStyle = 'rgba(0, 0, 0, 0.38)'
  c.beginPath()
  c.ellipse(cx + 2, cy + 3, ts * 0.22, ts * 0.14, 0, 0, Math.PI * 2)
  c.fill()
  c.fillStyle = 'rgba(10, 14, 16, 0.9)'
  c.strokeStyle = hexA(look.blockHi, 0.7)
  c.lineWidth = 1.2
  c.beginPath()
  c.arc(cx, cy, ts * 0.2, 0, Math.PI * 2)
  c.fill()
  c.stroke()
  const glow = c.createRadialGradient(cx, cy, 0, cx, cy, ts * 0.13)
  glow.addColorStop(0, '#fff4d0')
  glow.addColorStop(0.5, look.accentHi)
  glow.addColorStop(1, 'rgba(110, 74, 20, 0.8)')
  c.fillStyle = glow
  c.beginPath()
  c.arc(cx, cy, ts * 0.12, 0, Math.PI * 2)
  c.fill()
}

// ——— Map-specific environment details (painted once on the static layer) ———

function glow(c: Ctx, x: number, y: number, r: number, color: string, alpha = 0.5): void {
  const g = c.createRadialGradient(x, y, 0, x, y, r)
  g.addColorStop(0, hexA(color, alpha))
  g.addColorStop(1, hexA(color, 0))
  c.fillStyle = g
  c.beginPath()
  c.arc(x, y, r, 0, Math.PI * 2)
  c.fill()
}

function paintMapDetails(c: Ctx, map: MapDef, look: MapLook): void {
  const ts = map.tileSize
  const w = map.cols * ts
  const h = map.rows * ts
  const tile = (col: number, row: number) => tileAt(map, col, row)
  const blockedCells: { col: number; row: number; x: number; y: number }[] = []
  for (let row = 0; row < map.rows; row++) {
    for (let col = 0; col < map.cols; col++) {
      if (tile(col, row) === 'blocked') blockedCells.push({ col, row, x: col * ts, y: row * ts })
    }
  }

  switch (look.style) {
    case 'training': {
      for (const b of blockedCells) {
        const cx = b.x + ts / 2
        const cy = b.y + ts / 2
        const hsh = hash(b.col, b.row, 120)
        if (hsh > 0.66) drawTarget(c, cx + ts * 0.06, cy - ts * 0.02, ts * 0.24)
        else if (hsh < 0.32) drawCrate(c, cx - ts * 0.12, cy + ts * 0.06, ts * 0.3)
        else drawGrassClump(c, cx + ts * 0.18, cy - ts * 0.2, ts * 0.13, look)
      }
      // A training dummy and pennant on the central rock.
      const dummy = blockedCells[Math.floor(blockedCells.length / 2)]
      if (dummy) {
        drawBanner(c, dummy.x + ts * 0.74, dummy.y + ts * 0.12, ts * 0.34, '#c9a45c', '#2a2010')
        drawGlowPost(c, dummy.x + ts * 0.26, dummy.y + ts * 0.2, ts * 0.2, '#ffd98a')
      }
      for (let row = 0; row < map.rows; row++) {
        for (let col = 0; col < map.cols; col++) {
          if (tile(col, row) !== 'build' || hash(col, row, 141) < 0.8) continue
          const x = col * ts + ts * (0.2 + hash(col, row, 142) * 0.6)
          const y = row * ts + ts * (0.25 + hash(col, row, 143) * 0.55)
          c.fillStyle = 'rgba(232, 214, 152, 0.38)'
          c.beginPath()
          c.arc(x, y, 1.5, 0, Math.PI * 2)
          c.fill()
        }
      }
      break
    }
    case 'crossroads': {
      for (const b of blockedCells) {
        const hsh = hash(b.col, b.row, 150)
        if (hsh > 0.72) drawAwning(c, b.x + 3, b.y + 3, ts - 6, ts * 0.34, '#dba45e', '#3a2a1a')
        else if (hsh < 0.25) drawCrate(c, b.x + ts * 0.56, b.y + ts * 0.46, ts * 0.3)
      }
      const pillar = blockedCells.find((b) => b.col === 9 && b.row === 6) ?? blockedCells[0]
      if (pillar) drawSignpost(c, pillar.x + ts / 2, pillar.y + ts * 0.22, ts * 0.56, look.accentHi)
      // Warm lanterns at each corner block.
      for (const [col, row] of [
        [3, 1],
        [16, 1],
        [3, 12],
        [16, 12],
      ] as const) {
        if (tile(col, row) !== 'blocked') continue
        const x = col * ts + ts * 0.5
        const y = row * ts + ts * 0.26
        glow(c, x, y, ts * 0.45, '#ffbe6a', 0.4)
        c.fillStyle = '#ffe2a6'
        c.beginPath()
        c.arc(x, y, 2.4, 0, Math.PI * 2)
        c.fill()
      }
      for (let row = 0; row < map.rows; row++) {
        for (let col = 0; col < map.cols; col++) {
          if (tile(col, row) !== 'build' || hash(col, row, 161) < 0.86) continue
          const x = col * ts + ts * 0.5
          const y = row * ts + ts * (0.25 + hash(col, row, 162) * 0.5)
          c.strokeStyle = 'rgba(224, 190, 140, 0.16)'
          c.lineWidth = 1.5
          c.beginPath()
          c.moveTo(x - 6, y)
          c.lineTo(x + 6, y + 0.6)
          c.stroke()
        }
      }
      break
    }
    case 'switchback': {
      for (const b of blockedCells) {
        const nb = neighbors(map, b.col, b.row)
        const r = { x0: b.x + (nb.w ? 0 : 2), x1: b.x + ts - (nb.e ? 0 : 2), y0: b.y + (nb.n ? 0 : 2) }
        if (!nb.n) {
          // Snow cap sitting on the sunlit top edge of the ridge.
          c.fillStyle = 'rgba(236, 246, 252, 0.78)'
          c.beginPath()
          c.moveTo(r.x0 + 1, r.y0 + 1)
          c.lineTo(r.x1 - 1, r.y0 + 1)
          c.lineTo(r.x1 - 3, r.y0 + 3.4)
          c.lineTo(r.x0 + 4, r.y0 + 3.8)
          c.closePath()
          c.fill()
        }
        const hsh = hash(b.col, b.row, 170)
        if (hsh > 0.6) drawPine(c, b.x + ts * 0.5, b.y + ts * 0.56, ts * 0.34)
        else if (hsh < 0.2) drawPine(c, b.x + ts * 0.72, b.y + ts * 0.72, ts * 0.22)
      }
      for (let row = 0; row < map.rows; row++) {
        for (let col = 0; col < map.cols; col++) {
          if (tile(col, row) !== 'build' || hash(col, row, 181) < 0.88) continue
          const x = col * ts + ts * (0.2 + hash(col, row, 182) * 0.6)
          const y = row * ts + ts * (0.2 + hash(col, row, 183) * 0.6)
          c.fillStyle = 'rgba(224, 238, 250, 0.42)'
          c.beginPath()
          c.arc(x, y, 1.4, 0, Math.PI * 2)
          c.fill()
        }
      }
      break
    }
    case 'citadel': {
      for (const b of blockedCells) {
        const nb = neighbors(map, b.col, b.row)
        const hsh = hash(b.col, b.row, 190)
        const cx = b.x + ts / 2
        const cy = b.y + ts * 0.48
        if (hsh > 0.72) {
          drawBanner(c, b.x + ts * 0.2, b.y + ts * 0.16, ts * 0.46, '#5da9d6', '#e0bf76')
        } else if (hsh < 0.24) {
          glow(c, cx, cy, ts * 0.5, '#ffc66e', 0.42)
          c.fillStyle = '#caa25c'
          roundRectPath(c, cx - 5, cy + 3, 10, 5, 2)
          c.fill()
          c.fillStyle = '#ffe1a1'
          c.beginPath()
          c.moveTo(cx, cy - 7)
          c.quadraticCurveTo(cx + 5, cy, cx + 3, cy + 4)
          c.lineTo(cx - 3, cy + 4)
          c.quadraticCurveTo(cx - 5, cy, cx, cy - 7)
          c.fill()
        } else {
          // Arrow slit with a warm lamplight rim.
          c.fillStyle = 'rgba(6, 10, 16, 0.72)'
          roundRectPath(c, cx - 2, cy - 7, 4, 14, 2)
          c.fill()
          c.strokeStyle = 'rgba(224, 191, 118, 0.6)'
          c.lineWidth = 1
          c.beginPath()
          c.moveTo(cx - 5, cy - 6)
          c.lineTo(cx - 5, cy + 6)
          c.moveTo(cx + 5, cy - 6)
          c.lineTo(cx + 5, cy + 6)
          c.stroke()
        }
        if (!nb.n) {
          c.fillStyle = 'rgba(8, 12, 20, 0.5)'
          for (const f of [0.18, 0.58]) c.fillRect(b.x + ts * f, b.y + 2.5, ts * 0.2, 4)
        }
      }
      // Brass inlay diamonds on a few courtyard plots.
      for (let row = 0; row < map.rows; row++) {
        for (let col = 0; col < map.cols; col++) {
          if (tile(col, row) !== 'build' || hash(col, row, 201) < 0.92) continue
          const cx = col * ts + ts / 2
          const cy = row * ts + ts / 2
          c.strokeStyle = 'rgba(224, 191, 118, 0.16)'
          c.lineWidth = 1
          c.beginPath()
          c.moveTo(cx, cy - 6)
          c.lineTo(cx + 6, cy)
          c.lineTo(cx, cy + 6)
          c.lineTo(cx - 6, cy)
          c.closePath()
          c.stroke()
        }
      }
      break
    }
    case 'gauntlet': {
      for (const b of blockedCells) {
        const cx = b.x + ts / 2
        const cy = b.y + ts / 2
        const hsh = hash(b.col, b.row, 210)
        if (hsh > 0.62) {
          // Glowing ember crack across the basalt.
          c.save()
          c.strokeStyle = 'rgba(255, 138, 62, 0.85)'
          c.shadowColor = 'rgba(255, 120, 40, 0.8)'
          c.shadowBlur = 7
          c.lineWidth = 1.4
          c.beginPath()
          c.moveTo(b.x + ts * 0.2, b.y + ts * 0.34)
          c.lineTo(cx, b.y + ts * 0.48)
          c.lineTo(b.x + ts * 0.78, b.y + ts * 0.3)
          c.moveTo(cx, b.y + ts * 0.48)
          c.lineTo(b.x + ts * 0.62, b.y + ts * 0.68)
          c.stroke()
          c.restore()
        } else if (hsh < 0.28) {
          // Forge grate vent.
          c.fillStyle = 'rgba(8, 6, 8, 0.7)'
          roundRectPath(c, cx - ts * 0.24, cy - 2, ts * 0.48, ts * 0.34, 3)
          c.fill()
          c.strokeStyle = 'rgba(255, 150, 76, 0.75)'
          c.lineWidth = 1.5
          for (let i = 0; i < 4; i++) {
            c.beginPath()
            c.moveTo(cx - ts * 0.19 + i * ts * 0.125, cy + 1)
            c.lineTo(cx - ts * 0.19 + i * ts * 0.125, cy + ts * 0.24)
            c.stroke()
          }
          glow(c, cx, cy + ts * 0.1, ts * 0.42, '#ff8a3e', 0.34)
        } else {
          c.strokeStyle = 'rgba(255, 138, 62, 0.34)'
          c.lineWidth = 1
          c.beginPath()
          c.moveTo(b.x + ts * 0.22, b.y + ts * 0.68)
          c.lineTo(b.x + ts * 0.48, b.y + ts * 0.58)
          c.lineTo(b.x + ts * 0.76, b.y + ts * 0.7)
          c.stroke()
        }
      }
      for (let row = 0; row < map.rows; row++) {
        for (let col = 0; col < map.cols; col++) {
          if (tile(col, row) !== 'build' || hash(col, row, 221) < 0.9) continue
          const x = col * ts + ts * (0.25 + hash(col, row, 222) * 0.5)
          const y = row * ts + ts * (0.25 + hash(col, row, 223) * 0.5)
          glow(c, x, y, 5, '#ff9a52', 0.5)
        }
      }
      break
    }
    case 'duel': {
      // Sand arena: stone curb, brass rune line, rival banners and corner braziers.
      c.fillStyle = 'rgba(8, 12, 18, 0.72)'
      c.fillRect(0, 0, w, 5)
      c.fillRect(0, h - 5, w, 5)
      c.fillRect(0, 0, 5, h)
      c.fillRect(w - 5, 0, 5, h)
      c.strokeStyle = hexA(THEME.brass, 0.5)
      c.lineWidth = 1.2
      c.strokeRect(6.5, 6.5, w - 13, h - 13)
      const mid = w / 2
      c.save()
      c.strokeStyle = hexA(THEME.brass, 0.28)
      c.lineWidth = 2
      c.setLineDash([10, 10])
      c.beginPath()
      c.moveTo(mid, 12)
      c.lineTo(mid, h - 12)
      c.stroke()
      c.restore()
      c.strokeStyle = hexA(THEME.brass, 0.5)
      c.lineWidth = 1.5
      c.beginPath()
      c.arc(mid, h / 2, ts * 0.62, 0, Math.PI * 2)
      c.stroke()
      c.beginPath()
      c.arc(mid, h / 2, ts * 0.34, 0, Math.PI * 2)
      c.stroke()
      // Rival side banners along the top and bottom curb (blue left, orange right).
      const bannerXs = [0.14, 0.3, 0.7, 0.86]
      for (const fx of bannerXs) {
        const col = fx < 0.5 ? '#5da9d6' : '#e3863f'
        drawArenaBanner(c, w * fx, 5, 16, 22, col, THEME.brass)
        drawArenaBanner(c, w * fx, h - 5, 16, 22, col, THEME.brass, true)
      }
      for (const [cx, cy] of [
        [ts * 0.55, ts * 0.55],
        [w - ts * 0.55, ts * 0.55],
        [ts * 0.55, h - ts * 0.55],
        [w - ts * 0.55, h - ts * 0.55],
      ] as const) {
        glow(c, cx, cy, ts * 1.05, '#ffc66e', 0.42)
        c.fillStyle = '#2a1f18'
        c.strokeStyle = THEME.brass
        c.lineWidth = 1.2
        c.beginPath()
        c.ellipse(cx, cy + 4, 8, 4.5, 0, 0, Math.PI * 2)
        c.fill()
        c.stroke()
        c.fillStyle = '#ffe1a1'
        c.beginPath()
        c.moveTo(cx, cy - 9)
        c.quadraticCurveTo(cx + 5, cy, cx + 2, cy + 3)
        c.lineTo(cx - 2, cy + 3)
        c.quadraticCurveTo(cx - 5, cy, cx, cy - 9)
        c.fill()
      }
      // Sand ripples.
      c.strokeStyle = 'rgba(244, 222, 178, 0.13)'
      c.lineWidth = 1
      for (let row = 1; row < map.rows; row++) {
        for (let col = 0; col < map.cols; col++) {
          if (tile(col, row) === 'blocked' || hash(col, row, 231) < 0.72) continue
          const x = col * ts + 8 + hash(col, row, 232) * (ts - 24)
          const y = row * ts + 12 + hash(col, row, 233) * (ts - 24)
          c.beginPath()
          c.moveTo(x, y)
          c.quadraticCurveTo(x + 7, y - 2.5, x + 14, y)
          c.stroke()
        }
      }
      break
    }
    case 'flag': {
      // Dusk field: boundary rope line, relay lanterns, brass flag marks on pylons.
      c.save()
      c.strokeStyle = 'rgba(226, 240, 216, 0.22)'
      c.lineWidth = 2
      c.setLineDash([8, 7])
      c.strokeRect(4.5, 4.5, w - 9, h - 9)
      c.restore()
      for (const b of blockedCells) {
        const cx = b.x + ts / 2
        const cy = b.y + ts / 2
        glow(c, cx, cy, ts * 0.55, look.accentHi, 0.3)
        c.strokeStyle = hexA(look.accentHi, 0.85)
        c.lineWidth = 1.6
        c.beginPath()
        c.moveTo(cx, cy - ts * 0.22)
        c.lineTo(cx, cy)
        c.stroke()
        c.fillStyle = look.accentHi
        c.beginPath()
        c.moveTo(cx, cy - ts * 0.22)
        c.lineTo(cx + ts * 0.19, cy - ts * 0.15)
        c.lineTo(cx, cy - ts * 0.08)
        c.closePath()
        c.fill()
        if (hash(b.col, b.row, 240) > 0.52) drawGlowPost(c, b.x + ts * 0.16, b.y + ts * 0.1, ts * 0.2, '#ffe8ae')
      }
      for (let row = 0; row < map.rows; row++) {
        for (let col = 0; col < map.cols; col++) {
          if (tile(col, row) !== 'build') continue
          const hsh = hash(col, row, 251)
          if (hsh > 0.82) {
            const x = col * ts + ts * (0.2 + hash(col, row, 252) * 0.6)
            const y = row * ts + ts * (0.2 + hash(col, row, 253) * 0.6)
            glow(c, x, y, 6, '#dff5b0', 0.3)
            c.fillStyle = 'rgba(248, 240, 170, 0.8)'
            c.beginPath()
            c.arc(x, y, 1.2, 0, Math.PI * 2)
            c.fill()
          }
        }
      }
      break
    }
  }
}

function roundRectPath(c: Ctx, x: number, y: number, w: number, h: number, r: number): void {
  const rr = Math.max(0, Math.min(r, w / 2, h / 2))
  c.beginPath()
  c.moveTo(x + rr, y)
  c.lineTo(x + w - rr, y)
  c.quadraticCurveTo(x + w, y, x + w, y + rr)
  c.lineTo(x + w, y + h - rr)
  c.quadraticCurveTo(x + w, y + h, x + w - rr, y + h)
  c.lineTo(x + rr, y + h)
  c.quadraticCurveTo(x, y + h, x, y + h - rr)
  c.lineTo(x, y + rr)
  c.quadraticCurveTo(x, y, x + rr, y)
  c.closePath()
}

function drawTarget(c: Ctx, x: number, y: number, r: number): void {
  c.fillStyle = 'rgba(2, 5, 10, 0.3)'
  c.beginPath()
  c.ellipse(x + r * 0.28, y + r * 0.5, r * 1.05, r * 0.4, 0, 0, Math.PI * 2)
  c.fill()
  c.fillStyle = '#e8dcc0'
  c.strokeStyle = '#3a2f22'
  c.lineWidth = 1.2
  c.beginPath()
  c.arc(x, y, r, 0, Math.PI * 2)
  c.fill()
  c.stroke()
  c.strokeStyle = '#b85b42'
  c.lineWidth = r * 0.2
  c.beginPath()
  c.arc(x, y, r * 0.66, 0, Math.PI * 2)
  c.stroke()
  c.fillStyle = '#c9a45c'
  c.beginPath()
  c.arc(x, y, r * 0.24, 0, Math.PI * 2)
  c.fill()
}

function drawCrate(c: Ctx, x: number, y: number, s: number): void {
  c.fillStyle = 'rgba(2, 5, 10, 0.34)'
  c.fillRect(x + s * 0.16, y + s * 0.18, s, s)
  c.fillStyle = '#6f5637'
  c.strokeStyle = '#2c2013'
  c.lineWidth = 1
  c.fillRect(x, y, s, s)
  c.strokeRect(x + 0.5, y + 0.5, s - 1, s - 1)
  c.strokeStyle = 'rgba(240, 214, 150, 0.3)'
  c.beginPath()
  c.moveTo(x + 1.5, y + 1.5)
  c.lineTo(x + s - 1.5, y + s - 1.5)
  c.moveTo(x + s - 1.5, y + 1.5)
  c.lineTo(x + 1.5, y + s - 1.5)
  c.stroke()
}

function drawGrassClump(c: Ctx, x: number, y: number, r: number, look: MapLook): void {
  c.strokeStyle = hexA(look.buildTop, 0.65)
  c.lineWidth = 1.1
  for (let i = -2; i <= 2; i++) {
    c.beginPath()
    c.moveTo(x + i * r * 0.28, y + r * 0.6)
    c.lineTo(x + i * r * 0.5, y - r * 0.5 - Math.abs(i) * r * 0.12)
    c.stroke()
  }
}

function drawBanner(c: Ctx, x: number, y: number, len: number, color: string, trim: string): void {
  c.strokeStyle = '#3a2c1c'
  c.lineWidth = 2
  c.beginPath()
  c.moveTo(x, y)
  c.lineTo(x, y + len)
  c.stroke()
  c.fillStyle = color
  c.beginPath()
  c.moveTo(x, y)
  c.lineTo(x + len * 0.62, y + len * 0.16)
  c.lineTo(x, y + len * 0.34)
  c.closePath()
  c.fill()
  c.strokeStyle = trim
  c.lineWidth = 1
  c.stroke()
}

function drawArenaBanner(c: Ctx, x: number, y: number, w: number, h: number, color: string, trim: string, up = false): void {
  const dir = up ? -1 : 1
  c.fillStyle = color
  c.strokeStyle = trim
  c.lineWidth = 1
  c.beginPath()
  c.moveTo(x - w / 2, y)
  c.lineTo(x + w / 2, y)
  c.lineTo(x + w / 2, y + dir * h * 0.7)
  c.lineTo(x, y + dir * h)
  c.lineTo(x - w / 2, y + dir * h * 0.7)
  c.closePath()
  c.fill()
  c.stroke()
}

function drawPine(c: Ctx, x: number, y: number, h: number): void {
  c.fillStyle = 'rgba(2, 5, 10, 0.34)'
  c.beginPath()
  c.ellipse(x + h * 0.22, y + h * 0.1, h * 0.42, h * 0.16, 0, 0, Math.PI * 2)
  c.fill()
  c.fillStyle = '#3c2f22'
  c.fillRect(x - h * 0.06, y - h * 0.1, h * 0.12, h * 0.34)
  for (let i = 0; i < 3; i++) {
    const yy = y - h * 0.05 - i * h * 0.26
    const ww = h * (0.36 - i * 0.07)
    c.fillStyle = i === 2 ? '#4f7d68' : i === 1 ? '#355e52' : '#27473f'
    c.beginPath()
    c.moveTo(x, yy - h * 0.42)
    c.lineTo(x + ww, yy)
    c.lineTo(x - ww, yy)
    c.closePath()
    c.fill()
  }
  c.fillStyle = 'rgba(235, 246, 252, 0.75)'
  c.beginPath()
  c.moveTo(x, y - h * 1.1)
  c.lineTo(x + h * 0.1, y - h * 0.92)
  c.lineTo(x - h * 0.1, y - h * 0.92)
  c.closePath()
  c.fill()
}

function drawSignpost(c: Ctx, x: number, y: number, h: number, color: string): void {
  c.fillStyle = 'rgba(2, 5, 10, 0.3)'
  c.beginPath()
  c.ellipse(x + 5, y + h - 1, 8, 3, 0, 0, Math.PI * 2)
  c.fill()
  c.fillStyle = '#3a2a1a'
  c.fillRect(x - 2, y, 4, h)
  c.fillStyle = '#d9b77a'
  c.strokeStyle = '#4a3420'
  c.lineWidth = 1
  c.beginPath()
  c.moveTo(x - 13, y + 3)
  c.lineTo(x + 12, y + 3)
  c.lineTo(x + 17, y + 8)
  c.lineTo(x + 12, y + 13)
  c.lineTo(x - 13, y + 13)
  c.closePath()
  c.fill()
  c.stroke()
  c.fillStyle = '#8b5c35'
  c.beginPath()
  c.moveTo(x + 12, y + 19)
  c.lineTo(x - 11, y + 19)
  c.lineTo(x - 15, y + 23)
  c.lineTo(x - 11, y + 27)
  c.lineTo(x + 12, y + 27)
  c.closePath()
  c.fill()
  c.stroke()
  c.fillStyle = color
  c.beginPath()
  c.arc(x, y + 2, 2.2, 0, Math.PI * 2)
  c.fill()
}

function drawAwning(c: Ctx, x: number, y: number, w: number, h: number, c1: string, c2: string): void {
  c.fillStyle = 'rgba(2, 5, 10, 0.3)'
  c.fillRect(x + 3, y + 4, w, h)
  const stripes = 5
  for (let i = 0; i < stripes; i++) {
    c.fillStyle = i % 2 ? c1 : c2
    c.fillRect(x + (i * w) / stripes, y, w / stripes, h)
  }
  c.strokeStyle = 'rgba(20, 12, 8, 0.55)'
  c.lineWidth = 1
  c.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1)
  c.fillStyle = 'rgba(20, 12, 8, 0.34)'
  for (let i = 1; i < stripes; i += 2) c.fillRect(x + (i * w) / stripes, y + h, w / stripes, 3)
}

function drawGlowPost(c: Ctx, x: number, y: number, h: number, color: string): void {
  glow(c, x, y - h, h * 1.1, color, 0.5)
  c.fillStyle = '#2f2418'
  c.fillRect(x - 1.4, y - h, 2.8, h)
  c.fillStyle = color
  c.beginPath()
  c.arc(x, y - h, 3, 0, Math.PI * 2)
  c.fill()
  c.strokeStyle = 'rgba(40, 28, 14, 0.8)'
  c.lineWidth = 1
  c.beginPath()
  c.arc(x, y - h, 3, 0, Math.PI * 2)
  c.stroke()
}

export function drawPortal(
  ctx: Ctx,
  map: MapDef,
  col: number,
  row: number,
  kind: 'spawn' | 'exit',
  elapsed: number,
  pal: PathPalette,
  duel: boolean,
): void {
  const ts = map.tileSize
  const x = col * ts
  const y = row * ts
  const isSpawn = kind === 'spawn'
  const accent = isSpawn ? pal.spawn : pal.exit
  const dark = isSpawn ? pal.spawnDark : pal.exitDark
  const facing = col < map.cols / 2 ? 1 : -1
  const pulse = 0.5 + 0.5 * Math.sin(elapsed * 2.6 + (isSpawn ? 0 : Math.PI))
  const label = duel ? (isSpawn ? 'YOU' : 'AI') : isSpawn ? 'IN' : 'OUT'

  ctx.save()
  ctx.fillStyle = '#10130d'
  ctx.fillRect(x, y, ts, ts)

  // Light spills from the board-facing edge of the portal onto the playfield.
  const boardEdgeX = facing > 0 ? x + ts : x
  const spill = ctx.createLinearGradient(boardEdgeX, 0, boardEdgeX + facing * ts * 1.1, 0)
  spill.addColorStop(0, hexA(accent, 0.1 + pulse * 0.1))
  spill.addColorStop(1, hexA(accent, 0))
  ctx.fillStyle = spill
  ctx.fillRect(facing > 0 ? x + ts : x - ts * 1.1, y + 2, ts * 1.1, ts - 4)

  const mouthX = facing > 0 ? x + ts * 0.35 : x + ts * 0.65
  const bg = ctx.createRadialGradient(mouthX, y + ts / 2, 2, mouthX, y + ts / 2, ts * 0.95)
  bg.addColorStop(0, hexA(accent, 0.5 + pulse * 0.3))
  bg.addColorStop(0.55, hexA(accent, 0.16 + pulse * 0.08))
  bg.addColorStop(1, dark)
  ctx.fillStyle = bg
  ctx.fillRect(x + 2, y + 2, ts - 4, ts - 4)

  const fx = x + 3
  const fw = ts - 6
  ctx.lineWidth = 3
  ctx.strokeStyle = '#59616c'
  if (pal.dashed) ctx.setLineDash([6, 4])
  ctx.strokeRect(fx, y + 3, fw, ts - 6)
  ctx.setLineDash([])
  ctx.lineWidth = 1.2
  ctx.strokeStyle = hexA(accent, 0.75 + pulse * 0.25)
  if (pal.dashed) ctx.setLineDash([3, 3])
  ctx.strokeRect(fx + 2.5, y + 5.5, fw - 5, ts - 11)
  ctx.setLineDash([])

  ctx.fillStyle = '#7b8490'
  for (const [bx, by] of [
    [fx + 1, y + 4],
    [fx + fw - 1, y + 4],
    [fx + 1, y + ts - 4],
    [fx + fw - 1, y + ts - 4],
  ] as const) {
    ctx.beginPath()
    ctx.arc(bx, by, 1.3, 0, Math.PI * 2)
    ctx.fill()
  }

  const phase = (elapsed * 0.9) % 1
  for (let i = 0; i < 2; i++) {
    const t = (phase + i * 0.5) % 1
    const px = mouthX + facing * (ts * 0.12 + t * ts * 0.7)
    ctx.strokeStyle = hexA(accent, (1 - t) * 0.55)
    ctx.lineWidth = 1.6
    ctx.beginPath()
    const base = facing > 0 ? 0 : Math.PI
    ctx.arc(px, y + ts / 2, ts * (0.1 + t * 0.18), base - Math.PI * 0.45, base + Math.PI * 0.45)
    ctx.stroke()
  }

  const flowDir = isSpawn ? facing : -facing
  const cx = x + ts / 2
  const cy = y + ts * 0.42
  ctx.strokeStyle = hexA('#f4f6e8', 0.55 + pulse * 0.35)
  ctx.lineWidth = 1.8
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  for (const off of [-0.1, 0.1]) {
    const ax = cx + off * ts * flowDir
    ctx.beginPath()
    ctx.moveTo(ax - flowDir * ts * 0.07, cy - ts * 0.12)
    ctx.lineTo(ax + flowDir * ts * 0.05, cy)
    ctx.lineTo(ax - flowDir * ts * 0.07, cy + ts * 0.12)
    ctx.stroke()
  }

  ctx.fillStyle = 'rgba(8, 10, 8, 0.7)'
  ctx.font = '700 10px "Barlow Condensed", "IBM Plex Sans", system-ui, sans-serif'
  const tw = ctx.measureText(label).width + 8
  ctx.beginPath()
  ctx.roundRect(cx - tw / 2, y + ts * 0.7, tw, 12, 3)
  ctx.fill()
  ctx.fillStyle = '#eef2dc'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(label, cx, y + ts * 0.7 + 6.5)
  ctx.restore()
}

/** Chevrons marching along the route; speed scales with the path so direction reads at a glance. */
export function drawRouteChevrons(
  ctx: Ctx,
  path: { x: number; y: number }[],
  elapsed: number,
  size: number,
  color: string,
  spacing = 30,
  lineWidth = 1.7,
): void {
  if (path.length < 2) return
  const offset = (elapsed * 28) % spacing
  let next = spacing - offset
  let travelled = 0
  ctx.save()
  ctx.strokeStyle = color
  ctx.lineWidth = lineWidth
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1]!
    const b = path[i]!
    const len = Math.hypot(b.x - a.x, b.y - a.y)
    if (len < 0.001) continue
    const ang = Math.atan2(b.y - a.y, b.x - a.x)
    while (next <= travelled + len) {
      const t = (next - travelled) / len
      const px = a.x + (b.x - a.x) * t
      const py = a.y + (b.y - a.y) * t
      ctx.save()
      ctx.translate(px, py)
      ctx.rotate(ang)
      ctx.beginPath()
      ctx.moveTo(-size * 0.6, -size)
      ctx.lineTo(size * 0.45, 0)
      ctx.lineTo(-size * 0.6, size)
      ctx.stroke()
      ctx.restore()
      next += spacing
    }
    travelled += len
  }
  ctx.restore()
}

/** Dashed air guide along the flyer (terrain-only) polyline. */
export function drawAirCorridor(
  ctx: Ctx,
  path: { x: number; y: number }[],
  elapsed: number,
): void {
  if (path.length < 2) return
  ctx.save()
  ctx.strokeStyle = 'rgba(190, 214, 232, 0.22)'
  ctx.lineWidth = 1.2
  ctx.setLineDash([2, 9])
  ctx.lineDashOffset = -elapsed * 14
  ctx.lineJoin = 'round'
  ctx.beginPath()
  ctx.moveTo(path[0]!.x, path[0]!.y)
  for (let i = 1; i < path.length; i++) ctx.lineTo(path[i]!.x, path[i]!.y)
  ctx.stroke()
  ctx.restore()
}

export function hexA(hex: string, alpha: number): string {
  const h = hex.replace('#', '')
  const full = h.length === 3 ? h.split('').map((ch) => ch + ch).join('') : h
  const r = parseInt(full.slice(0, 2), 16)
  const g = parseInt(full.slice(2, 4), 16)
  const b = parseInt(full.slice(4, 6), 16)
  return `rgba(${r}, ${g}, ${b}, ${Math.max(0, Math.min(1, alpha))})`
}
