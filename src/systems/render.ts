import { ENEMIES } from '../content/enemies'
import { canBuild } from '../content/maps'
import { TOWERS, towerStats } from '../content/towers'
import { occupiedSet } from './economy'
import {
  canPlaceWithoutBlocking,
  computeRoute,
  findSpawnExit,
  tileCenter,
  towerBlockSetWithExtra,
} from './pathfind'
import {
  drawEnemyShape,
  drawLaserBeam,
  drawProjectileShape,
  drawTowerIcon,
} from './silhouettes'
import { drawHud } from '../ui/hud'
import type { GameState, MapDef } from '../core/types'

export function clearFrame(ctx: CanvasRenderingContext2D, width: number, height: number): void {
  ctx.fillStyle = '#0d0f14'
  ctx.fillRect(0, 0, width, height)
}

export function drawGame(ctx: CanvasRenderingContext2D, map: MapDef, state: GameState): void {
  drawMap(ctx, map, state)
  drawPlacementGhost(ctx, map, state)
  drawSupportAuras(ctx, state)
  drawTowers(ctx, map, state)
  drawLaserBeams(ctx, state)
  drawEnemies(ctx, state)
  drawProjectiles(ctx, state)
  drawParticles(ctx, state)
  drawPlacementToast(ctx, map, state)
  drawHud(ctx, map, state)
}

function drawMap(ctx: CanvasRenderingContext2D, map: MapDef, state: GameState): void {
  const { cols, rows, tileSize, tiles } = map
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      const t = tiles[row * cols + col]
      const x = col * tileSize
      const y = row * tileSize
      if (t === 'build') {
        ctx.fillStyle = '#1a2320'
        ctx.fillRect(x, y, tileSize, tileSize)
        ctx.strokeStyle = '#243028'
        ctx.strokeRect(x + 0.5, y + 0.5, tileSize - 1, tileSize - 1)
      } else if (t === 'spawn' || t === 'exit') {
        ctx.fillStyle = t === 'spawn' ? '#1e2a22' : '#2a1e1e'
        ctx.fillRect(x, y, tileSize, tileSize)
        ctx.strokeStyle = t === 'spawn' ? '#27ae60' : '#c0392b'
        ctx.lineWidth = 2
        ctx.strokeRect(x + 1, y + 1, tileSize - 2, tileSize - 2)
        ctx.lineWidth = 1
      } else if (t === 'blocked') {
        ctx.fillStyle = '#0a0b0e'
        ctx.fillRect(x, y, tileSize, tileSize)
        ctx.strokeStyle = '#15161c'
        ctx.strokeRect(x + 0.5, y + 0.5, tileSize - 1, tileSize - 1)
      }
    }
  }

  drawRoutePolyline(ctx, state.routePath, 'rgba(241, 196, 15, 0.2)', tileSize * 0.22)

  const ends = findSpawnExit(map)
  if (ends) {
    const start = tileCenter(map, ends.spawn.col, ends.spawn.row)
    const end = tileCenter(map, ends.exit.col, ends.exit.row)
    ctx.fillStyle = '#27ae60'
    ctx.font = 'bold 11px system-ui, sans-serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText('IN', start.x, start.y)
    ctx.fillStyle = '#e74c3c'
    ctx.fillText('OUT', end.x, end.y)
  }
}

function drawPlacementToast(ctx: CanvasRenderingContext2D, map: MapDef, state: GameState): void {
  if (!state.placementToast || state.elapsed > state.placementToastUntil) return
  const w = map.cols * map.tileSize
  const alpha = Math.min(1, (state.placementToastUntil - state.elapsed) / 0.35)
  ctx.save()
  ctx.globalAlpha = alpha
  ctx.fillStyle = 'rgba(231, 76, 60, 0.92)'
  ctx.font = 'bold 15px system-ui, sans-serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(state.placementToast, w / 2, map.rows * map.tileSize * 0.42)
  ctx.restore()
}

