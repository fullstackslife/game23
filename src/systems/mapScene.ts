import { ENEMIES } from '../content/enemies'
import type { EnemyId, MapDef, TowerId } from '../core/types'
import { mapLook, type MapLook } from './mapLooks'
import { computeRoute, findSpawnExit, tileCenter } from './pathfind'
import { drawEnemyShape, drawTowerIcon } from './silhouettes'

interface SceneOpts {
  hero?: boolean
  radius?: number
}

const cache = new Map<string, HTMLCanvasElement>()
const MAX_CACHE = 14
const TOWER_MIX: [TowerId, string, string][] = [
  ['basic', '#5da9d6', '#e8c987'],
  ['splash', '#e3863f', '#ffdca3'],
  ['slow', '#8e7cc3', '#d4c4ff'],
]
const ENEMY_MIX: EnemyId[] = ['grunt', 'fast', 'tank', 'armored', 'flyer']

/**
 * Illustrated scene preview for menu cards: skyline, light, the real map board with blocked
 * terrain, route, portals, towers and troops. Cached offscreen so redraws stay cheap.
 */
export function drawMapSceneArt(
  ctx: CanvasRenderingContext2D,
  map: MapDef,
  x: number,
  y: number,
  w: number,
  h: number,
  opts: SceneOpts = {},
): void {
  const radius = opts.radius ?? 12
  const rw = Math.max(1, Math.round(w))
  const rh = Math.max(1, Math.round(h))
  const look = mapLook(map.id)

  ctx.save()
  roundedClip(ctx, x, y, w, h, radius)
  if (typeof document === 'undefined') {
    const g = ctx.createLinearGradient(0, y, 0, y + h)
    g.addColorStop(0, look.skyMid)
    g.addColorStop(1, look.ground)
    ctx.fillStyle = g
    ctx.fillRect(x, y, w, h)
    ctx.restore()
    return
  }

  const ratio = Math.min(2, typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1)
  const key = `${map.id}|${rw}x${rh}|${ratio}|${opts.hero ? 'h' : 'c'}`
  let canvas = cache.get(key)
  if (!canvas) {
    canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(rw * ratio))
    canvas.height = Math.max(1, Math.round(rh * ratio))
    const octx = canvas.getContext('2d')
    if (!octx) {
      ctx.restore()
      return
    }
    octx.scale(ratio, ratio)
    paintScene(octx, map, look, rw, rh, !!opts.hero)
    if (cache.size >= MAX_CACHE) {
      const first = cache.keys().next().value
      if (first != null) cache.delete(first)
    }
    cache.set(key, canvas)
  }
  ctx.drawImage(canvas, x, y, w, h)
  ctx.restore()
}

function roundedClip(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  const rr = Math.max(0, Math.min(r, w / 2, h / 2))
  ctx.beginPath()
  ctx.moveTo(x + rr, y)
  ctx.lineTo(x + w - rr, y)
  ctx.quadraticCurveTo(x + w, y, x + w, y + rr)
  ctx.lineTo(x + w, y + h - rr)
  ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h)
  ctx.lineTo(x + rr, y + h)
  ctx.quadraticCurveTo(x, y + h, x, y + h - rr)
  ctx.lineTo(x, y + rr)
  ctx.quadraticCurveTo(x, y, x + rr, y)
  ctx.closePath()
  ctx.clip()
}

