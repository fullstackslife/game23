import { tileAt } from '../content/maps'
import { canvasPixelRatio } from '../core/dpr'
import type { MapDef } from '../core/types'
import type { PathStyle } from '../ui/settings'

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

type TerrainStyle = 'rock' | 'ridge' | 'ashlar' | 'trench' | 'pylon'

function terrainStyle(mapId: string): TerrainStyle {
  switch (mapId) {
    case 'citadel':
      return 'ashlar'
    case 'gauntlet':
      return 'trench'
    case 'flagField':
      return 'pylon'
    case 'switchback':
      return 'ridge'
    default:
      return 'rock'
  }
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
  const style = terrainStyle(map.id)

  c.fillStyle = '#0d120c'
  c.fillRect(0, 0, cols * ts, rows * ts)

  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      const t = tileAt(map, col, row)
      if (t === 'build') drawBuildTile(c, col, row, ts, versus, mid)
      else if (t === 'blocked') drawGround(c, col, row, ts)
    }
  }
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      if (tileAt(map, col, row) !== 'blocked') continue
      drawBlockedTile(c, style, map, col, row, ts)
    }
  }

  if (versus) {
    c.save()
    c.strokeStyle = 'rgba(236, 240, 220, 0.16)'
    c.lineWidth = 1.5
    c.setLineDash([5, 7])
    c.beginPath()
    c.moveTo(mid * ts + 0.5, 0)
    c.lineTo(mid * ts + 0.5, rows * ts)
    c.stroke()
    c.restore()
  }

  const w = cols * ts
  const h = rows * ts
  const vig = c.createRadialGradient(w / 2, h / 2, h * 0.35, w / 2, h / 2, w * 0.62)
  vig.addColorStop(0, 'rgba(0,0,0,0)')
  vig.addColorStop(1, 'rgba(0,0,0,0.26)')
  c.fillStyle = vig
  c.fillRect(0, 0, w, h)
}

function drawBuildTile(c: Ctx, col: number, row: number, ts: number, versus: boolean, mid: number): void {
  const x = col * ts
  const y = row * ts
  const checker = (col + row) & 1
  // Dark joints separate plots; buildable ground is clearly lighter than blocked earth.
  c.fillStyle = '#0f140d'
  c.fillRect(x, y, ts, ts)

  c.fillStyle = checker ? '#34432f' : '#374732'
  c.fillRect(x + 1, y + 1, ts - 2, ts - 2)

  const g = c.createLinearGradient(0, y, 0, y + ts)
  g.addColorStop(0, 'rgba(228, 244, 198, 0.12)')
  g.addColorStop(0.45, 'rgba(0,0,0,0)')
  g.addColorStop(1, 'rgba(0,0,0,0.24)')
  c.fillStyle = g
  c.fillRect(x + 1, y + 1, ts - 2, ts - 2)

  if (versus) {
    c.fillStyle = col < mid ? 'rgba(96, 158, 214, 0.17)' : 'rgba(222, 156, 84, 0.16)'
    c.fillRect(x + 1, y + 1, ts - 2, ts - 2)
  }

  // Raised top lip and shaded foot give each plot a readable edge.
  c.fillStyle = 'rgba(236, 246, 210, 0.2)'
  c.fillRect(x + 1, y + 1, ts - 2, 1.5)
  c.fillStyle = 'rgba(232, 242, 206, 0.09)'
  c.fillRect(x + 1, y + 2, 1.5, ts - 4)
  c.fillStyle = 'rgba(0,0,0,0.4)'
  c.fillRect(x + 1, y + ts - 3, ts - 2, 2)
  c.fillStyle = 'rgba(0,0,0,0.22)'
  c.fillRect(x + ts - 2, y + 2, 1.5, ts - 4)

  // Inset plot outline + brighter corner brackets mark every tile as buildable.
  c.strokeStyle = 'rgba(226, 240, 196, 0.08)'
  c.lineWidth = 1
  c.strokeRect(x + 4.5, y + 4.5, ts - 9, ts - 9)
  c.strokeStyle = 'rgba(220, 236, 190, 0.3)'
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
    c.fillStyle = i % 2 ? 'rgba(236, 244, 210, 0.09)' : 'rgba(0, 0, 0, 0.14)'
    c.fillRect(px, py, 2.5, 1.5)
  }
  // A few grass strokes break up the flat fill.
  const tufts = 1 + Math.floor(hash(col, row, 31) * 2)
  for (let i = 0; i < tufts; i++) {
    const gx = x + 8 + hash(col, row, 32 + i) * (ts - 16)
    const gy = y + 10 + hash(col, row, 36 + i) * (ts - 20)
    c.strokeStyle = i % 2 ? 'rgba(178, 204, 142, 0.22)' : 'rgba(160, 188, 124, 0.16)'
    c.lineWidth = 1
    c.beginPath()
    c.moveTo(gx, gy + 2.5)
    c.lineTo(gx - 1.5, gy - 1)
    c.moveTo(gx, gy + 2.5)
    c.lineTo(gx + 1.5, gy - 1.5)
    c.stroke()
  }
}