function drawPlacementGhost(ctx: CanvasRenderingContext2D, map: MapDef, state: GameState): void {
  if (state.selectedTowerId != null || !state.selectedTower) return
  if (state.hoverCol < 0 || state.hoverRow < 0) return
  const def = TOWERS[state.selectedTower]
  const stats = towerStats(def, 1, null)
  const x = state.hoverCol * map.tileSize + map.tileSize / 2
  const y = state.hoverRow * map.tileSize + map.tileSize / 2
  const onBuild = canBuild(map, state.hoverCol, state.hoverRow, occupiedSet(state))
  const routeOk = onBuild && canPlaceWithoutBlocking(map, state, state.hoverCol, state.hoverRow)
  const ok = state.gold >= def.cost && routeOk

  drawTowerIcon(ctx, state.selectedTower, x, y, 28, def.color, def.accentColor, ok ? 0.85 : 0.45)

  ctx.strokeStyle = ok ? 'rgba(91, 141, 239, 0.5)' : 'rgba(231, 76, 60, 0.5)'
  ctx.lineWidth = 1
  ctx.beginPath()
  ctx.arc(x, y, stats.range, 0, Math.PI * 2)
  ctx.stroke()

  if (onBuild && !routeOk) {
    ctx.fillStyle = 'rgba(231, 76, 60, 0.35)'
    ctx.fillRect(
      state.hoverCol * map.tileSize,
      state.hoverRow * map.tileSize,
      map.tileSize,
      map.tileSize,
    )
  }

  if (routeOk) {
    const preview = computeRoute(
      map,
      towerBlockSetWithExtra(state, { col: state.hoverCol, row: state.hoverRow }),
    )
    if (preview) {
      drawRoutePolyline(ctx, preview.path, 'rgba(46, 204, 113, 0.35)', map.tileSize * 0.18)
    }
  }
}

/** Orthogonal maze path stroke — matches grid waypoints enemies follow. */
function drawRoutePolyline(
  ctx: CanvasRenderingContext2D,
  path: { x: number; y: number }[],
  color: string,
  width: number,
): void {
  if (path.length < 2) return
  ctx.strokeStyle = color
  ctx.lineWidth = width
  ctx.lineCap = 'butt'
  ctx.lineJoin = 'miter'
  ctx.beginPath()
  ctx.moveTo(path[0].x, path[0].y)
  for (let i = 1; i < path.length; i++) ctx.lineTo(path[i].x, path[i].y)
  ctx.stroke()
}

function drawSupportAuras(ctx: CanvasRenderingContext2D, state: GameState): void {
  for (const tower of state.towers) {
    const def = TOWERS[tower.type]
    if (def.kind !== 'support' || tower.level < 2) continue
    const stats = towerStats(def, tower.level, tower.upgradePath)
    ctx.strokeStyle = def.color + '44'
    ctx.fillStyle = def.color + '0c'
    ctx.lineWidth = 1.5
    ctx.beginPath()
    ctx.arc(tower.x, tower.y, stats.buffRadius, 0, Math.PI * 2)
    ctx.fill()
    ctx.stroke()
  }
}

function drawLaserBeams(ctx: CanvasRenderingContext2D, state: GameState): void {
  for (const tower of state.towers) {
    if (TOWERS[tower.type].kind !== 'laser' || tower.laserTargetId == null) continue
    const target = state.enemies.find((e) => e.id === tower.laserTargetId && e.hp > 0)
    if (!target) continue
    const def = TOWERS[tower.type]
    const stats = towerStats(def, tower.level, tower.upgradePath)
    drawLaserBeam(ctx, tower.x, tower.y, target.x, target.y, def.color, def.accentColor, stats.beamWidth)
  }
}