function paintScene(
  c: CanvasRenderingContext2D,
  map: MapDef,
  look: MapLook,
  w: number,
  h: number,
  hero: boolean,
): void {
  const sky = c.createLinearGradient(0, 0, 0, h * 0.62)
  sky.addColorStop(0, look.skyTop)
  sky.addColorStop(0.62, look.skyMid)
  sky.addColorStop(1, look.skyLow)
  c.fillStyle = sky
  c.fillRect(0, 0, w, h)

  // One light direction for every scene: glow from the upper-left.
  const sunX = w * look.sunX
  const sunY = h * look.sunY
  const bloom = c.createRadialGradient(sunX, sunY, 1, sunX, sunY, Math.max(w, h) * 0.55)
  bloom.addColorStop(0, look.sun + 'ee')
  bloom.addColorStop(0.18, look.sun + '66')
  bloom.addColorStop(1, look.sun + '00')
  c.fillStyle = bloom
  c.fillRect(0, 0, w, h)

  c.save()
  c.globalAlpha = 0.12
  c.strokeStyle = look.light
  c.lineWidth = Math.max(1, w * 0.028)
  for (let i = 0; i < 4; i++) {
    c.beginPath()
    c.moveTo(sunX + i * w * 0.075, sunY)
    c.lineTo(sunX + w * 0.55 + i * w * 0.09, h)
    c.stroke()
  }
  c.restore()

  const horizon = h * 0.3
  paintSkyline(c, look, w, horizon)

  // Tilted tabletop plane: the real map tiles foreshortened to fill the lower part.
  const boardTop = horizon * 0.86
  const boardBottom = h * 1.04
  const boardW = w * 1.04
  const boardX = -w * 0.02
  const ts = map.tileSize
  const mapW = map.cols * ts
  const mapH = map.rows * ts
  const sxOf = (mx: number) => boardX + (mx / mapW) * boardW
  const syOf = (my: number) => boardTop + (my / mapH) * (boardBottom - boardTop)
  const tw = boardW / map.cols
  const th = (boardBottom - boardTop) / map.rows
  const face = Math.max(2, th * 0.42)

  const floor = c.createLinearGradient(0, boardTop, 0, boardBottom)
  floor.addColorStop(0, look.ground)
  floor.addColorStop(1, look.buildA)
  c.fillStyle = floor
  c.fillRect(0, boardTop - 2, w, h - boardTop + 2)
  c.fillStyle = 'rgba(2, 5, 10, 0.4)'
  c.fillRect(0, boardTop - 3, w, 5)

  for (let row = 0; row < map.rows; row++) {
    for (let col = 0; col < map.cols; col++) {
      const t = map.tiles[row * map.cols + col]
      const px = boardX + col * tw
      const py = boardTop + row * th
      if (t === 'build') {
        c.fillStyle = (col + row) & 1 ? look.buildA : look.buildB
        c.fillRect(px, py, tw + 0.5, th + 0.5)
      } else if (t === 'blocked') {
        c.fillStyle = look.ground
        c.fillRect(px, py, tw + 0.5, th + 0.5)
      } else {
        c.fillStyle = look.ground
        c.fillRect(px, py, tw + 0.5, th + 0.5)
      }
    }
  }

  // Soft grid joints keep the plots readable without looking like a schematic.
  c.save()
  c.globalAlpha = 0.22
  c.strokeStyle = look.buildJoint
  c.lineWidth = 1
  for (let col = 0; col <= map.cols; col++) {
    const px = boardX + col * tw
    c.beginPath()
    c.moveTo(px, boardTop)
    c.lineTo(px, boardBottom)
    c.stroke()
  }
  for (let row = 0; row <= map.rows; row++) {
    const py = boardTop + row * th
    c.beginPath()
    c.moveTo(0, py)
    c.lineTo(w, py)
    c.stroke()
  }
  c.restore()

  // Blocked terrain: ground shadow cast down-right, body face, lit top.
  for (let row = 0; row < map.rows; row++) {
    for (let col = 0; col < map.cols; col++) {
      if (map.tiles[row * map.cols + col] !== 'blocked') continue
      const px = boardX + col * tw
      const py = boardTop + row * th
      c.fillStyle = 'rgba(2, 5, 10, 0.34)'
      c.fillRect(px + tw * 0.24, py + th * 0.3, tw + 1, th + 1)
      c.fillStyle = look.blockFace
      c.fillRect(px + 0.8, py - face, tw - 0.6, th + face)
      c.fillStyle = look.blockTop
      c.fillRect(px + 0.8, py - face, tw - 0.6, th)
      c.fillStyle = look.blockHi
      c.globalAlpha = 0.55
      c.fillRect(px + 1.2, py - face, tw - 1.4, Math.max(1, th * 0.16))
      c.globalAlpha = 1
      if (look.style === 'switchback') {
        c.fillStyle = 'rgba(238, 246, 252, 0.72)'
        c.fillRect(px + 1.6, py - face + 0.5, tw - 2.8, Math.max(1, th * 0.2))
      } else if (look.style === 'gauntlet') {
        c.strokeStyle = 'rgba(255, 138, 62, 0.75)'
        c.lineWidth = Math.max(0.8, th * 0.08)
        c.beginPath()
        c.moveTo(px + tw * 0.15, py + th * 0.35)
        c.lineTo(px + tw * 0.5, py + th * 0.7)
        c.lineTo(px + tw * 0.85, py + th * 0.42)
        c.stroke()
      } else if (look.style === 'flag') {
        c.fillStyle = look.accent
        c.fillRect(px + 1, py + th * 0.32, tw * 0.34, Math.max(1, th * 0.22))
        c.fillRect(px + tw * 0.66, py + th * 0.32, tw * 0.34, Math.max(1, th * 0.22))
      } else if (look.style === 'citadel') {
        c.fillStyle = look.accent
        c.globalAlpha = 0.55
        c.fillRect(px + 1.2, py + th * 0.68, tw - 1.4, Math.max(1, th * 0.12))
        c.globalAlpha = 1
      }
    }
  }

  const ends = findSpawnExit(map)
  const route = computeRoute(map, new Set())
  if (route && route.path.length > 1) {
    c.save()
    c.lineCap = 'round'
    c.lineJoin = 'round'
    const drawPath = () => {
      c.beginPath()
      route.path.forEach((p, i) => {
        const sx = sxOf(p.x)
        const sy = syOf(p.y)
        if (i === 0) c.moveTo(sx, sy)
        else c.lineTo(sx, sy)
      })
    }
    c.strokeStyle = 'rgba(4, 8, 12, 0.6)'
    c.lineWidth = Math.max(4, tw * 0.8)
    drawPath()
    c.stroke()
    c.strokeStyle = look.accentHi
    c.globalAlpha = 0.32
    c.lineWidth = Math.max(3, tw * 0.56)
    drawPath()
    c.stroke()
    c.globalAlpha = 0.92
    c.strokeStyle = look.accentHi
    c.lineWidth = Math.max(1.4, tw * 0.2)
    drawPath()
    c.stroke()
    c.globalAlpha = 0.85
    c.setLineDash([Math.max(3, tw * 0.34), Math.max(4, tw * 0.42)])
    c.lineDashOffset = -tw * 0.2
    c.strokeStyle = '#fff6dd'
    c.lineWidth = Math.max(1, tw * 0.1)
    drawPath()
    c.stroke()
    c.restore()
  }

  if (route && ends) {
    const spawn = tileCenter(map, ends.spawn.col, ends.spawn.row)
    const exit = tileCenter(map, ends.exit.col, ends.exit.row)
    paintPortalGlow(c, sxOf(spawn.x), syOf(spawn.y), Math.max(6, tw * 1.5), look.style === 'flag' || look.style === 'duel' ? '#5da9d6' : '#62c27d')
    paintPortalGlow(c, sxOf(exit.x), syOf(exit.y), Math.max(6, tw * 1.5), look.style === 'flag' || look.style === 'duel' ? '#e3863f' : '#dc5b52')
  }

  // A few towers on build plots next to the route, and troops moving along it.
  if (route) {
    const spots = towerSpots(map, route.cells.map((cell) => ({ col: cell.col, row: cell.row })))
    spots.forEach((cell, i) => {
      const center = tileCenter(map, cell.col, cell.row)
      const [type, fill, accent] = TOWER_MIX[i % TOWER_MIX.length]!
      const size = Math.max(13, Math.min(38, tw * 1.9))
      drawTowerIcon(c, type, sxOf(center.x), syOf(center.y) - size * 0.14, size, fill, accent, 1, {
        level: 2,
        upgradePath: i % 2 === 0 ? 'a' : null,
        aim: -0.2,
      })
    })
    if (route.path.length > 1 && ends) {
      const points = route.path
      const fractions = [0.2, 0.34, 0.47, 0.61, 0.76]
      fractions.forEach((f, i) => {
        const p = pointAt(points, f)
        const next = pointAt(points, Math.min(0.995, f + 0.02))
        const aim = Math.atan2(next.y - p.y, next.x - p.x)
        const type = ENEMY_MIX[i % ENEMY_MIX.length]!
        const def = ENEMIES[type]
        const radius = Math.max(4.4, Math.min(11, tw * 0.42))
        const sx = sxOf(p.x) + (i % 2 === 0 ? -tw * 0.12 : tw * 0.12)
        const sy = syOf(p.y)
        drawEnemyShape(c, type, sx, sy, radius, def.color, false, 0, 0, {
          aim,
          time: i * 0.8,
          flying: !!def.traits?.flying,
        })
      })
    }
  }

  // Atmosphere: map-tinted light and shade, then edge falloff for text and framing.
  const wash = c.createLinearGradient(0, 0, w, h)
  wash.addColorStop(0, look.light)
  wash.addColorStop(0.45, 'rgba(0,0,0,0)')
  wash.addColorStop(1, look.shade + '88')
  c.save()
  c.globalAlpha = 0.32
  c.fillStyle = wash
  c.fillRect(0, 0, w, h)
  c.restore()

  paintParticles(c, look, w, h, boardTop)
  paintStyleForeground(c, look, w, h)

  const bottom = c.createLinearGradient(0, h * (hero ? 0.4 : 0.62), 0, h)
  bottom.addColorStop(0, 'rgba(6, 9, 15, 0)')
  bottom.addColorStop(1, hero ? 'rgba(6, 9, 15, 0.92)' : 'rgba(6, 9, 15, 0.6)')
  c.fillStyle = bottom
  c.fillRect(0, 0, w, h)
  if (hero) {
    const left = c.createLinearGradient(0, 0, w * 0.62, 0)
    left.addColorStop(0, 'rgba(6, 9, 15, 0.86)')
    left.addColorStop(0.55, 'rgba(6, 9, 15, 0.34)')
    left.addColorStop(1, 'rgba(6, 9, 15, 0)')
    c.fillStyle = left
    c.fillRect(0, 0, w, h)
  }
  const vig = c.createLinearGradient(0, 0, w, 0)
  vig.addColorStop(0, 'rgba(4, 7, 12, 0.25)')
  vig.addColorStop(0.12, 'rgba(4, 7, 12, 0)')
  vig.addColorStop(0.88, 'rgba(4, 7, 12, 0)')
  vig.addColorStop(1, 'rgba(4, 7, 12, 0.3)')
  c.fillStyle = vig
  c.fillRect(0, 0, w, h)
}