function drawGround(c: Ctx, col: number, row: number, ts: number): void {
  const x = col * ts
  const y = row * ts
  // Impassable earth: much darker than build plots so rock blocks read immediately.
  c.fillStyle = '#0f140c'
  c.fillRect(x, y, ts, ts)
  c.fillStyle = 'rgba(0,0,0,0.34)'
  c.fillRect(x, y, ts, ts)
  const h = hash(col, row, 5)
  c.fillStyle = 'rgba(210, 224, 170, 0.04)'
  c.fillRect(x + 4 + h * (ts - 12), y + 4 + hash(col, row, 6) * (ts - 12), 3, 2)
  c.strokeStyle = 'rgba(0,0,0,0.35)'
  c.lineWidth = 1
  c.strokeRect(x + 0.5, y + 0.5, ts - 1, ts - 1)
}

function drawBlockedTile(c: Ctx, style: TerrainStyle, map: MapDef, col: number, row: number, ts: number): void {
  const nb = neighbors(map, col, row)
  const x = col * ts
  const y = row * ts
  switch (style) {
    case 'rock':
      drawRock(c, col, row, x, y, ts)
      break
    case 'ridge':
      drawRidge(c, col, row, x, y, ts, nb)
      break
    case 'ashlar':
      drawAshlar(c, row, x, y, ts, nb)
      break
    case 'trench':
      drawTrench(c, col, row, x, y, ts, nb)
      break
    case 'pylon':
      drawPylon(c, x, y, ts, nb)
      break
  }
}