function drawTowers(ctx: CanvasRenderingContext2D, _map: MapDef, state: GameState): void {
  void _map
  for (const tower of state.towers) {
    const def = TOWERS[tower.type]
    const stats = towerStats(def, tower.level, tower.upgradePath)
    const selected = state.selectedTowerId === tower.id
    const size = 26 + tower.level * 2

    if (selected) {
      ctx.fillStyle = 'rgba(255,255,255,0.06)'
      ctx.beginPath()
      ctx.arc(tower.x, tower.y, stats.range, 0, Math.PI * 2)
      ctx.fill()
      ctx.strokeStyle = def.color + '88'
      ctx.lineWidth = 2
      ctx.stroke()
    }

    drawTowerIcon(ctx, tower.type, tower.x, tower.y, size, def.color, def.accentColor)

    if (tower.level > 1) {
      ctx.fillStyle = '#0d0f14'
      ctx.font = 'bold 9px system-ui, sans-serif'
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText(String(tower.level), tower.x, tower.y + size * 0.38)
    }

    if (selected) {
      ctx.strokeStyle = '#fff'
      ctx.lineWidth = 2
      ctx.beginPath()
      ctx.arc(tower.x, tower.y, size * 0.55, 0, Math.PI * 2)
      ctx.stroke()
    }
  }
}

function drawEnemies(ctx: CanvasRenderingContext2D, state: GameState): void {
  for (const e of state.enemies) {
    if (e.hp <= 0) continue
    const def = ENEMIES[e.type]
    const flash = e.hitFlash > 0
    drawEnemyShape(ctx, e.type, e.x, e.y, e.radius, def.color, flash, e.armor, e.maxArmor)

    const barW = e.radius * 2.4
    const barH = 4
    const bx = e.x - barW / 2
    const by = e.y - e.radius - 12
    ctx.fillStyle = '#222'
    ctx.fillRect(bx, by, barW, barH)
    ctx.fillStyle = '#2ecc71'
    ctx.fillRect(bx, by, barW * (e.hp / e.maxHp), barH)
    if (e.maxArmor > 0) {
      ctx.fillStyle = '#2980b9'
      ctx.fillRect(bx, by - 5, barW * (e.armor / e.maxArmor), 3)
    }
    if (e.poisonUntil > state.elapsed && e.poisonDps > 0) {
      ctx.fillStyle = '#8e44ad'
      ctx.fillRect(bx, by - 9, barW * Math.min(1, (e.poisonUntil - state.elapsed) / 3), 2)
    }
  }
}

function drawProjectiles(ctx: CanvasRenderingContext2D, state: GameState): void {
  for (const p of state.projectiles) {
    if (!p.alive) continue
    const accent = TOWERS[p.sourceTower]?.accentColor ?? 'rgba(255,255,255,0.5)'
    drawProjectileShape(ctx, p.sourceTower, p.x, p.y, p.vx, p.vy, p.color, accent)
  }
}