function towerSpots(map: MapDef, routeCells: { col: number; row: number }[]): { col: number; row: number }[] {
  const seen = new Set<string>()
  const out: { col: number; row: number }[] = []
  for (let i = 2; i < routeCells.length && out.length < 3; i += 2) {
    const c = routeCells[i]!
    for (const [dc, dr] of [
      [0, -1],
      [0, 1],
      [-1, 0],
      [1, 0],
    ] as const) {
      const col = c.col + dc
      const row = c.row + dr
      if (col < 0 || row < 0 || col >= map.cols || row >= map.rows) continue
      const key = `${col},${row}`
      if (seen.has(key) || map.tiles[row * map.cols + col] !== 'build') continue
      seen.add(key)
      out.push({ col, row })
      break
    }
  }
  return out
}

function pointAt(points: { x: number; y: number }[], frac: number): { x: number; y: number } {
  const segs: number[] = []
  let total = 0
  for (let i = 1; i < points.length; i++) {
    const len = Math.hypot(points[i]!.x - points[i - 1]!.x, points[i]!.y - points[i - 1]!.y)
    segs.push(len)
    total += len
  }
  let target = total * frac
  for (let i = 0; i < segs.length; i++) {
    if (target <= segs[i]! || i === segs.length - 1) {
      const t = segs[i]! > 0 ? Math.max(0, Math.min(1, target / segs[i]!)) : 0
      const a = points[i]!
      const b = points[i + 1]!
      return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }
    }
    target -= segs[i]!
  }
  return points[points.length - 1]!
}