function drawRock(c: Ctx, col: number, row: number, x: number, y: number, ts: number): void {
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
    c.fillStyle = 'rgba(0,0,0,0.38)'
    c.beginPath()
    c.ellipse(cx + 2, cy + rad * 0.78, rad * 1.02, rad * 0.4, 0, 0, Math.PI * 2)
    c.fill()
    poly(0, 3)
    c.fillStyle = '#34322a'
    c.fill()
    poly(0, 0)
    const g = c.createLinearGradient(cx - rad, cy - rad, cx + rad * 0.6, cy + rad)
    g.addColorStop(0, '#8a8672')
    g.addColorStop(0.5, '#64614f')
    g.addColorStop(1, '#46443a')
    c.fillStyle = g
    c.fill()
    c.strokeStyle = 'rgba(20, 18, 12, 0.55)'
    c.lineWidth = 1
    c.stroke()
    poly(-rad * 0.1, -rad * 0.14, 0.55)
    c.fillStyle = 'rgba(214, 208, 176, 0.2)'
    c.fill()
    if (main) {
      c.strokeStyle = 'rgba(16, 14, 10, 0.55)'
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
  top: string,
  face: string,
  edgeHi: string,
  facePx = 7,
): { x0: number; y0: number; x1: number; y1: number } {
  const inset = 2
  const x0 = nb.w ? x : x + inset
  const x1 = nb.e ? x + ts : x + ts - inset
  const y0 = nb.n ? y : y + inset
  const bottom = nb.s ? y + ts : y + ts - inset
  const surfaceBottom = nb.s ? bottom : bottom - facePx

  if (!nb.s) {
    c.fillStyle = 'rgba(0,0,0,0.3)'
    c.fillRect(x0 + 2, bottom, x1 - x0, 5)
  }
  c.fillStyle = top
  c.fillRect(x0, y0, x1 - x0, surfaceBottom - y0)
  const g = c.createLinearGradient(0, y0, 0, surfaceBottom)
  g.addColorStop(0, 'rgba(255,255,255,0.1)')
  g.addColorStop(1, 'rgba(0,0,0,0.12)')
  c.fillStyle = g
  c.fillRect(x0, y0, x1 - x0, surfaceBottom - y0)
  if (!nb.s) {
    c.fillStyle = face
    c.fillRect(x0, surfaceBottom, x1 - x0, facePx)
    c.fillStyle = 'rgba(0,0,0,0.28)'
    c.fillRect(x0, bottom - 2, x1 - x0, 2)
    c.fillStyle = 'rgba(255,255,255,0.08)'
    c.fillRect(x0, surfaceBottom, x1 - x0, 1)
  }
  if (!nb.n) {
    c.fillStyle = edgeHi
    c.fillRect(x0, y0, x1 - x0, 1.5)
  }
  if (!nb.w) {
    c.fillStyle = edgeHi
    c.globalAlpha = 0.55
    c.fillRect(x0, y0, 1.2, surfaceBottom - y0)
    c.globalAlpha = 1
  }
  if (!nb.e) {
    c.fillStyle = 'rgba(0,0,0,0.25)'
    c.fillRect(x1 - 1.5, y0, 1.5, surfaceBottom - y0)
  }
  return { x0, y0, x1, y1: surfaceBottom }
}

function drawRidge(c: Ctx, col: number, row: number, x: number, y: number, ts: number, nb: Neighbors): void {
  const r = blockBody(c, x, y, ts, nb, '#5d5b4b', '#3b392f', 'rgba(224, 218, 184, 0.45)', 9)
  const bands = 3
  for (let i = 1; i <= bands; i++) {
    const by = r.y0 + ((r.y1 - r.y0) * i) / (bands + 1) + (hash(col, row, 70 + i) - 0.5) * 3
    c.strokeStyle = i % 2 ? 'rgba(24, 22, 16, 0.4)' : 'rgba(228, 222, 190, 0.12)'
    c.lineWidth = 1
    c.beginPath()
    c.moveTo(r.x0, by)
    c.lineTo(r.x1, by + (hash(col, row, 80 + i) - 0.5) * 2)
    c.stroke()
  }
  c.fillStyle = 'rgba(20, 18, 12, 0.18)'
  c.fillRect(r.x0 + hash(col, row, 90) * (r.x1 - r.x0 - 6), r.y0 + 4 + hash(col, row, 91) * 6, 5, 2)
}

function drawAshlar(c: Ctx, row: number, x: number, y: number, ts: number, nb: Neighbors): void {
  const r = blockBody(c, x, y, ts, nb, '#58606e', '#363c48', 'rgba(222, 230, 244, 0.5)', 8)
  const courses = 2
  const ch = (r.y1 - r.y0) / courses
  c.lineWidth = 1
  for (let i = 0; i < courses; i++) {
    const cy = r.y0 + i * ch
    const off = ((row + i) & 1) * (ts / 4)
    c.strokeStyle = 'rgba(16, 20, 28, 0.55)'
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
    c.fillStyle = 'rgba(255,255,255,0.07)'
    c.fillRect(r.x0, cy + 1, r.x1 - r.x0, 1)
  }
  if (!nb.n) {
    c.fillStyle = 'rgba(8, 10, 14, 0.5)'
    for (const f of [0.18, 0.58]) c.fillRect(x + ts * f, r.y0 + 1.5, ts * 0.22, 4)
  }
}

function drawTrench(c: Ctx, col: number, row: number, x: number, y: number, ts: number, nb: Neighbors): void {
  c.fillStyle = '#0e100b'
  c.fillRect(x, y, ts, ts)
  const planks = 5
  const ph = ts / planks
  for (let i = 0; i < planks; i++) {
    c.fillStyle = (i + col) & 1 ? '#1d2016' : '#171a11'
    c.fillRect(x, y + i * ph, ts, ph - 1)
  }
  c.fillStyle = 'rgba(0,0,0,0.5)'
  const sx = x + hash(col, row, 100) * ts * 0.6
  c.fillRect(sx, y, 1, ts)

  const shade = c.createLinearGradient(0, y, 0, y + ts)
  shade.addColorStop(0, nb.n ? 'rgba(0,0,0,0)' : 'rgba(0,0,0,0.5)')
  shade.addColorStop(0.4, 'rgba(0,0,0,0)')
  shade.addColorStop(1, 'rgba(0,0,0,0.12)')
  c.fillStyle = shade
  c.fillRect(x, y, ts, ts)

  const lip = 5
  const sandbag = (bx: number, by: number, bw: number, bh: number, i: number) => {
    c.fillStyle = i % 2 ? '#7a7048' : '#6a6140'
    c.beginPath()
    c.ellipse(bx + bw / 2, by + bh / 2, bw / 2, bh / 2, 0, 0, Math.PI * 2)
    c.fill()
    c.fillStyle = 'rgba(255, 244, 200, 0.16)'
    c.fillRect(bx + bw * 0.2, by + 0.5, bw * 0.5, 1)
    c.strokeStyle = 'rgba(20, 16, 6, 0.5)'
    c.lineWidth = 0.8
    c.stroke()
  }
  if (!nb.n) for (let i = 0; i < 4; i++) sandbag(x + i * (ts / 4) + 0.5, y, ts / 4 - 1, lip + 1, i + row)
  if (!nb.s) for (let i = 0; i < 4; i++) sandbag(x + i * (ts / 4) + 0.5, y + ts - lip - 1, ts / 4 - 1, lip + 1, i + col)
  if (!nb.w) for (let i = 0; i < 4; i++) sandbag(x, y + i * (ts / 4) + 0.5, lip + 1, ts / 4 - 1, i + row)
  if (!nb.e) for (let i = 0; i < 4; i++) sandbag(x + ts - lip - 1, y + i * (ts / 4) + 0.5, lip + 1, ts / 4 - 1, i + col)
}

function drawPylon(c: Ctx, x: number, y: number, ts: number, nb: Neighbors): void {
  const r = blockBody(c, x, y, ts, nb, '#474c53', '#2b2f35', 'rgba(220, 226, 236, 0.4)', 7)
  c.save()
  c.beginPath()
  c.rect(r.x0, r.y0, r.x1 - r.x0, r.y1 - r.y0)
  c.clip()
  const stripe = 4
  const edge = (ex: number, ey: number, ew: number, eh: number) => {
    c.fillStyle = '#1c1f24'
    c.fillRect(ex, ey, ew, eh)
    c.fillStyle = '#d3a23e'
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
  c.fillStyle = 'rgba(0,0,0,0.35)'
  c.beginPath()
  c.ellipse(cx + 1.5, cy + 2.5, ts * 0.22, ts * 0.14, 0, 0, Math.PI * 2)
  c.fill()
  c.fillStyle = '#2a2d33'
  c.strokeStyle = '#6b727c'
  c.lineWidth = 1.2
  c.beginPath()
  c.arc(cx, cy, ts * 0.2, 0, Math.PI * 2)
  c.fill()
  c.stroke()
  const glow = c.createRadialGradient(cx, cy, 0, cx, cy, ts * 0.13)
  glow.addColorStop(0, '#ffe9a8')
  glow.addColorStop(0.5, '#e0a94a')
  glow.addColorStop(1, '#6e4a14')
  c.fillStyle = glow
  c.beginPath()
  c.arc(cx, cy, ts * 0.12, 0, Math.PI * 2)
  c.fill()
}

/** Lit portal mouth: stone frame, pulsing inner glow, light spilling onto the board. */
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