function drawParticles(ctx: CanvasRenderingContext2D, state: GameState): void {
  for (const p of state.particles) {
    const a = Math.max(0, p.life / p.maxLife)
    ctx.globalAlpha = a
    ctx.fillStyle = p.color
    ctx.beginPath()
    ctx.arc(p.x, p.y, p.size * a, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.globalAlpha = 1
}

export function drawMenu(ctx: CanvasRenderingContext2D, width: number, height: number, hover: number): void {
  clearFrame(ctx, width, height)
  ctx.fillStyle = '#e8eaef'
  ctx.font = 'bold 42px system-ui, sans-serif'
  ctx.textAlign = 'center'
  ctx.fillText('Lane Defense', width / 2, 72)

  ctx.font = '16px system-ui, sans-serif'
  ctx.fillStyle = '#8b93a8'
  ctx.fillText('Pick a mode', width / 2, 108)

  const modes = [
    { id: 0, title: 'Classic', desc: '10 waves — clear them all', color: '#5b8def' },
    { id: 1, title: 'Survival', desc: 'Endless scaling — high score', color: '#1abc9c' },
    { id: 2, title: 'Boss Rush', desc: 'Boss gauntlet with prep time', color: '#e67e22' },
  ] as const

  const cardW = 220
  const cardH = 120
  const gap = 24
  const total = modes.length * cardW + (modes.length - 1) * gap
  let x = (width - total) / 2
  const y = 160

  for (const m of modes) {
    const hot = hover === m.id
    ctx.fillStyle = hot ? '#1e2538' : '#161b28'
    ctx.strokeStyle = hot ? m.color : '#333a4d'
    ctx.lineWidth = hot ? 2 : 1
    roundRect(ctx, x, y, cardW, cardH, 10)
    ctx.fill()
    ctx.stroke()
    ctx.fillStyle = m.color
    ctx.font = 'bold 20px system-ui, sans-serif'
    ctx.textAlign = 'left'
    ctx.fillText(m.title, x + 16, y + 36)
    ctx.fillStyle = '#9aa3b5'
    ctx.font = '13px system-ui, sans-serif'
    ctx.fillText(m.desc, x + 16, y + 64)
    x += cardW + gap
  }

  ctx.fillStyle = '#5a6278'
  ctx.font = '13px system-ui, sans-serif'
  ctx.textAlign = 'center'
  ctx.fillText('Click a mode · keys 1–8 towers · Esc pause · Space speed', width / 2, height - 32)
}

export function menuHitTest(x: number, y: number, width: number): number | null {
  const cardW = 220
  const cardH = 120
  const gap = 24
  const modes = 3
  const total = modes * cardW + (modes - 1) * gap
  let cx = (width - total) / 2
  const cy = 160
  for (let i = 0; i < modes; i++) {
    if (x >= cx && x <= cx + cardW && y >= cy && y <= cy + cardH) return i
    cx += cardW + gap
  }
  return null
}

export function drawResults(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  opts: { won: boolean; score: number; wave: number; highScore: number; isNewHigh: boolean; modeName: string },
): void {
  clearFrame(ctx, width, height)
  ctx.fillStyle = opts.won ? '#2ecc71' : '#e74c3c'
  ctx.font = 'bold 40px system-ui, sans-serif'
  ctx.textAlign = 'center'
  ctx.fillText(opts.won ? 'Victory!' : 'Defeat', width / 2, 100)

  ctx.fillStyle = '#9aa3b5'
  ctx.font = '18px system-ui, sans-serif'
  ctx.fillText(opts.modeName, width / 2, 140)

  ctx.fillStyle = '#e8eaef'
  ctx.font = '22px system-ui, sans-serif'
  ctx.fillText(`Score: ${opts.score}`, width / 2, 190)
  ctx.fillText(`Reached wave ${opts.wave}`, width / 2, 228)

  ctx.fillStyle = opts.isNewHigh ? '#f1c40f' : '#8b93a8'
  ctx.font = '18px system-ui, sans-serif'
  const hsLabel = opts.isNewHigh ? `New high score! ${opts.highScore}` : `Best: ${opts.highScore}`
  ctx.fillText(hsLabel, width / 2, 280)

  const btnW = 200
  const btnH = 48
  const bx = (width - btnW) / 2
  const by = height - 120
  ctx.fillStyle = '#2a3648'
  ctx.strokeStyle = '#5b8def'
  ctx.lineWidth = 2
  roundRect(ctx, bx, by, btnW, btnH, 8)
  ctx.fill()
  ctx.stroke()
  ctx.fillStyle = '#e8eaef'
  ctx.font = '16px system-ui, sans-serif'
  ctx.fillText('Back to Menu', width / 2, by + btnH / 2 + 6)
}

export function resultsMenuButtonHit(x: number, y: number, width: number, height: number): boolean {
  const btnW = 200
  const btnH = 48
  const bx = (width - btnW) / 2
  const by = height - 120
  return x >= bx && x <= bx + btnW && y >= by && y <= by + btnH
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  ctx.beginPath()
  ctx.moveTo(x + r, y)
  ctx.lineTo(x + w - r, y)
  ctx.quadraticCurveTo(x + w, y, x + w, y + r)
  ctx.lineTo(x + w, y + h - r)
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h)
  ctx.lineTo(x + r, y + h)
  ctx.quadraticCurveTo(x, y + h, x, y + h - r)
  ctx.lineTo(x, y + r)
  ctx.quadraticCurveTo(x, y, x + r, y)
  ctx.closePath()
}