function paintPortalGlow(c: CanvasRenderingContext2D, x: number, y: number, r: number, color: string): void {
  const g = c.createRadialGradient(x, y, 0, x, y, r)
  g.addColorStop(0, color + 'dd')
  g.addColorStop(0.35, color + '55')
  g.addColorStop(1, color + '00')
  c.fillStyle = g
  c.beginPath()
  c.arc(x, y, r, 0, Math.PI * 2)
  c.fill()
  c.strokeStyle = color
  c.lineWidth = Math.max(1, r * 0.14)
  c.beginPath()
  c.arc(x, y, r * 0.42, 0, Math.PI * 2)
  c.stroke()
}

function paintSkyline(c: CanvasRenderingContext2D, look: MapLook, w: number, horizon: number): void {
  const y = horizon
  const dark = 'rgba(6, 10, 16, 0.78)'
  const mid = 'rgba(10, 16, 24, 0.62)'
  c.save()

  // Rolling far hills shared as a base layer.
  c.fillStyle = mid
  c.beginPath()
  c.moveTo(0, y)
  c.quadraticCurveTo(w * 0.18, y - horizon * 0.72, w * 0.36, y - horizon * 0.1)
  c.quadraticCurveTo(w * 0.58, y - horizon * 0.85, w * 0.78, y - horizon * 0.18)
  c.quadraticCurveTo(w * 0.92, y - horizon * 0.55, w, y - horizon * 0.08)
  c.lineTo(w, y + 4)
  c.lineTo(0, y + 4)
  c.closePath()
  c.fill()

  c.fillStyle = dark
  switch (look.style) {
    case 'training': {
      // Watchtower, palisade posts and drills field tents.
      c.fillRect(w * 0.64, y - horizon * 0.9, w * 0.028, horizon * 0.9)
      c.fillRect(w * 0.6, y - horizon * 0.82, w * 0.11, horizon * 0.14)
      c.beginPath()
      c.moveTo(w * 0.585, y - horizon * 0.82)
      c.lineTo(w * 0.655, y - horizon * 1.08)
      c.lineTo(w * 0.725, y - horizon * 0.82)
      c.closePath()
      c.fill()
      for (const tx of [0.08, 0.16, 0.82]) {
        c.beginPath()
        c.moveTo(w * tx, y)
        c.lineTo(w * (tx + 0.05), y - horizon * 0.34)
        c.lineTo(w * (tx + 0.1), y)
        c.closePath()
        c.fill()
      }
      c.strokeStyle = 'rgba(236, 208, 143, 0.6)'
      c.lineWidth = 1.5
      c.beginPath()
      c.moveTo(w * 0.655, y - horizon * 1.06)
      c.lineTo(w * 0.715, y - horizon * 1.0)
      c.lineTo(w * 0.655, y - horizon * 0.93)
      c.stroke()
      break
    }
    case 'crossroads': {
      // Town roofs, windmill and a tall signpost.
      for (const [rx, rw, rh] of [
        [0.06, 0.12, 0.36],
        [0.2, 0.09, 0.5],
        [0.72, 0.14, 0.4],
        [0.86, 0.09, 0.56],
      ] as const) {
        c.fillRect(w * rx, y - horizon * rh, w * rw, horizon * rh)
        c.beginPath()
        c.moveTo(w * (rx - 0.015), y - horizon * rh)
        c.lineTo(w * (rx + rw / 2), y - horizon * (rh + 0.24))
        c.lineTo(w * (rx + rw + 0.015), y - horizon * rh)
        c.closePath()
        c.fill()
      }
      c.fillRect(w * 0.47, y - horizon * 0.72, w * 0.02, horizon * 0.72)
      c.save()
      c.translate(w * 0.48, y - horizon * 0.62)
      c.rotate(0.5)
      c.fillRect(-w * 0.07, -1.5, w * 0.14, 3)
      c.rotate(1.05)
      c.fillRect(-w * 0.07, -1.5, w * 0.14, 3)
      c.restore()
      break
    }
    case 'switchback': {
      // Sharp peaks with snow caps, then a pine line.
      for (const [px, ph, pw] of [
        [0.12, 0.95, 0.24],
        [0.36, 1.3, 0.3],
        [0.66, 1.0, 0.26],
        [0.86, 0.72, 0.22],
      ] as const) {
        c.fillStyle = dark
        c.beginPath()
        c.moveTo(w * (px - pw / 2), y)
        c.lineTo(w * px, y - horizon * ph)
        c.lineTo(w * (px + pw / 2), y)
        c.closePath()
        c.fill()
        c.fillStyle = 'rgba(232, 242, 250, 0.6)'
        c.beginPath()
        c.moveTo(w * px, y - horizon * ph)
        c.lineTo(w * (px + pw * 0.17), y - horizon * ph * 0.66)
        c.lineTo(w * (px + pw * 0.04), y - horizon * ph * 0.72)
        c.lineTo(w * (px - pw * 0.07), y - horizon * ph * 0.6)
        c.lineTo(w * (px - pw * 0.16), y - horizon * ph * 0.68)
        c.closePath()
        c.fill()
      }
      c.fillStyle = dark
      for (let i = 0; i < 9; i++) {
        const tx = w * (0.05 + i * 0.112)
        const hh = horizon * (0.2 + (i % 3) * 0.05)
        c.beginPath()
        c.moveTo(tx, y)
        c.lineTo(tx + hh * 0.42, y - hh)
        c.lineTo(tx + hh * 0.84, y)
        c.closePath()
        c.fill()
      }
      break
    }
    case 'citadel': {
      // Crenellated keep with twin towers and banners.
      c.fillRect(w * 0.2, y - horizon * 0.52, w * 0.6, horizon * 0.52)
      for (const tx of [0.16, 0.74]) {
        c.fillRect(w * tx, y - horizon * 0.92, w * 0.1, horizon * 0.92)
        for (let i = 0; i < 4; i++) c.fillRect(w * (tx - 0.004 + i * 0.027), y - horizon * 1.0, w * 0.015, horizon * 0.09)
        c.fillStyle = 'rgba(224, 191, 118, 0.75)'
        c.beginPath()
        c.moveTo(w * (tx + 0.03), y - horizon * 1.25)
        c.lineTo(w * (tx + 0.095), y - horizon * 1.19)
        c.lineTo(w * (tx + 0.03), y - horizon * 1.12)
        c.closePath()
        c.fill()
        c.fillStyle = dark
      }
      for (let i = 0; i < 9; i++) c.fillRect(w * (0.22 + i * 0.064), y - horizon * 0.6, w * 0.032, horizon * 0.1)
      c.fillStyle = 'rgba(224, 191, 118, 0.9)'
      c.fillRect(w * 0.45, y - horizon * 0.3, w * 0.1, horizon * 0.3)
      c.beginPath()
      c.moveTo(w * 0.45, y - horizon * 0.3)
      c.lineTo(w * 0.5, y - horizon * 0.48)
      c.lineTo(w * 0.55, y - horizon * 0.3)
      c.closePath()
      c.fill()
      break
    }
    case 'gauntlet': {
      // Forge chimneys, arches and glowing vents.
      for (const [fx, fw, fh] of [
        [0.08, 0.14, 0.56],
        [0.28, 0.09, 0.86],
        [0.55, 0.16, 0.42],
        [0.78, 0.1, 0.76],
      ] as const) {
        c.fillRect(w * fx, y - horizon * fh, w * fw, horizon * fh)
        c.fillStyle = look.accent
        c.globalAlpha = 0.6
        c.fillRect(w * (fx + fw * 0.28), y - horizon * (fh - 0.14), w * fw * 0.44, horizon * 0.07)
        c.globalAlpha = 1
        c.fillStyle = dark
      }
      c.strokeStyle = dark
      c.lineWidth = Math.max(2, w * 0.012)
      c.beginPath()
      c.arc(w * 0.44, y, horizon * 0.5, Math.PI, 0)
      c.stroke()
      c.beginPath()
      c.arc(w * 0.72, y, horizon * 0.38, Math.PI, 0)
      c.stroke()
      const glow = c.createRadialGradient(w * 0.44, y - 4, 1, w * 0.44, y - 4, w * 0.24)
      glow.addColorStop(0, 'rgba(255, 142, 70, 0.5)')
      glow.addColorStop(1, 'rgba(255, 142, 70, 0)')
      c.fillStyle = glow
      c.fillRect(w * 0.18, y - horizon * 0.6, w * 0.56, horizon * 0.6)
      break
    }
    case 'duel':
    case 'flag': {
      // Arena arches or flag hall with brass banners.
      const arches = look.style === 'duel' ? [0.14, 0.34, 0.54, 0.74] : [0.3, 0.62]
      for (const ax of arches) {
        c.fillRect(w * ax, y - horizon * 0.62, w * 0.1, horizon * 0.62)
        c.fillStyle = look.style === 'duel' ? (ax < 0.5 ? 'rgba(93,169,214,0.75)' : 'rgba(227,134,63,0.75)') : 'rgba(216,180,94,0.75)'
        c.beginPath()
        c.moveTo(w * (ax + 0.02), y - horizon * 0.62)
        c.lineTo(w * (ax + 0.05), y - horizon * 0.84)
        c.lineTo(w * (ax + 0.08), y - horizon * 0.62)
        c.closePath()
        c.fill()
        c.fillStyle = dark
      }
      if (look.style === 'flag') {
        c.fillRect(w * 0.44, y - horizon * 0.86, w * 0.12, horizon * 0.86)
        c.beginPath()
        c.moveTo(w * 0.42, y - horizon * 0.86)
        c.lineTo(w * 0.5, y - horizon * 1.1)
        c.lineTo(w * 0.58, y - horizon * 0.86)
        c.closePath()
        c.fill()
        for (const fx of [0.18, 0.82]) {
          c.fillStyle = dark
          c.fillRect(w * fx, y - horizon * 0.74, w * 0.012, horizon * 0.74)
          c.fillStyle = look.accent
          c.beginPath()
          c.moveTo(w * (fx + 0.012), y - horizon * 0.74)
          c.lineTo(w * (fx + 0.075), y - horizon * 0.66)
          c.lineTo(w * (fx + 0.012), y - horizon * 0.56)
          c.closePath()
          c.fill()
        }
      } else {
        c.fillStyle = dark
        c.fillRect(w * 0.44, y - horizon * 0.48, w * 0.12, horizon * 0.12)
      }
      break
    }
  }
  c.restore()
}

function paintParticles(c: CanvasRenderingContext2D, look: MapLook, w: number, h: number, boardTop: number): void {
  c.save()
  const count = look.style === 'gauntlet' ? 26 : look.style === 'switchback' || look.style === 'citadel' ? 22 : 16
  for (let i = 0; i < count; i++) {
    const fx = pseudo(i * 3.1 + look.style.length) * w
    const fy = boardTop * 0.3 + pseudo(i * 5.7 + 2) * (h - boardTop * 0.3)
    const r = 0.7 + pseudo(i * 2.3) * 1.6
    c.fillStyle = look.style === 'gauntlet' ? 'rgba(255, 154, 84, 0.55)' : look.style === 'switchback' ? 'rgba(235, 245, 255, 0.5)' : look.light
    c.globalAlpha = 0.25 + pseudo(i * 7.7) * 0.35
    c.beginPath()
    c.arc(fx, fy, r, 0, Math.PI * 2)
    c.fill()
  }
  c.restore()
}

function paintStyleForeground(c: CanvasRenderingContext2D, look: MapLook, w: number, h: number): void {
  // Edge banners and map-colour trim tie the art to the chosen map.
  c.save()
  const g = c.createLinearGradient(0, h - Math.max(3, h * 0.022), 0, h)
  g.addColorStop(0, look.accent + '00')
  g.addColorStop(1, look.accent + '9c')
  c.fillStyle = g
  c.fillRect(0, h - Math.max(3, h * 0.03), w, Math.max(3, h * 0.03))
  if (look.style === 'duel' || look.style === 'flag') {
    c.fillStyle = look.style === 'duel' ? 'rgba(93, 169, 214, 0.7)' : 'rgba(216, 180, 94, 0.8)'
    c.fillRect(w * 0.02, h * 0.08, Math.max(3, w * 0.008), h * 0.22)
    c.fillStyle = look.style === 'duel' ? 'rgba(227, 134, 63, 0.7)' : 'rgba(216, 180, 94, 0.8)'
    c.fillRect(w * 0.972, h * 0.08, Math.max(3, w * 0.008), h * 0.22)
  }
  c.restore()
}

function pseudo(n: number): number {
  const v = Math.sin(n * 127.1 + 311.7) * 43758.5453
  return v - Math.floor(v)
}
