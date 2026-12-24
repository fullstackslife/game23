import type { EnemyId, TowerId, UpgradePath } from '../core/types'

/** Procedural vector sprites — readable on dark maps, no image assets. */

export interface TowerDrawOpts {
  /** Barrel / muzzle aim (radians). Default 0 = east. */
  aim?: number
  level?: number
  upgradePath?: UpgradePath | null
  /** Subtle vertical bob (pixels). */
  idleBob?: number
  /** 0–1 muzzle flash intensity after firing. */
  muzzleFlash?: number
}

export interface EnemyDrawOpts {
  slowed?: boolean
  poisoned?: boolean
  burning?: boolean
  flying?: boolean
  /** Heading (radians, 0 = east); sprites are drawn facing +x. */
  aim?: number
  /** Animation clock in seconds (wing flap, rotors, core pulse). */
  time?: number
  bossPhase?: 0 | 1 | 2
  /** Versus: small side-colour pennant instead of tinting the whole body. */
  pennant?: string
}

const BRASS = '#d4a73a'
const BRASS_HI = '#f3d98a'
const PATH_A = '#f1c40f'
const PATH_B = '#5dade2'

/** Enemies read larger than their 42px-tile hit footprint; tiny sprites were hard to parse. */
export const ENEMY_VISUAL_SCALE = 1.26

export function enemyVisualRadius(type: EnemyId, radius: number): number {
  if (type === 'boss') return radius * 1.1
  if (type === 'swarm') return radius * 1.32
  return radius * ENEMY_VISUAL_SCALE
}

interface TowerPal {
  fill: string
  accent: string
  hi: string
  lo: string
  gun: string
  gunHi: string
  steel: string
  steelHi: string
}

export function drawTowerIcon(
  ctx: CanvasRenderingContext2D,
  type: TowerId,
  cx: number,
  cy: number,
  size: number,
  fill: string,
  accent: string,
  alpha = 1,
  opts: TowerDrawOpts = {},
): void {
  const level = opts.level ?? 1
  const path = opts.upgradePath ?? null
  const aim = opts.aim ?? 0
  const bob = opts.idleBob ?? 0
  const muzzle = opts.muzzleFlash ?? 0
  const pal: TowerPal = {
    fill,
    accent,
    hi: lighten(fill, 0.22),
    lo: darken(fill, 0.34),
    gun: '#2d333d',
    gunHi: '#4b5566',
    steel: '#8e99a9',
    steelHi: '#cdd5e0',
  }
  const pathTint = path === 'a' ? PATH_A : path === 'b' ? PATH_B : null
  const s = size
  const rc = muzzle * s * (type === 'sniper' ? 0.14 : 0.09)

  ctx.save()
  ctx.globalAlpha = alpha
  ctx.translate(cx, cy + bob)

  drawPedestal(ctx, s, pal, pathTint, level)

  if (type === 'support') {
    drawSupportBeacon(ctx, s, pal)
    drawSupportModule(ctx, s, pal, path)
    if (level >= 3) drawLevel3Core(ctx, s, pathTint ?? accent, 0)
  } else {
    ctx.save()
    ctx.rotate(aim)
    if (Math.cos(aim) < 0) ctx.scale(1, -1)
    switch (type) {
      case 'basic':
        drawBasicTurret(ctx, s, pal, rc)
        break
      case 'sniper':
        drawSniperTurret(ctx, s, pal, rc)
        break
      case 'splash':
        drawSplashMortar(ctx, s, pal, rc)
        break
      case 'slow':
        drawSlowCryo(ctx, s, pal, rc)
        break
      case 'laser':
        drawLaserEmitter(ctx, s, pal, rc)
        break
      case 'poison':
        drawPoisonBrewer(ctx, s, pal, rc)
        break
      case 'multishot':
        drawVolleyRack(ctx, s, pal, rc)
        break
      case 'flame':
        drawFlameThrower(ctx, s, pal, rc)
        break
      case 'bomb':
        drawBombLauncher(ctx, s, pal, rc)
        break
      case 'flak':
        drawFlakCannon(ctx, s, pal, rc)
        break
      default:
        drawBasicTurret(ctx, s, pal, rc)
    }
    if (path) drawPathModule(ctx, type, s, pal, path, level)
    if (level >= 3) drawLevel3Core(ctx, s, pathTint ?? accent, type === 'laser' ? 0.04 : -0.04)
    if (muzzle > 0) drawMuzzleFlash(ctx, type, s, pal, muzzle, rc)
    ctx.restore()
  }

  drawLevelBadge(ctx, s, level, path, pathTint ?? accent)
  ctx.restore()
}

// ——— Tower building blocks ———

function cyl(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  base: string,
  hi: string,
  lo: string,
): void {
  const g = ctx.createLinearGradient(0, y, 0, y + h)
  g.addColorStop(0, hi)
  g.addColorStop(0.45, base)
  g.addColorStop(1, lo)
  ctx.fillStyle = g
  ctx.fillRect(x, y, w, h)
  ctx.strokeStyle = 'rgba(0,0,0,0.5)'
  ctx.lineWidth = 0.8
  ctx.strokeRect(x, y, w, h)
}

function plate(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  rad: number,
  fill: string,
  hi?: string,
): void {
  ctx.beginPath()
  roundRectPath(ctx, x, y, w, h, rad)
  ctx.fillStyle = fill
  ctx.fill()
  ctx.strokeStyle = 'rgba(0,0,0,0.55)'
  ctx.lineWidth = 0.9
  ctx.stroke()
  if (hi) {
    ctx.save()
    ctx.globalAlpha *= 0.55
    ctx.fillStyle = hi
    ctx.fillRect(x + rad * 0.5, y + 0.8, Math.max(0, w - rad), Math.max(1, h * 0.14))
    ctx.restore()
  }
}

function disc(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  fill: string,
  stroke?: string,
  lw = 1,
): void {
  ctx.beginPath()
  ctx.arc(x, y, r, 0, Math.PI * 2)
  ctx.fillStyle = fill
  ctx.fill()
  if (stroke) {
    ctx.strokeStyle = stroke
    ctx.lineWidth = lw
    ctx.stroke()
  }
}

function glowDot(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, color: string): void {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r)
  g.addColorStop(0, '#ffffff')
  g.addColorStop(0.35, color)
  g.addColorStop(1, 'rgba(0,0,0,0)')
  ctx.fillStyle = g
  ctx.beginPath()
  ctx.arc(x, y, r, 0, Math.PI * 2)
  ctx.fill()
}

function octPath(ctx: CanvasRenderingContext2D, r: number): void {
  ctx.beginPath()
  for (let i = 0; i < 8; i++) {
    const a = (Math.PI / 4) * i + Math.PI / 8
    const px = Math.cos(a) * r
    const py = Math.sin(a) * r
    if (i === 0) ctx.moveTo(px, py)
    else ctx.lineTo(px, py)
  }
  ctx.closePath()
}

function drawPedestal(
  ctx: CanvasRenderingContext2D,
  s: number,
  pal: TowerPal,
  pathTint: string | null,
  level: number,
): void {
  const r = s * 0.5
  // Shared light direction: soft shadow stretched toward bottom-right.
  ctx.fillStyle = 'rgba(2,5,10,0.18)'
  ctx.beginPath()
  ctx.ellipse(s * 0.2, s * 0.27, r * 1.08, r * 0.62, 0, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = 'rgba(2,5,10,0.4)'
  ctx.beginPath()
  ctx.ellipse(s * 0.15, s * 0.23, r * 0.9, r * 0.52, 0, 0, Math.PI * 2)
  ctx.fill()

  octPath(ctx, r)
  ctx.fillStyle = '#252a32'
  ctx.fill()
  ctx.strokeStyle = 'rgba(255,255,255,0.16)'
  ctx.lineWidth = Math.max(1, s * 0.04)
  ctx.stroke()

  octPath(ctx, r * 0.82)
  const g = ctx.createLinearGradient(0, -r, 0, r)
  g.addColorStop(0, '#3d4552')
  g.addColorStop(1, '#262c35')
  ctx.fillStyle = g
  ctx.fill()

  ctx.fillStyle = 'rgba(255,255,255,0.22)'
  for (let i = 0; i < 8; i++) {
    const a = (Math.PI / 4) * i
    ctx.beginPath()
    ctx.arc(Math.cos(a) * r * 0.9, Math.sin(a) * r * 0.9, Math.max(0.7, s * 0.025), 0, Math.PI * 2)
    ctx.fill()
  }

  disc(ctx, 0, 0, r * 0.1, pal.accent)

  if (level >= 2) {
    ctx.strokeStyle = pathTint ?? 'rgba(255,255,255,0.4)'
    ctx.lineWidth = Math.max(1.2, s * 0.05)
    ctx.beginPath()
    ctx.arc(0, 0, r * 0.7, 0, Math.PI * 2)
    ctx.stroke()
    ctx.fillStyle = pathTint ?? 'rgba(255,255,255,0.5)'
    for (let i = 0; i < 4; i++) {
      const a = (Math.PI / 2) * i + Math.PI / 4
      disc(ctx, Math.cos(a) * r * 0.7, Math.sin(a) * r * 0.7, Math.max(1, s * 0.04), pathTint ?? '#ddd')
    }
  }
  if (level >= 3) {
    octPath(ctx, r * 0.97)
    ctx.strokeStyle = BRASS
    ctx.lineWidth = Math.max(2, s * 0.085)
    ctx.stroke()
    ctx.strokeStyle = BRASS_HI
    ctx.lineWidth = Math.max(0.8, s * 0.025)
    ctx.stroke()
  }
}

function drawLevelBadge(
  ctx: CanvasRenderingContext2D,
  s: number,
  level: number,
  path: UpgradePath | null,
  accent: string,
): void {
  if (level < 2 && !path) return
  const bx = s * 0.4
  const by = -s * 0.4
  const brass = level >= 3
  ctx.fillStyle = '#0d0f14'
  ctx.strokeStyle = brass ? BRASS : accent
  ctx.lineWidth = brass ? 1.6 : 1.2
  const bw = s * 0.22
  const bh = s * 0.18
  ctx.beginPath()
  if (path === 'a') {
    ctx.moveTo(bx, by - bh)
    ctx.lineTo(bx + bw, by)
    ctx.lineTo(bx, by + bh)
    ctx.lineTo(bx - bw, by)
  } else if (path === 'b') {
    ctx.rect(bx - bw * 0.7, by - bh * 0.7, bw * 1.4, bh * 1.4)
  } else {
    ctx.arc(bx, by, bw * 0.65, 0, Math.PI * 2)
  }
  ctx.fill()
  ctx.stroke()
  if (brass) {
    ctx.fillStyle = BRASS_HI
    ctx.beginPath()
    for (let i = 0; i < 10; i++) {
      const a = (Math.PI * i) / 5 - Math.PI / 2
      const rr = i % 2 === 0 ? s * 0.1 : s * 0.045
      const px = bx + Math.cos(a) * rr
      const py = by + Math.sin(a) * rr
      if (i === 0) ctx.moveTo(px, py)
      else ctx.lineTo(px, py)
    }
    ctx.closePath()
    ctx.fill()
  }
}

/** L3: brass collar around the hub plus a hot core. */
function drawLevel3Core(ctx: CanvasRenderingContext2D, s: number, tint: string, hubX: number): void {
  ctx.strokeStyle = BRASS
  ctx.lineWidth = Math.max(1.6, s * 0.06)
  ctx.beginPath()
  ctx.arc(hubX * s, 0, s * 0.27, 0, Math.PI * 2)
  ctx.stroke()
  ctx.strokeStyle = BRASS_HI
  ctx.lineWidth = Math.max(0.7, s * 0.02)
  ctx.beginPath()
  ctx.arc(hubX * s, 0, s * 0.27, -Math.PI * 0.9, -Math.PI * 0.2)
  ctx.stroke()
  glowDot(ctx, hubX * s, 0, s * 0.13, tint)
}

// ——— Tower turrets (aim = +x) ———

function drawBasicTurret(ctx: CanvasRenderingContext2D, s: number, p: TowerPal, rc: number): void {
  for (const sy of [-1, 1]) {
    ctx.fillStyle = p.lo
    ctx.beginPath()
    ctx.moveTo(-s * 0.02, sy * s * 0.2)
    ctx.lineTo(s * 0.2, sy * s * 0.15)
    ctx.lineTo(s * 0.16, sy * s * 0.27)
    ctx.lineTo(-s * 0.1, sy * s * 0.27)
    ctx.closePath()
    ctx.fill()
    ctx.strokeStyle = 'rgba(0,0,0,0.5)'
    ctx.lineWidth = 0.8
    ctx.stroke()
  }
  disc(ctx, -s * 0.06, 0, s * 0.23, p.gun, p.accent, Math.max(1, s * 0.05))
  ctx.save()
  ctx.translate(-rc, 0)
  cyl(ctx, s * 0.1, -s * 0.075, s * 0.34, s * 0.15, p.steel, p.steelHi, p.gun)
  cyl(ctx, s * 0.42, -s * 0.105, s * 0.13, s * 0.21, p.gun, p.gunHi, '#1b1f26')
  ctx.fillStyle = '#0c0e12'
  ctx.fillRect(s * 0.47, -s * 0.1, s * 0.015, s * 0.07)
  ctx.fillRect(s * 0.47, s * 0.03, s * 0.015, s * 0.07)
  ctx.restore()
  plate(ctx, -s * 0.2, -s * 0.14, s * 0.3, s * 0.28, s * 0.07, p.fill, p.hi)
  disc(ctx, -s * 0.04, 0, s * 0.055, p.hi)
}

function drawSniperTurret(ctx: CanvasRenderingContext2D, s: number, p: TowerPal, rc: number): void {
  for (const sy of [-1, 1]) {
    ctx.fillStyle = p.lo
    ctx.beginPath()
    ctx.moveTo(-s * 0.05, sy * s * 0.1)
    ctx.lineTo(-s * 0.34, sy * s * 0.32)
    ctx.lineTo(-s * 0.26, sy * s * 0.08)
    ctx.closePath()
    ctx.fill()
    ctx.strokeStyle = 'rgba(0,0,0,0.5)'
    ctx.lineWidth = 0.8
    ctx.stroke()
  }
  plate(ctx, -s * 0.26, -s * 0.12, s * 0.4, s * 0.24, s * 0.08, p.fill, p.hi)
  disc(ctx, -s * 0.04, 0, s * 0.1, p.gun, p.accent, 1)
  ctx.save()
  ctx.translate(-rc, 0)
  cyl(ctx, s * 0.1, -s * 0.04, s * 0.58, s * 0.08, p.steel, p.steelHi, p.gun)
  ctx.fillStyle = p.gun
  for (const bx of [0.24, 0.4]) ctx.fillRect(s * bx, -s * 0.065, s * 0.03, s * 0.13)
  cyl(ctx, s * 0.64, -s * 0.07, s * 0.08, s * 0.14, p.gun, p.gunHi, '#1b1f26')
  ctx.restore()
  cyl(ctx, -s * 0.12, -s * 0.24, s * 0.34, s * 0.085, p.gun, p.gunHi, '#1b1f26')
  disc(ctx, s * 0.22, -s * 0.198, s * 0.055, '#10131a', p.accent, 1)
  disc(ctx, s * 0.22, -s * 0.198, s * 0.028, lighten(p.accent, 0.5))
  disc(ctx, -s * 0.1, -s * 0.198, s * 0.04, p.gun, p.steel, 0.8)
}

function drawSplashMortar(ctx: CanvasRenderingContext2D, s: number, p: TowerPal, rc: number): void {
  disc(ctx, -s * 0.08, 0, s * 0.3, p.gun, p.accent, Math.max(1, s * 0.06))
  ctx.strokeStyle = 'rgba(255,255,255,0.12)'
  ctx.lineWidth = 1
  ctx.beginPath()
  ctx.arc(-s * 0.08, 0, s * 0.24, Math.PI * 1.1, Math.PI * 1.7)
  ctx.stroke()
  for (const sy of [-1, 1]) {
    disc(ctx, -s * 0.28, sy * s * 0.2, s * 0.055, BRASS, '#6a5316', 0.8)
    disc(ctx, -s * 0.28, sy * s * 0.2, s * 0.025, BRASS_HI)
  }
  disc(ctx, -s * 0.08, 0, s * 0.19, p.fill, 'rgba(0,0,0,0.5)', 0.9)
  ctx.save()
  ctx.translate(-rc, 0)
  const g = ctx.createLinearGradient(0, -s * 0.2, 0, s * 0.2)
  g.addColorStop(0, p.gunHi)
  g.addColorStop(0.5, p.gun)
  g.addColorStop(1, '#171a20')
  ctx.fillStyle = g
  ctx.beginPath()
  ctx.moveTo(s * 0.0, -s * 0.14)
  ctx.lineTo(s * 0.36, -s * 0.2)
  ctx.lineTo(s * 0.36, s * 0.2)
  ctx.lineTo(s * 0.0, s * 0.14)
  ctx.closePath()
  ctx.fill()
  ctx.strokeStyle = 'rgba(0,0,0,0.55)'
  ctx.lineWidth = 0.9
  ctx.stroke()
  cyl(ctx, s * 0.34, -s * 0.23, s * 0.07, s * 0.46, p.steel, p.steelHi, p.gun)
  ctx.fillStyle = '#0a0b0e'
  ctx.fillRect(s * 0.4, -s * 0.16, s * 0.02, s * 0.32)
  ctx.restore()
}

function drawSlowCryo(ctx: CanvasRenderingContext2D, s: number, p: TowerPal, rc: number): void {
  for (const sy of [-1, 1]) {
    cyl(ctx, -s * 0.28, sy > 0 ? s * 0.14 : -s * 0.27, s * 0.28, s * 0.13, p.fill, p.hi, p.lo)
    ctx.fillStyle = 'rgba(255,255,255,0.35)'
    ctx.fillRect(-s * 0.2, sy > 0 ? s * 0.16 : -s * 0.25, s * 0.12, s * 0.02)
    ctx.strokeStyle = p.steel
    ctx.lineWidth = Math.max(1, s * 0.035)
    ctx.beginPath()
    ctx.moveTo(0, sy * s * 0.2)
    ctx.lineTo(s * 0.05, sy * s * 0.08)
    ctx.stroke()
  }
  disc(ctx, 0, 0, s * 0.2, p.gun, p.accent, Math.max(1, s * 0.05))
  ctx.save()
  ctx.translate(-rc * 0.6, 0)
  ctx.fillStyle = p.fill
  ctx.strokeStyle = p.accent
  ctx.lineWidth = Math.max(1, s * 0.05)
  ctx.beginPath()
  ctx.moveTo(s * 0.06, -s * 0.12)
  ctx.lineTo(s * 0.34, -s * 0.21)
  ctx.lineTo(s * 0.4, 0)
  ctx.lineTo(s * 0.34, s * 0.21)
  ctx.lineTo(s * 0.06, s * 0.12)
  ctx.closePath()
  ctx.fill()
  ctx.stroke()
  ctx.fillStyle = 'rgba(235, 252, 255, 0.55)'
  ctx.beginPath()
  ctx.moveTo(s * 0.1, 0)
  ctx.lineTo(s * 0.32, -s * 0.12)
  ctx.lineTo(s * 0.32, s * 0.12)
  ctx.closePath()
  ctx.fill()
  ctx.fillStyle = '#e6fbff'
  ctx.beginPath()
  ctx.moveTo(s * 0.5, 0)
  ctx.lineTo(s * 0.4, -s * 0.07)
  ctx.lineTo(s * 0.36, 0)
  ctx.lineTo(s * 0.4, s * 0.07)
  ctx.closePath()
  ctx.fill()
  ctx.restore()
}

function drawLaserEmitter(ctx: CanvasRenderingContext2D, s: number, p: TowerPal, rc: number): void {
  for (const sy of [-1, 1]) {
    plate(ctx, -s * 0.32, sy > 0 ? s * 0.08 : -s * 0.24, s * 0.22, s * 0.16, s * 0.04, p.gun, p.gunHi)
    ctx.fillStyle = lighten(p.accent, 0.35)
    ctx.fillRect(-s * 0.28, sy > 0 ? s * 0.13 : -s * 0.19, s * 0.1, s * 0.03)
  }
  ctx.fillStyle = p.gun
  ctx.strokeStyle = p.accent
  ctx.lineWidth = Math.max(1, s * 0.05)
  ctx.beginPath()
  for (let i = 0; i < 6; i++) {
    const a = (Math.PI / 3) * i + Math.PI / 6
    const px = -s * 0.02 + Math.cos(a) * s * 0.22
    const py = Math.sin(a) * s * 0.22
    if (i === 0) ctx.moveTo(px, py)
    else ctx.lineTo(px, py)
  }
  ctx.closePath()
  ctx.fill()
  ctx.stroke()
  plate(ctx, -s * 0.14, -s * 0.1, s * 0.2, s * 0.2, s * 0.04, p.fill, p.hi)
  ctx.save()
  ctx.translate(-rc * 0.5, 0)
  cyl(ctx, s * 0.08, -s * 0.065, s * 0.36, s * 0.13, p.gun, p.gunHi, '#171a20')
  ctx.fillStyle = lighten(p.accent, 0.4)
  ctx.shadowColor = p.accent
  ctx.shadowBlur = s * 0.2
  ctx.fillRect(s * 0.12, -s * 0.014, s * 0.3, s * 0.028)
  ctx.shadowBlur = 0
  ctx.strokeStyle = p.steelHi
  ctx.lineWidth = Math.max(1, s * 0.04)
  ctx.beginPath()
  ctx.ellipse(s * 0.45, 0, s * 0.035, s * 0.12, 0, 0, Math.PI * 2)
  ctx.stroke()
  glowDot(ctx, s * 0.48, 0, s * 0.07, p.accent)
  ctx.restore()
}

function drawPoisonBrewer(ctx: CanvasRenderingContext2D, s: number, p: TowerPal, rc: number): void {
  ctx.fillStyle = p.gun
  ctx.strokeStyle = p.accent
  ctx.lineWidth = Math.max(1, s * 0.06)
  ctx.beginPath()
  ctx.ellipse(-s * 0.12, 0, s * 0.24, s * 0.28, 0, 0, Math.PI * 2)
  ctx.fill()
  ctx.stroke()
  const liq = ctx.createLinearGradient(0, -s * 0.2, 0, s * 0.2)
  liq.addColorStop(0, '#b8e86a')
  liq.addColorStop(1, '#4f8f2a')
  ctx.fillStyle = liq
  ctx.beginPath()
  ctx.ellipse(-s * 0.12, 0, s * 0.18, s * 0.21, 0, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = 'rgba(255,255,255,0.5)'
  disc(ctx, -s * 0.18, -s * 0.07, s * 0.035, 'rgba(255,255,255,0.55)')
  disc(ctx, -s * 0.06, s * 0.06, s * 0.025, 'rgba(255,255,255,0.4)')
  disc(ctx, -s * 0.14, s * 0.12, s * 0.02, 'rgba(255,255,255,0.35)')
  ctx.strokeStyle = p.fill
  ctx.lineWidth = Math.max(1.4, s * 0.06)
  ctx.beginPath()
  ctx.moveTo(-s * 0.02, -s * 0.18)
  ctx.quadraticCurveTo(s * 0.1, -s * 0.28, s * 0.16, -s * 0.06)
  ctx.stroke()
  ctx.save()
  ctx.translate(-rc, 0)
  cyl(ctx, s * 0.1, -s * 0.06, s * 0.28, s * 0.12, p.steel, p.steelHi, p.gun)
  ctx.fillStyle = p.gun
  ctx.strokeStyle = 'rgba(0,0,0,0.55)'
  ctx.lineWidth = 0.9
  ctx.beginPath()
  ctx.moveTo(s * 0.36, -s * 0.07)
  ctx.lineTo(s * 0.48, -s * 0.13)
  ctx.lineTo(s * 0.48, s * 0.13)
  ctx.lineTo(s * 0.36, s * 0.07)
  ctx.closePath()
  ctx.fill()
  ctx.stroke()
  disc(ctx, s * 0.47, 0, s * 0.04, '#8fd14f')
  ctx.restore()
}

function drawVolleyRack(ctx: CanvasRenderingContext2D, s: number, p: TowerPal, rc: number): void {
  plate(ctx, -s * 0.28, -s * 0.28, s * 0.34, s * 0.56, s * 0.06, p.gun, p.gunHi)
  ctx.fillStyle = p.fill
  ctx.fillRect(-s * 0.24, -s * 0.05, s * 0.26, s * 0.1)
  disc(ctx, -s * 0.12, 0, s * 0.08, p.gunHi, p.accent, 1)
  const offs = [-0.15, 0, 0.15]
  offs.forEach((off, i) => {
    ctx.save()
    ctx.translate(-rc * (i === 1 ? 1 : 0.65), 0)
    cyl(ctx, s * 0.04, s * off - s * 0.055, s * 0.4, s * 0.11, p.steel, p.steelHi, p.gun)
    cyl(ctx, s * 0.42, s * off - s * 0.065, s * 0.04, s * 0.13, p.gun, p.gunHi, '#171a20')
    ctx.restore()
  })
  ctx.fillStyle = p.fill
  ctx.fillRect(s * 0.16, -s * 0.24, s * 0.05, s * 0.48)
  ctx.fillStyle = 'rgba(255,255,255,0.25)'
  ctx.fillRect(s * 0.16, -s * 0.24, s * 0.012, s * 0.48)
}

function drawSupportBeacon(ctx: CanvasRenderingContext2D, s: number, p: TowerPal): void {
  disc(ctx, 0, 0, s * 0.3, p.gun, p.accent, Math.max(1.2, s * 0.06))
  ctx.strokeStyle = p.fill + 'aa'
  ctx.lineWidth = Math.max(1, s * 0.04)
  ctx.beginPath()
  ctx.arc(0, 0, s * 0.22, 0, Math.PI * 2)
  ctx.stroke()
  for (let i = 0; i < 4; i++) {
    const a = (Math.PI / 2) * i + Math.PI / 4
    ctx.strokeStyle = p.steel
    ctx.lineWidth = Math.max(1.2, s * 0.06)
    ctx.beginPath()
    ctx.moveTo(Math.cos(a) * s * 0.2, Math.sin(a) * s * 0.2)
    ctx.lineTo(Math.cos(a) * s * 0.38, Math.sin(a) * s * 0.38)
    ctx.stroke()
    disc(ctx, Math.cos(a) * s * 0.4, Math.sin(a) * s * 0.4, s * 0.05, p.fill, p.accent, 1)
  }
  const g = ctx.createLinearGradient(-s * 0.1, -s * 0.2, s * 0.1, s * 0.2)
  g.addColorStop(0, lighten(p.fill, 0.5))
  g.addColorStop(1, p.fill)
  ctx.fillStyle = g
  ctx.beginPath()
  ctx.moveTo(0, -s * 0.2)
  ctx.lineTo(s * 0.12, 0)
  ctx.lineTo(0, s * 0.2)
  ctx.lineTo(-s * 0.12, 0)
  ctx.closePath()
  ctx.fill()
  ctx.strokeStyle = p.accent
  ctx.lineWidth = 1
  ctx.stroke()
}

function drawFlameThrower(ctx: CanvasRenderingContext2D, s: number, p: TowerPal, rc: number): void {
  for (const sy of [-1, 1]) {
    const ty = sy > 0 ? s * 0.1 : -s * 0.26
    cyl(ctx, -s * 0.32, ty, s * 0.34, s * 0.16, p.fill, p.hi, p.lo)
    ctx.fillStyle = 'rgba(0,0,0,0.4)'
    ctx.fillRect(-s * 0.22, ty, s * 0.025, s * 0.16)
    ctx.fillRect(-s * 0.1, ty, s * 0.025, s * 0.16)
  }
  disc(ctx, -s * 0.02, 0, s * 0.18, p.gun, p.accent, 1.2)
  disc(ctx, -s * 0.1, 0, s * 0.06, '#e9edf2', '#555', 0.8)
  ctx.strokeStyle = '#c0392b'
  ctx.lineWidth = 1
  ctx.beginPath()
  ctx.moveTo(-s * 0.1, 0)
  ctx.lineTo(-s * 0.08, -s * 0.04)
  ctx.stroke()
  ctx.save()
  ctx.translate(-rc * 0.7, 0)
  cyl(ctx, s * 0.08, -s * 0.065, s * 0.34, s * 0.13, p.steel, p.steelHi, p.gun)
  ctx.fillStyle = p.gun
  ctx.strokeStyle = 'rgba(0,0,0,0.55)'
  ctx.lineWidth = 0.9
  ctx.beginPath()
  ctx.moveTo(s * 0.4, -s * 0.08)
  ctx.lineTo(s * 0.52, -s * 0.15)
  ctx.lineTo(s * 0.52, s * 0.15)
  ctx.lineTo(s * 0.4, s * 0.08)
  ctx.closePath()
  ctx.fill()
  ctx.stroke()
  glowDot(ctx, s * 0.53, 0, s * 0.06, '#7fd0ff')
  ctx.restore()
}

function drawBombLauncher(ctx: CanvasRenderingContext2D, s: number, p: TowerPal, rc: number): void {
  disc(ctx, -s * 0.08, 0, s * 0.3, p.gun, p.accent, Math.max(1.2, s * 0.06))
  disc(ctx, -s * 0.08, 0, s * 0.2, p.fill, 'rgba(0,0,0,0.5)', 0.9)
  disc(ctx, -s * 0.18, 0, s * 0.09, '#15171c', p.steel, 1)
  ctx.strokeStyle = BRASS_HI
  ctx.lineWidth = 1.2
  ctx.beginPath()
  ctx.moveTo(-s * 0.22, -s * 0.07)
  ctx.quadraticCurveTo(-s * 0.26, -s * 0.16, -s * 0.2, -s * 0.18)
  ctx.stroke()
  ctx.save()
  ctx.translate(-rc, 0)
  const g = ctx.createLinearGradient(0, -s * 0.17, 0, s * 0.17)
  g.addColorStop(0, p.gunHi)
  g.addColorStop(0.5, p.gun)
  g.addColorStop(1, '#14161b')
  ctx.fillStyle = g
  ctx.beginPath()
  roundRectPath(ctx, s * 0.0, -s * 0.17, s * 0.4, s * 0.34, s * 0.06)
  ctx.fill()
  ctx.strokeStyle = 'rgba(0,0,0,0.55)'
  ctx.lineWidth = 0.9
  ctx.stroke()
  ctx.fillStyle = BRASS
  ctx.fillRect(s * 0.1, -s * 0.17, s * 0.045, s * 0.34)
  ctx.fillRect(s * 0.26, -s * 0.17, s * 0.045, s * 0.34)
  cyl(ctx, s * 0.38, -s * 0.2, s * 0.07, s * 0.4, p.steel, p.steelHi, p.gun)
  ctx.restore()
}

function drawFlakCannon(ctx: CanvasRenderingContext2D, s: number, p: TowerPal, rc: number): void {
  disc(ctx, -s * 0.22, -s * 0.26, s * 0.1, '#1b1f26', BRASS, 1)
  disc(ctx, -s * 0.22, -s * 0.26, s * 0.04, BRASS_HI)
  ctx.strokeStyle = p.steel
  ctx.lineWidth = Math.max(1, s * 0.03)
  ctx.beginPath()
  ctx.moveTo(-s * 0.2, s * 0.14)
  ctx.lineTo(-s * 0.2, s * 0.24)
  ctx.stroke()
  ctx.fillStyle = p.gunHi
  ctx.strokeStyle = p.steelHi
  ctx.lineWidth = 1
  ctx.beginPath()
  ctx.ellipse(-s * 0.2, s * 0.28, s * 0.05, s * 0.12, 0, 0, Math.PI * 2)
  ctx.fill()
  ctx.stroke()
  plate(ctx, -s * 0.26, -s * 0.18, s * 0.38, s * 0.36, s * 0.07, p.fill, p.hi)
  ctx.fillStyle = 'rgba(0,0,0,0.3)'
  ctx.fillRect(-s * 0.1, -s * 0.18, s * 0.025, s * 0.36)
  for (const [i, sy] of [-1, 1].entries()) {
    ctx.save()
    ctx.translate(-rc * (i === 0 ? 1 : 0.7), 0)
    const y = sy * s * 0.13 - s * 0.045
    cyl(ctx, s * 0.1, y, s * 0.42, s * 0.09, p.steel, p.steelHi, p.gun)
    cyl(ctx, s * 0.5, y - s * 0.012, s * 0.07, s * 0.114, p.gun, p.gunHi, '#14161b')
    ctx.restore()
  }
  disc(ctx, -s * 0.02, 0, s * 0.1, p.gun, p.accent, 1.2)
}

// ——— Upgrade modules ———

function drawSupportModule(ctx: CanvasRenderingContext2D, s: number, p: TowerPal, path: UpgradePath | null): void {
  if (!path) return
  if (path === 'a') {
    ctx.strokeStyle = p.steelHi
    ctx.lineWidth = Math.max(1.2, s * 0.045)
    ctx.beginPath()
    ctx.moveTo(-s * 0.04, -s * 0.3)
    ctx.lineTo(-s * 0.04, -s * 0.7)
    ctx.stroke()
    ctx.fillStyle = PATH_A
    ctx.strokeStyle = '#7a5a00'
    ctx.lineWidth = 0.9
    ctx.beginPath()
    ctx.moveTo(-s * 0.04, -s * 0.7)
    ctx.lineTo(s * 0.3, -s * 0.6)
    ctx.lineTo(s * 0.16, -s * 0.52)
    ctx.lineTo(s * 0.3, -s * 0.44)
    ctx.lineTo(-s * 0.04, -s * 0.46)
    ctx.closePath()
    ctx.fill()
    ctx.stroke()
  } else {
    ctx.strokeStyle = PATH_B
    ctx.lineWidth = Math.max(1.4, s * 0.05)
    for (const rr of [0.34, 0.44]) {
      ctx.beginPath()
      ctx.arc(0, 0, s * rr, -Math.PI * 0.15, Math.PI * 0.55)
      ctx.stroke()
      ctx.beginPath()
      ctx.arc(0, 0, s * rr, Math.PI * 0.85, Math.PI * 1.55)
      ctx.stroke()
    }
    ctx.strokeStyle = '#d6f0ff'
    ctx.lineWidth = 1.2
    ctx.beginPath()
    ctx.moveTo(-s * 0.06, -s * 0.12)
    ctx.lineTo(s * 0.03, -s * 0.02)
    ctx.lineTo(-s * 0.03, s * 0.02)
    ctx.lineTo(s * 0.06, s * 0.12)
    ctx.stroke()
  }
}

/** A / B modules ride on the rotating turret so they track aim and read at a glance. */
function drawPathModule(
  ctx: CanvasRenderingContext2D,
  type: TowerId,
  s: number,
  p: TowerPal,
  path: UpgradePath,
  level: number,
): void {
  const tint = path === 'a' ? PATH_A : PATH_B
  const dim = path === 'a' ? '#8a6d00' : '#2a6a96'
  const L = level >= 3 ? 1.12 : 1
  ctx.save()
  ctx.lineWidth = Math.max(1, s * 0.04)
  switch (type) {
    case 'basic':
      if (path === 'a') {
        for (const sy of [-1, 1]) {
          cyl(ctx, s * 0.04, sy * s * 0.22 - s * 0.03, s * 0.34 * L, s * 0.06, p.steel, p.steelHi, p.gun)
          ctx.fillStyle = tint
          ctx.fillRect(s * 0.38 * L, sy * s * 0.22 - s * 0.04, s * 0.04, s * 0.08)
        }
      } else {
        for (const sy of [-1, 1]) plate(ctx, -s * 0.02, sy * s * 0.26 - s * 0.05, s * 0.3, s * 0.1, s * 0.03, p.gun, p.gunHi)
        ctx.fillStyle = tint
        for (const sy of [-1, 1]) ctx.fillRect(s * 0.06, sy * s * 0.26 - s * 0.012, s * 0.18, s * 0.024)
        ctx.strokeStyle = tint
        ctx.strokeRect(s * 0.4, -s * 0.12, s * 0.17, s * 0.24)
      }
      break
    case 'sniper':
      if (path === 'a') {
        ctx.strokeStyle = tint
        ctx.lineWidth = Math.max(1.2, s * 0.04)
        ctx.beginPath()
        ctx.moveTo(s * 0.7, 0)
        ctx.lineTo(s * 0.92 * L, 0)
        ctx.stroke()
        ctx.fillStyle = tint
        for (const bx of [0.78, 0.88]) {
          ctx.beginPath()
          ctx.moveTo(s * bx, -s * 0.06)
          ctx.lineTo(s * (bx + 0.04), 0)
          ctx.lineTo(s * bx, s * 0.06)
          ctx.closePath()
          ctx.fill()
        }
      } else {
        disc(ctx, s * 0.22, -s * 0.198, s * 0.095, '#0d0f14', tint, 1.4)
        glowDot(ctx, s * 0.22, -s * 0.198, s * 0.07, '#ff6a4a')
        ctx.strokeStyle = tint
        ctx.lineWidth = 0.8
        ctx.beginPath()
        ctx.moveTo(s * 0.12, -s * 0.198)
        ctx.lineTo(s * 0.32, -s * 0.198)
        ctx.moveTo(s * 0.22, -s * 0.3)
        ctx.lineTo(s * 0.22, -s * 0.1)
        ctx.stroke()
      }
      break
    case 'splash':
      if (path === 'a') {
        ctx.strokeStyle = tint
        ctx.lineWidth = Math.max(1.6, s * 0.06)
        ctx.beginPath()
        ctx.arc(s * 0.38, 0, s * 0.27 * L, -Math.PI * 0.42, Math.PI * 0.42)
        ctx.stroke()
        ctx.beginPath()
        ctx.arc(s * 0.38, 0, s * 0.35 * L, -Math.PI * 0.32, Math.PI * 0.32)
        ctx.stroke()
      } else {
        for (const oy of [-0.2, 0, 0.2]) {
          disc(ctx, -s * 0.32, oy * s, s * 0.07, '#15171c', tint, 1.2)
          disc(ctx, -s * 0.32, oy * s, s * 0.03, tint)
        }
      }
      break
    case 'slow':
      if (path === 'a') {
        ctx.fillStyle = tint
        for (const a of [-0.5, 0, 0.5]) {
          ctx.save()
          ctx.translate(s * 0.4, 0)
          ctx.rotate(a)
          ctx.beginPath()
          ctx.moveTo(s * 0.2 * L, 0)
          ctx.lineTo(0, -s * 0.045)
          ctx.lineTo(0, s * 0.045)
          ctx.closePath()
          ctx.fill()
          ctx.restore()
        }
      } else {
        ctx.strokeStyle = tint
        ctx.lineWidth = Math.max(1.4, s * 0.05)
        for (const rr of [0.29, 0.35]) {
          ctx.beginPath()
          ctx.arc(0, 0, s * rr, Math.PI * 0.55, Math.PI * 1.45)
          ctx.stroke()
        }
        ctx.beginPath()
        ctx.arc(0, 0, s * 0.3, -Math.PI * 0.45, Math.PI * 0.45)
        ctx.stroke()
      }
      break
    case 'laser':
      if (path === 'a') {
        cyl(ctx, s * 0.1, -s * 0.2, s * 0.36 * L, s * 0.05, p.steel, p.steelHi, p.gun)
        glowDot(ctx, s * 0.48 * L, -s * 0.175, s * 0.05, tint)
      } else {
        ctx.fillStyle = hexAlpha(tint, 0.35)
        ctx.strokeStyle = tint
        ctx.lineWidth = 1
        ctx.beginPath()
        ctx.moveTo(s * 0.5, 0)
        ctx.lineTo(s * 0.7 * L, -s * 0.22)
        ctx.lineTo(s * 0.7 * L, s * 0.22)
        ctx.closePath()
        ctx.fill()
        ctx.stroke()
        ctx.beginPath()
        ctx.moveTo(s * 0.5, 0)
        ctx.lineTo(s * 0.7 * L, 0)
        ctx.stroke()
      }
      break
    case 'poison':
      if (path === 'a') {
        disc(ctx, -s * 0.12, -s * 0.36, s * 0.07, '#9be05a', dim, 1)
        disc(ctx, s * 0.04, -s * 0.34, s * 0.055, tint, dim, 1)
      } else {
        for (const [ox, oy] of [
          [-s * 0.3, -s * 0.18],
          [-s * 0.34, s * 0.04],
          [-s * 0.28, s * 0.24],
        ] as const) {
          disc(ctx, ox, oy, s * 0.07, hexAlpha(tint, 0.85), '#1b4a70', 1)
          disc(ctx, ox - s * 0.015, oy - s * 0.015, s * 0.02, 'rgba(255,255,255,0.7)')
        }
      }
      break
    case 'multishot':
      if (path === 'a') {
        for (const sy of [-1, 1]) {
          cyl(ctx, s * 0.06, sy * s * 0.32 - s * 0.045, s * 0.34, s * 0.09, p.steel, p.steelHi, p.gun)
          ctx.fillStyle = tint
          ctx.fillRect(s * 0.4, sy * s * 0.32 - s * 0.05, s * 0.04, s * 0.1)
        }
      } else {
        plate(ctx, -s * 0.44, -s * 0.3, s * 0.16, s * 0.6, s * 0.04, p.gun, p.gunHi)
        for (let i = 0; i < 5; i++) disc(ctx, -s * 0.36, -s * 0.22 + i * s * 0.11, s * 0.035, tint)
      }
      break
    case 'flame':
      if (path === 'a') {
        const g = ctx.createLinearGradient(0, -s * 0.18, 0, s * 0.18)
        g.addColorStop(0, lighten(tint, 0.25))
        g.addColorStop(1, dim)
        ctx.fillStyle = g
        ctx.beginPath()
        roundRectPath(ctx, -s * 0.4, -s * 0.12, s * 0.36, s * 0.24, s * 0.1)
        ctx.fill()
        ctx.strokeStyle = 'rgba(0,0,0,0.55)'
        ctx.stroke()
        ctx.fillStyle = 'rgba(0,0,0,0.35)'
        ctx.fillRect(-s * 0.28, -s * 0.12, s * 0.025, s * 0.24)
      } else {
        ctx.strokeStyle = tint
        ctx.lineWidth = Math.max(1.6, s * 0.06)
        for (const [rr, ar] of [
          [0.2, 0.5],
          [0.3, 0.42],
        ] as const) {
          ctx.beginPath()
          ctx.arc(s * 0.46, 0, s * rr * L, -Math.PI * ar, Math.PI * ar)
          ctx.stroke()
        }
      }
      break
    case 'bomb':
      if (path === 'a') {
        disc(ctx, s * 0.12, 0, s * 0.14 * L, '#14161b', tint, 1.6)
        ctx.strokeStyle = tint
        ctx.lineWidth = 1.2
        ctx.beginPath()
        ctx.arc(s * 0.12, 0, s * 0.08, 0, Math.PI * 2)
        ctx.stroke()
        ctx.fillStyle = tint
        ctx.fillRect(s * 0.04, -s * 0.015, s * 0.16, s * 0.03)
      } else {
        for (const sy of [-1, 1]) {
          cyl(ctx, s * 0.02, sy * s * 0.27 - s * 0.05, s * 0.34, s * 0.1, p.gun, p.gunHi, '#14161b')
          cyl(ctx, s * 0.34, sy * s * 0.27 - s * 0.065, s * 0.05, s * 0.13, p.steel, p.steelHi, p.gun)
          ctx.fillStyle = tint
          ctx.fillRect(s * 0.1, sy * s * 0.27 - s * 0.05, s * 0.03, s * 0.1)
        }
      }
      break
    case 'flak':
      if (path === 'a') {
        cyl(ctx, s * 0.1, -s * 0.04, s * 0.38, s * 0.08, p.steel, p.steelHi, p.gun)
        ctx.strokeStyle = tint
        ctx.lineWidth = Math.max(1.4, s * 0.05)
        for (const bx of [0.58, 0.66]) {
          ctx.beginPath()
          ctx.arc(s * bx, 0, s * 0.1, -Math.PI * 0.4, Math.PI * 0.4)
          ctx.stroke()
        }
      } else {
        ctx.fillStyle = p.gunHi
        ctx.strokeStyle = tint
        ctx.lineWidth = 1.2
        ctx.beginPath()
        roundRectPath(ctx, -s * 0.34, s * 0.12, s * 0.2, s * 0.36 * L, s * 0.03)
        ctx.fill()
        ctx.stroke()
        for (let i = 0; i < 3; i++) {
          ctx.beginPath()
          ctx.moveTo(-s * 0.32, s * 0.2 + i * s * 0.09)
          ctx.lineTo(-s * 0.16, s * 0.2 + i * s * 0.09)
          ctx.stroke()
        }
        for (const sy of [-1, 1]) {
          ctx.fillStyle = tint
          ctx.fillRect(s * 0.6, sy * s * 0.13 - s * 0.015, s * 0.1, s * 0.03)
        }
      }
      break
    default:
      break
  }
  ctx.restore()
}

// ——— Muzzle flashes ———

function drawMuzzleFlash(
  ctx: CanvasRenderingContext2D,
  type: TowerId,
  s: number,
  p: TowerPal,
  m: number,
  rc: number,
): void {
  const tips: Partial<Record<TowerId, number>> = {
    basic: 0.56,
    sniper: 0.72,
    splash: 0.44,
    slow: 0.5,
    laser: 0.52,
    poison: 0.5,
    multishot: 0.48,
    flame: 0.56,
    bomb: 0.46,
    flak: 0.58,
  }
  const tx = (tips[type] ?? 0.5) * s - rc
  ctx.save()
  ctx.translate(tx, 0)
  const a = ctx.globalAlpha
  ctx.globalAlpha = a * m
  switch (type) {
    case 'flame': {
      const len = s * (0.28 + m * 0.3)
      const g = ctx.createLinearGradient(0, 0, len, 0)
      g.addColorStop(0, '#fffbe0')
      g.addColorStop(0.3, '#ffb347')
      g.addColorStop(1, 'rgba(231, 76, 60, 0)')
      ctx.fillStyle = g
      ctx.beginPath()
      ctx.moveTo(0, -s * 0.05)
      ctx.quadraticCurveTo(len * 0.6, -s * 0.2 * (0.6 + m), len, 0)
      ctx.quadraticCurveTo(len * 0.6, s * 0.2 * (0.6 + m), 0, s * 0.05)
      ctx.closePath()
      ctx.fill()
      break
    }
    case 'slow': {
      ctx.fillStyle = '#e6fbff'
      for (const [dx, dy, r] of [
        [0.08, 0, 0.07],
        [0.02, -0.12, 0.05],
        [0.04, 0.12, 0.05],
        [0.18, -0.06, 0.04],
      ] as const) {
        ctx.beginPath()
        ctx.moveTo(s * (dx + r), s * dy)
        ctx.lineTo(s * dx, s * (dy - r * 0.7))
        ctx.lineTo(s * (dx - r), s * dy)
        ctx.lineTo(s * dx, s * (dy + r * 0.7))
        ctx.closePath()
        ctx.fill()
      }
      ctx.globalAlpha = a * m * 0.5
      glowDot(ctx, 0, 0, s * 0.16, '#6fd7e8')
      break
    }
    case 'sniper': {
      ctx.strokeStyle = '#fff4c8'
      ctx.lineWidth = Math.max(1.2, s * 0.05)
      ctx.beginPath()
      ctx.moveTo(0, 0)
      ctx.lineTo(s * (0.35 + m * 0.2), 0)
      ctx.stroke()
      glowDot(ctx, 0, 0, s * 0.13, p.accent)
      break
    }
    case 'splash':
    case 'bomb': {
      glowDot(ctx, 0, 0, s * (0.16 + m * 0.08), '#ffb347')
      ctx.fillStyle = 'rgba(200, 196, 184, 0.7)'
      for (const [dx, dy, r] of [
        [0.1, -0.1, 0.09],
        [0.16, 0.06, 0.08],
        [0.04, 0.14, 0.06],
      ] as const) {
        ctx.beginPath()
        ctx.arc(s * dx * (1.6 - m * 0.6), s * dy, s * r, 0, Math.PI * 2)
        ctx.fill()
      }
      break
    }
    case 'laser': {
      glowDot(ctx, 0, 0, s * (0.14 + m * 0.08), lighten(p.accent, 0.3))
      ctx.strokeStyle = '#ffffff'
      ctx.lineWidth = 1.2
      ctx.beginPath()
      ctx.arc(0, 0, s * 0.1 * (1.4 - m * 0.4), 0, Math.PI * 2)
      ctx.stroke()
      break
    }
    case 'poison': {
      ctx.fillStyle = '#9be05a'
      for (const [dx, dy, r] of [
        [0.08, -0.04, 0.05],
        [0.16, 0.05, 0.04],
        [0.22, -0.02, 0.03],
      ] as const) {
        ctx.beginPath()
        ctx.arc(s * dx, s * dy, s * r, 0, Math.PI * 2)
        ctx.fill()
      }
      glowDot(ctx, 0, 0, s * 0.1, '#7bd34f')
      break
    }
    case 'multishot': {
      for (const off of [-0.15, 0, 0.15]) {
        ctx.save()
        ctx.translate(0, s * off)
        glowDot(ctx, 0, 0, s * 0.1, '#ffe08a')
        ctx.restore()
      }
      break
    }
    case 'flak': {
      for (const sy of [-1, 1]) {
        ctx.save()
        ctx.translate(0, sy * s * 0.13)
        glowDot(ctx, 0, 0, s * 0.11, '#ffe9a6')
        ctx.fillStyle = '#fff'
        ctx.beginPath()
        ctx.moveTo(s * 0.18, 0)
        ctx.lineTo(0, -s * 0.03)
        ctx.lineTo(0, s * 0.03)
        ctx.closePath()
        ctx.fill()
        ctx.restore()
      }
      break
    }
    default: {
      ctx.fillStyle = '#fff8e7'
      ctx.beginPath()
      ctx.moveTo(s * (0.2 + m * 0.1), 0)
      ctx.lineTo(s * 0.04, -s * 0.07)
      ctx.lineTo(-s * 0.02, 0)
      ctx.lineTo(s * 0.04, s * 0.07)
      ctx.closePath()
      ctx.fill()
      ctx.globalAlpha = a * m * 0.55
      glowDot(ctx, 0, 0, s * 0.15, p.accent)
    }
  }
  ctx.restore()
}

export function drawProjectileShape(
  ctx: CanvasRenderingContext2D,
  towerType: TowerId,
  x: number,
  y: number,
  vx: number,
  vy: number,
  fill: string,
  accent: string,
): void {
  const angle = Math.atan2(vy, vx)
  const spd = Math.hypot(vx, vy)
  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(angle)
  ctx.fillStyle = fill
  ctx.strokeStyle = accent
  ctx.lineWidth = 1

  switch (towerType) {
    case 'basic': {
      const len = 8
      ctx.fillStyle = lighten(fill, 0.15)
      ctx.beginPath()
      ctx.roundRect(-len * 0.35, -2.5, len * 0.55, 5, 1)
      if (!ctx.roundRect) ctx.rect(-len * 0.35, -2.5, len * 0.55, 5)
      ctx.fill()
      ctx.fillStyle = fill
      ctx.beginPath()
      ctx.moveTo(len, 0)
      ctx.lineTo(-len * 0.2, 3)
      ctx.lineTo(-len * 0.45, 0)
      ctx.lineTo(-len * 0.2, -3)
      ctx.closePath()
      ctx.fill()
      ctx.stroke()
      break
    }
    case 'sniper': {
      ctx.fillStyle = accent
      ctx.fillRect(-9, -1.5, 16, 3)
      ctx.fillStyle = fill
      ctx.beginPath()
      ctx.moveTo(10, 0)
      ctx.lineTo(2, 2.5)
      ctx.lineTo(2, -2.5)
      ctx.closePath()
      ctx.fill()
      ctx.stroke()
      break
    }
    case 'splash': {
      ctx.beginPath()
      for (let i = 0; i < 6; i++) {
        const a = (Math.PI / 3) * i
        const rr = i % 2 === 0 ? 5.5 : 3.5
        const px = Math.cos(a) * rr + 2
        const py = Math.sin(a) * rr
        if (i === 0) ctx.moveTo(px, py)
        else ctx.lineTo(px, py)
      }
      ctx.closePath()
      ctx.fill()
      ctx.stroke()
      ctx.fillStyle = lighten(fill, 0.3)
      ctx.beginPath()
      ctx.arc(0, 0, 2, 0, Math.PI * 2)
      ctx.fill()
      break
    }
    case 'slow': {
      ctx.fillStyle = lighten(fill, 0.25)
      ctx.beginPath()
      ctx.moveTo(7, 0)
      ctx.lineTo(0, 4.5)
      ctx.lineTo(-5, 0)
      ctx.lineTo(0, -4.5)
      ctx.closePath()
      ctx.fill()
      ctx.strokeStyle = 'rgba(255,255,255,0.6)'
      ctx.stroke()
      void spd
      break
    }
    case 'poison': {
      ctx.fillStyle = fill
      ctx.beginPath()
      ctx.arc(0, 0, 4.5, 0, Math.PI * 2)
      ctx.fill()
      ctx.fillStyle = accent
      ctx.beginPath()
      ctx.arc(1, -1, 1.5, 0, Math.PI * 2)
      ctx.fill()
      ctx.strokeStyle = accent
      ctx.beginPath()
      ctx.moveTo(3, 0)
      ctx.lineTo(8, 0)
      ctx.lineWidth = 2
      ctx.stroke()
      break
    }
    case 'multishot': {
      for (const off of [-3, 0, 3]) {
        ctx.fillStyle = off === 0 ? fill : darken(fill, 0.15)
        ctx.beginPath()
        ctx.moveTo(7, off)
        ctx.lineTo(-2, off + 2)
        ctx.lineTo(-2, off - 2)
        ctx.closePath()
        ctx.fill()
      }
      break
    }
    case 'laser':
      ctx.fillStyle = lighten(fill, 0.4)
      ctx.beginPath()
      ctx.arc(0, 0, 3, 0, Math.PI * 2)
      ctx.fill()
      break
    case 'flame': {
      ctx.fillStyle = fill
      ctx.beginPath()
      ctx.moveTo(9, 0)
      ctx.quadraticCurveTo(4, 5, -2, 3)
      ctx.quadraticCurveTo(1, 0, -2, -3)
      ctx.quadraticCurveTo(4, -5, 9, 0)
      ctx.fill()
      ctx.fillStyle = lighten(fill, 0.35)
      ctx.beginPath()
      ctx.arc(2, 0, 2.2, 0, Math.PI * 2)
      ctx.fill()
      break
    }
    case 'bomb': {
      ctx.beginPath()
      ctx.arc(1, 0, 5, 0, Math.PI * 2)
      ctx.fill()
      ctx.stroke()
      ctx.fillStyle = accent
      ctx.fillRect(-1, -7, 3, 4)
      break
    }
    case 'flak': {
      ctx.fillStyle = fill
      for (const off of [-2.5, 0, 2.5]) {
        ctx.beginPath()
        ctx.arc(4, off, 2.2, 0, Math.PI * 2)
        ctx.fill()
      }
      ctx.strokeStyle = accent
      ctx.beginPath()
      ctx.moveTo(-4, 0)
      ctx.lineTo(2, 0)
      ctx.stroke()
      break
    }
    default: {
      const len = 7
      ctx.beginPath()
      ctx.moveTo(len, 0)
      ctx.lineTo(-len * 0.5, 2)
      ctx.lineTo(-len * 0.5, -2)
      ctx.closePath()
      ctx.fill()
    }
  }
  ctx.restore()
}

export function drawLaserBeam(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  color: string,
  accent: string,
  width: number,
): void {
  ctx.save()
  const outer = width + 3
  ctx.strokeStyle = darken(color, 0.35) + 'aa'
  ctx.lineWidth = outer
  ctx.lineCap = 'round'
  ctx.beginPath()
  ctx.moveTo(x1, y1)
  ctx.lineTo(x2, y2)
  ctx.stroke()

  ctx.strokeStyle = color
  ctx.lineWidth = width
  ctx.shadowColor = accent
  ctx.shadowBlur = Math.min(10, width * 1.5)
  ctx.stroke()

  ctx.shadowBlur = 0
  ctx.strokeStyle = 'rgba(255,255,255,0.65)'
  ctx.lineWidth = Math.max(1, width * 0.3)
  ctx.stroke()

  const pulse = 4
  const t = Math.hypot(x2 - x1, y2 - y1)
  const steps = Math.max(2, Math.floor(t / 18))
  ctx.fillStyle = lighten(accent, 0.35)
  for (let i = 1; i < steps; i++) {
    const f = i / steps
    const px = x1 + (x2 - x1) * f
    const py = y1 + (y2 - y1) * f
    ctx.beginPath()
    ctx.arc(px, py, pulse * 0.15, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.restore()
}

export function drawSplashRing(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  color: string,
): void {
  ctx.save()
  ctx.strokeStyle = color + 'cc'
  ctx.fillStyle = color + '22'
  ctx.lineWidth = 2
  ctx.beginPath()
  ctx.arc(x, y, radius, 0, Math.PI * 2)
  ctx.fill()
  ctx.stroke()
  ctx.strokeStyle = lighten(color, 0.2) + '88'
  ctx.lineWidth = 1
  ctx.beginPath()
  ctx.arc(x, y, radius * 0.65, 0, Math.PI * 2)
  ctx.stroke()
  ctx.restore()
}

// ——— Enemies (all drawn facing +x, top-down) ———

interface EnemyPal {
  color: string
  hi: string
  lo: string
  outline: string
}

export function drawEnemyShape(
  ctx: CanvasRenderingContext2D,
  type: EnemyId,
  cx: number,
  cy: number,
  radius: number,
  fill: string,
  flash: boolean,
  armor: number,
  maxArmor: number,
  opts: EnemyDrawOpts = {},
): void {
  const pal: EnemyPal = {
    color: flash ? '#ffffff' : fill,
    hi: flash ? '#ececec' : lighten(fill, 0.2),
    lo: flash ? '#bdbdbd' : darken(fill, 0.34),
    outline: flash ? '#dddddd' : 'rgba(0,0,0,0.55)',
  }
  const aim = opts.aim ?? 0
  const t = opts.time ?? 0
  const flying = !!opts.flying
  let r = enemyVisualRadius(type, radius)
  const phase = opts.bossPhase ?? 0
  if (type === 'boss') r *= 1 + phase * 0.06
  const lift = flying ? r * 0.85 : 0

  ctx.save()
  ctx.translate(cx, cy)

  // Ground shadow uses the same top-left light as towers and terrain: cast down-right.
  ctx.fillStyle = flying ? 'rgba(2,5,10,0.16)' : 'rgba(2,5,10,0.2)'
  ctx.beginPath()
  ctx.ellipse(r * 0.42, flying ? r * 1.24 : r * 0.64, r * 1.12, r * 0.42, 0, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = flying ? 'rgba(2,5,10,0.26)' : 'rgba(2,5,10,0.36)'
  ctx.beginPath()
  if (flying) ctx.ellipse(r * 0.3, r * 1.18, r * 0.82, r * 0.3, 0, 0, Math.PI * 2)
  else ctx.ellipse(r * 0.28, r * 0.58, r * 0.94, r * 0.34, 0, 0, Math.PI * 2)
  ctx.fill()

  ctx.translate(0, -lift)
  ctx.save()
  ctx.rotate(aim)
  if (Math.cos(aim) < 0) ctx.scale(1, -1)
  ctx.lineWidth = 1.3
  ctx.lineJoin = 'round'

  switch (type) {
    case 'grunt':
      drawGruntBody(ctx, r, pal)
      break
    case 'fast':
      drawFastDart(ctx, r, pal, t)
      break
    case 'runner':
      drawRunnerRam(ctx, r, pal, t)
      break
    case 'tank':
      drawTankHull(ctx, r, pal)
      break
    case 'breacher':
      drawBreacherDozer(ctx, r, pal)
      break
    case 'swarm':
      drawSwarmMite(ctx, r, pal)
      break
    case 'boss':
      drawBossFortress(ctx, r, pal, phase, t)
      break
    case 'armored':
      drawArmoredKnight(ctx, r, pal, armor, maxArmor)
      break
    case 'flyer':
      drawFlyerBat(ctx, r, pal, t)
      break
    case 'healer':
      drawHealerOrb(ctx, r, pal, t)
      break
    case 'splitter':
      drawSplitterTwin(ctx, r, pal)
      break
    case 'regenerator':
      drawRegenStar(ctx, r, pal, t)
      break
    case 'wagon':
      drawWagonCart(ctx, r, pal)
      break
    case 'hauler':
      drawHaulerTruck(ctx, r, pal)
      break
    case 'drone':
      drawDroneQuad(ctx, r, pal, t)
      break
    case 'skimmer':
      drawSkimmerWing(ctx, r, pal, t)
      break
    default:
      ctx.fillStyle = pal.color
      ctx.beginPath()
      ctx.arc(0, 0, r, 0, Math.PI * 2)
      ctx.fill()
      ctx.stroke()
  }
  ctx.restore()

  if (opts.slowed) {
    ctx.strokeStyle = 'rgba(120, 190, 235, 0.9)'
    ctx.lineWidth = 2
    ctx.setLineDash([3, 3])
    ctx.beginPath()
    ctx.arc(0, 0, r + 4, 0, Math.PI * 2)
    ctx.stroke()
    ctx.setLineDash([])
  }
  if (opts.poisoned) {
    ctx.fillStyle = 'rgba(132, 196, 70, 0.34)'
    ctx.beginPath()
    ctx.arc(0, 0, r * 0.6, 0, Math.PI * 2)
    ctx.fill()
  }
  if (opts.burning) {
    ctx.fillStyle = 'rgba(231, 96, 60, 0.4)'
    ctx.beginPath()
    ctx.arc(0, -r * 0.15, r * 0.5, 0, Math.PI * 2)
    ctx.fill()
    ctx.strokeStyle = 'rgba(245, 200, 60, 0.75)'
    ctx.lineWidth = 1.5
    ctx.beginPath()
    ctx.moveTo(-r * 0.25, -r * 0.5)
    ctx.quadraticCurveTo(0, -r * 1.1, r * 0.25, -r * 0.5)
    ctx.stroke()
  }
  if (opts.pennant) {
    const px = -r * 0.1
    const py = -r * 0.85
    ctx.strokeStyle = '#d8dde6'
    ctx.lineWidth = 1.2
    ctx.beginPath()
    ctx.moveTo(px, py)
    ctx.lineTo(px, py - 9)
    ctx.stroke()
    ctx.fillStyle = opts.pennant
    ctx.strokeStyle = 'rgba(0,0,0,0.55)'
    ctx.lineWidth = 0.8
    ctx.beginPath()
    ctx.moveTo(px, py - 9)
    ctx.lineTo(px + 8, py - 6.5)
    ctx.lineTo(px, py - 4)
    ctx.closePath()
    ctx.fill()
    ctx.stroke()
  }

  ctx.restore()
}

function body(ctx: CanvasRenderingContext2D, pal: EnemyPal, fill: string): void {
  ctx.fillStyle = fill
  ctx.fill()
  ctx.strokeStyle = pal.outline
  ctx.stroke()
}

function drawGruntBody(ctx: CanvasRenderingContext2D, r: number, pal: EnemyPal): void {
  ctx.beginPath()
  ctx.ellipse(-r * 0.05, 0, r * 0.62, r * 0.88, 0, 0, Math.PI * 2)
  body(ctx, pal, pal.lo)
  ctx.beginPath()
  ctx.ellipse(-r * 0.02, -r * 0.02, r * 0.52, r * 0.76, 0, 0, Math.PI * 2)
  body(ctx, pal, pal.color)
  for (const sy of [-1, 1]) {
    ctx.beginPath()
    ctx.ellipse(r * 0.08, sy * r * 0.78, r * 0.3, r * 0.2, 0, 0, Math.PI * 2)
    body(ctx, pal, pal.hi)
  }
  ctx.beginPath()
  ctx.arc(r * 0.52, 0, r * 0.37, 0, Math.PI * 2)
  body(ctx, pal, pal.color)
  ctx.fillStyle = pal.hi
  ctx.beginPath()
  ctx.arc(r * 0.46, -r * 0.1, r * 0.17, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = 'rgba(0,0,0,0.55)'
  ctx.fillRect(r * 0.68, -r * 0.2, r * 0.07, r * 0.4)
}

function drawFastDart(ctx: CanvasRenderingContext2D, r: number, pal: EnemyPal, t: number): void {
  ctx.strokeStyle = 'rgba(255,255,255,0.28)'
  ctx.lineWidth = 1.2
  for (const [y, l] of [
    [-0.4, 0.9],
    [0, 1.3],
    [0.4, 0.9],
  ] as const) {
    ctx.beginPath()
    ctx.moveTo(-r * 0.7, r * y)
    ctx.lineTo(-r * (0.7 + l * (0.85 + 0.15 * Math.sin(t * 20))), r * y)
    ctx.stroke()
  }
  ctx.lineWidth = 1.3
  for (const sy of [-1, 1]) {
    ctx.beginPath()
    ctx.moveTo(r * 0.15, sy * r * 0.2)
    ctx.lineTo(-r * 0.85, sy * r * 0.95)
    ctx.lineTo(-r * 0.55, sy * r * 0.25)
    ctx.closePath()
    body(ctx, pal, pal.lo)
  }
  ctx.beginPath()
  ctx.moveTo(r * 1.3, 0)
  ctx.lineTo(-r * 0.2, r * 0.42)
  ctx.lineTo(-r * 0.8, r * 0.28)
  ctx.lineTo(-r * 0.65, 0)
  ctx.lineTo(-r * 0.8, -r * 0.28)
  ctx.lineTo(-r * 0.2, -r * 0.42)
  ctx.closePath()
  body(ctx, pal, pal.color)
  ctx.fillStyle = pal.hi
  ctx.fillRect(-r * 0.6, -r * 0.07, r * 1.5, r * 0.14)
  ctx.fillStyle = 'rgba(10,12,16,0.75)'
  ctx.beginPath()
  ctx.ellipse(r * 0.28, 0, r * 0.2, r * 0.13, 0, 0, Math.PI * 2)
  ctx.fill()
}

function drawRunnerRam(ctx: CanvasRenderingContext2D, r: number, pal: EnemyPal, t: number): void {
  for (const sy of [-1, 1]) {
    const flick = 0.7 + 0.3 * Math.sin(t * 28 + sy)
    ctx.fillStyle = 'rgba(255, 170, 60, 0.85)'
    ctx.beginPath()
    ctx.moveTo(-r * 0.85, sy * r * 0.38 - r * 0.1)
    ctx.lineTo(-r * (1.2 + 0.5 * flick), sy * r * 0.38)
    ctx.lineTo(-r * 0.85, sy * r * 0.38 + r * 0.1)
    ctx.closePath()
    ctx.fill()
    ctx.beginPath()
    ctx.rect(-r * 0.95, sy * r * 0.38 - r * 0.14, r * 0.3, r * 0.28)
    body(ctx, pal, '#2a2f38')
  }
  ctx.beginPath()
  ctx.moveTo(r * 1.1, 0)
  ctx.lineTo(r * 0.15, r * 0.8)
  ctx.lineTo(-r * 0.65, r * 0.62)
  ctx.lineTo(-r * 0.35, 0)
  ctx.lineTo(-r * 0.65, -r * 0.62)
  ctx.lineTo(r * 0.15, -r * 0.8)
  ctx.closePath()
  body(ctx, pal, pal.color)
  ctx.strokeStyle = pal.hi
  ctx.lineWidth = r * 0.14
  ctx.beginPath()
  ctx.moveTo(r * 0.55, r * 0.26)
  ctx.lineTo(r * 0.85, 0)
  ctx.lineTo(r * 0.55, -r * 0.26)
  ctx.moveTo(r * 0.05, r * 0.4)
  ctx.lineTo(r * 0.32, 0)
  ctx.lineTo(r * 0.05, -r * 0.4)
  ctx.stroke()
  ctx.fillStyle = '#20242c'
  ctx.beginPath()
  ctx.moveTo(r * 1.1, 0)
  ctx.lineTo(r * 1.4, 0)
  ctx.lineTo(r * 1.1, r * 0.14)
  ctx.closePath()
  ctx.fill()
}

function drawTankHull(ctx: CanvasRenderingContext2D, r: number, pal: EnemyPal): void {
  for (const sy of [-1, 1]) {
    ctx.beginPath()
    roundRectPath(ctx, -r * 1.15, sy > 0 ? r * 0.55 : -r * 0.93, r * 2.3, r * 0.38, r * 0.1)
    body(ctx, pal, '#1d2026')
    ctx.strokeStyle = 'rgba(255,255,255,0.14)'
    ctx.lineWidth = 1
    ctx.beginPath()
    for (let x = -r * 1.05; x < r * 1.1; x += r * 0.28) {
      ctx.moveTo(x, sy > 0 ? r * 0.58 : -r * 0.9)
      ctx.lineTo(x, sy > 0 ? r * 0.9 : -r * 0.58)
    }
    ctx.stroke()
  }
  ctx.lineWidth = 1.3
  ctx.beginPath()
  roundRectPath(ctx, -r * 1.0, -r * 0.65, r * 2.0, r * 1.3, r * 0.16)
  body(ctx, pal, pal.color)
  ctx.fillStyle = pal.hi
  ctx.fillRect(r * 0.5, -r * 0.55, r * 0.35, r * 1.1)
  ctx.fillStyle = 'rgba(0,0,0,0.22)'
  ctx.fillRect(-r * 0.95, -r * 0.5, r * 0.3, r)
  ctx.beginPath()
  ctx.rect(r * 0.3, -r * 0.11, r * 0.95, r * 0.22)
  body(ctx, pal, pal.lo)
  ctx.fillStyle = pal.hi
  ctx.fillRect(r * 1.15, -r * 0.15, r * 0.14, r * 0.3)
  ctx.beginPath()
  ctx.arc(-r * 0.08, 0, r * 0.5, 0, Math.PI * 2)
  body(ctx, pal, pal.hi)
  ctx.beginPath()
  ctx.arc(-r * 0.08, 0, r * 0.2, 0, Math.PI * 2)
  body(ctx, pal, pal.lo)
}

function drawBreacherDozer(ctx: CanvasRenderingContext2D, r: number, pal: EnemyPal): void {
  for (const sy of [-1, 1]) {
    ctx.beginPath()
    roundRectPath(ctx, -r * 1.1, sy > 0 ? r * 0.58 : -r * 0.94, r * 1.8, r * 0.36, r * 0.1)
    body(ctx, pal, '#1d2026')
  }
  ctx.beginPath()
  roundRectPath(ctx, -r * 1.1, -r * 0.7, r * 1.8, r * 1.4, r * 0.14)
  body(ctx, pal, pal.color)
  ctx.fillStyle = 'rgba(0,0,0,0.35)'
  for (let i = 0; i < 4; i++) ctx.fillRect(-r * 0.98, -r * 0.45 + i * r * 0.23, r * 0.34, r * 0.1)
  ctx.beginPath()
  ctx.rect(-r * 0.2, -r * 0.4, r * 0.7, r * 0.8)
  body(ctx, pal, pal.hi)
  ctx.beginPath()
  ctx.moveTo(r * 0.6, -r * 0.95)
  ctx.lineTo(r * 1.15, -r * 0.55)
  ctx.lineTo(r * 1.5, 0)
  ctx.lineTo(r * 1.15, r * 0.55)
  ctx.lineTo(r * 0.6, r * 0.95)
  ctx.closePath()
  body(ctx, pal, '#363b45')
  ctx.save()
  ctx.clip()
  ctx.fillStyle = '#e0a838'
  for (let k = -r; k < r * 2; k += r * 0.44) {
    ctx.beginPath()
    ctx.moveTo(r * 0.55 + k * 0.2, -r)
    ctx.lineTo(r * 0.55 + k * 0.2 + r * 0.2, -r)
    ctx.lineTo(r * 0.55 + k * 0.2 + r * 0.2 - r * 0.9, r)
    ctx.lineTo(r * 0.55 + k * 0.2 - r * 0.9, r)
    ctx.closePath()
    ctx.fill()
  }
  ctx.restore()
  ctx.strokeStyle = pal.outline
  ctx.lineWidth = 1.5
  ctx.beginPath()
  ctx.moveTo(r * 0.6, -r * 0.95)
  ctx.lineTo(r * 1.15, -r * 0.55)
  ctx.lineTo(r * 1.5, 0)
  ctx.lineTo(r * 1.15, r * 0.55)
  ctx.lineTo(r * 0.6, r * 0.95)
  ctx.closePath()
  ctx.stroke()
  ctx.fillStyle = '#e8e8ea'
  ctx.beginPath()
  ctx.moveTo(r * 1.5, 0)
  ctx.lineTo(r * 1.25, -r * 0.12)
  ctx.lineTo(r * 1.25, r * 0.12)
  ctx.closePath()
  ctx.fill()
}

function drawSwarmMite(ctx: CanvasRenderingContext2D, r: number, pal: EnemyPal): void {
  ctx.strokeStyle = pal.lo
  ctx.lineWidth = 1.3
  for (const sy of [-1, 1]) {
    for (const x of [-0.25, 0.1, 0.4]) {
      ctx.beginPath()
      ctx.moveTo(r * x, sy * r * 0.35)
      ctx.lineTo(r * (x - 0.2), sy * r * 0.75)
      ctx.lineTo(r * (x - 0.45), sy * r * 0.85)
      ctx.stroke()
    }
  }
  ctx.beginPath()
  ctx.ellipse(-r * 0.1, 0, r * 0.7, r * 0.52, 0, 0, Math.PI * 2)
  body(ctx, pal, pal.color)
  ctx.beginPath()
  ctx.arc(r * 0.55, 0, r * 0.3, 0, Math.PI * 2)
  body(ctx, pal, pal.lo)
  ctx.fillStyle = pal.hi
  ctx.beginPath()
  ctx.arc(-r * 0.25, -r * 0.15, r * 0.18, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = '#fff'
  for (const sy of [-1, 1]) ctx.fillRect(r * 0.66, sy * r * 0.14 - r * 0.04, r * 0.1, r * 0.08)
}

function drawBossFortress(
  ctx: CanvasRenderingContext2D,
  r: number,
  pal: EnemyPal,
  phase: 0 | 1 | 2,
  t: number,
): void {
  const spikes = 10
  const tall = phase >= 2 ? 1.38 : phase === 1 ? 1.28 : 1.2
  ctx.beginPath()
  for (let i = 0; i < spikes * 2; i++) {
    const a = (Math.PI * i) / spikes
    const rr = i % 2 === 0 ? r * tall : r * 0.82
    const px = Math.cos(a) * rr
    const py = Math.sin(a) * rr
    if (i === 0) ctx.moveTo(px, py)
    else ctx.lineTo(px, py)
  }
  ctx.closePath()
  body(ctx, pal, pal.lo)

  ctx.beginPath()
  for (let i = 0; i < 8; i++) {
    const a = (Math.PI * i) / 4 + Math.PI / 8
    const px = Math.cos(a) * r * 0.9
    const py = Math.sin(a) * r * 0.9
    if (i === 0) ctx.moveTo(px, py)
    else ctx.lineTo(px, py)
  }
  ctx.closePath()
  ctx.lineWidth = 2.2
  body(ctx, pal, pal.color)
  ctx.lineWidth = 1.3

  if (phase >= 1) {
    ctx.fillStyle = pal.hi
    for (let i = 0; i < 4; i++) {
      const a = (Math.PI / 2) * i + Math.PI / 4
      ctx.save()
      ctx.rotate(a)
      ctx.beginPath()
      roundRectPath(ctx, r * 0.5, -r * 0.2, r * 0.4, r * 0.4, r * 0.05)
      body(ctx, pal, pal.hi)
      ctx.restore()
    }
  }
  ctx.beginPath()
  ctx.rect(r * 0.4, -r * 0.13, r * 0.95, r * 0.26)
  body(ctx, pal, pal.lo)
  if (phase >= 2) {
    ctx.strokeStyle = 'rgba(255, 110, 60, 0.85)'
    ctx.lineWidth = 1.4
    ctx.beginPath()
    ctx.moveTo(-r * 0.7, -r * 0.2)
    ctx.lineTo(-r * 0.35, -r * 0.45)
    ctx.lineTo(-r * 0.2, -r * 0.7)
    ctx.moveTo(-r * 0.6, r * 0.3)
    ctx.lineTo(-r * 0.3, r * 0.55)
    ctx.stroke()
  }
  const pulse = 0.85 + 0.15 * Math.sin(t * (phase >= 2 ? 9 : 4))
  const core = phase >= 2 ? '#ff5a36' : phase === 1 ? '#f7791f' : '#f39c12'
  glowCore(ctx, 0, 0, r * 0.42 * pulse, core)
  ctx.fillStyle = pal.hi
  ctx.fillRect(-r * 0.08, -r * 0.62, r * 0.16, r * 0.3)
}

function glowCore(ctx: CanvasRenderingContext2D, x: number, y: number, rad: number, color: string): void {
  const g = ctx.createRadialGradient(x, y, 0, x, y, rad * 1.6)
  g.addColorStop(0, '#fff3c4')
  g.addColorStop(0.4, color)
  g.addColorStop(1, 'rgba(0,0,0,0)')
  ctx.fillStyle = g
  ctx.beginPath()
  ctx.arc(x, y, rad * 1.6, 0, Math.PI * 2)
  ctx.fill()
}

function drawArmoredKnight(
  ctx: CanvasRenderingContext2D,
  r: number,
  pal: EnemyPal,
  armor: number,
  maxArmor: number,
): void {
  ctx.beginPath()
  ctx.arc(0, 0, r * 0.95, 0, Math.PI * 2)
  body(ctx, pal, pal.lo)
  ctx.beginPath()
  ctx.arc(-r * 0.05, 0, r * 0.78, 0, Math.PI * 2)
  body(ctx, pal, pal.color)
  for (const sy of [-1, 1]) {
    ctx.beginPath()
    ctx.ellipse(r * 0.05, sy * r * 0.72, r * 0.34, r * 0.22, 0, 0, Math.PI * 2)
    body(ctx, pal, pal.hi)
  }
  ctx.beginPath()
  ctx.arc(r * 0.4, 0, r * 0.36, 0, Math.PI * 2)
  body(ctx, pal, pal.hi)
  ctx.strokeStyle = '#e8d9a0'
  ctx.lineWidth = r * 0.16
  ctx.beginPath()
  ctx.moveTo(r * 0.1, 0)
  ctx.lineTo(r * 0.72, 0)
  ctx.stroke()
  ctx.fillStyle = 'rgba(0,0,0,0.6)'
  ctx.fillRect(r * 0.55, -r * 0.2, r * 0.1, r * 0.4)
  if (maxArmor > 0 && armor > 0) {
    ctx.strokeStyle = '#8cc4e8'
    ctx.lineWidth = 3
    ctx.beginPath()
    ctx.arc(0, 0, r + 3.5, -Math.PI * 0.42, Math.PI * 0.42)
    ctx.stroke()
  }
}

function drawFlyerBat(ctx: CanvasRenderingContext2D, r: number, pal: EnemyPal, t: number): void {
  const span = r * (0.95 + 0.28 * Math.sin(t * 14))
  for (const sy of [-1, 1]) {
    ctx.beginPath()
    ctx.moveTo(r * 0.3, sy * r * 0.1)
    ctx.lineTo(r * 0.05, sy * span * 1.15)
    ctx.lineTo(-r * 0.35, sy * span * 0.8)
    ctx.lineTo(-r * 0.5, sy * span * 1.0)
    ctx.lineTo(-r * 0.7, sy * span * 0.45)
    ctx.lineTo(-r * 0.35, sy * r * 0.12)
    ctx.closePath()
    body(ctx, pal, pal.lo)
    ctx.strokeStyle = pal.hi
    ctx.lineWidth = 1
    ctx.beginPath()
    ctx.moveTo(r * 0.1, sy * r * 0.12)
    ctx.lineTo(r * 0.02, sy * span * 1.05)
    ctx.moveTo(-r * 0.1, sy * r * 0.12)
    ctx.lineTo(-r * 0.45, sy * span * 0.9)
    ctx.stroke()
  }
  ctx.lineWidth = 1.3
  ctx.beginPath()
  ctx.ellipse(-r * 0.05, 0, r * 0.6, r * 0.24, 0, 0, Math.PI * 2)
  body(ctx, pal, pal.color)
  ctx.beginPath()
  ctx.arc(r * 0.5, 0, r * 0.22, 0, Math.PI * 2)
  body(ctx, pal, pal.hi)
  ctx.fillStyle = '#ffe9a6'
  for (const sy of [-1, 1]) ctx.fillRect(r * 0.58, sy * r * 0.09 - r * 0.03, r * 0.08, r * 0.06)
}

function drawHealerOrb(ctx: CanvasRenderingContext2D, r: number, pal: EnemyPal, t: number): void {
  ctx.strokeStyle = 'rgba(120, 220, 140, 0.6)'
  ctx.lineWidth = 1.4
  ctx.setLineDash([4, 4])
  ctx.lineDashOffset = -t * 10
  ctx.beginPath()
  ctx.arc(0, 0, r * (1.0 + 0.04 * Math.sin(t * 3)), 0, Math.PI * 2)
  ctx.stroke()
  ctx.setLineDash([])
  ctx.lineWidth = 1.3
  ctx.beginPath()
  ctx.arc(0, 0, r * 0.76, 0, Math.PI * 2)
  body(ctx, pal, pal.lo)
  ctx.beginPath()
  ctx.arc(0, 0, r * 0.64, 0, Math.PI * 2)
  body(ctx, pal, pal.color)
  const w = r * 0.28
  ctx.fillStyle = '#f2fff4'
  ctx.fillRect(-w / 2, -r * 0.45, w, r * 0.9)
  ctx.fillRect(-r * 0.45, -w / 2, r * 0.9, w)
  ctx.fillStyle = '#2ecc71'
  ctx.fillRect(-w / 2 + 1, -r * 0.4, w - 2, r * 0.8)
  ctx.fillRect(-r * 0.4, -w / 2 + 1, r * 0.8, w - 2)
}

function drawSplitterTwin(ctx: CanvasRenderingContext2D, r: number, pal: EnemyPal): void {
  const blob = (ox: number, scale: number) => {
    ctx.beginPath()
    ctx.arc(ox, 0, r * 0.56 * scale, 0, Math.PI * 2)
    body(ctx, pal, pal.lo)
    ctx.beginPath()
    ctx.arc(ox + r * 0.03, 0, r * 0.47 * scale, 0, Math.PI * 2)
    body(ctx, pal, pal.color)
    ctx.fillStyle = pal.hi
    ctx.beginPath()
    ctx.arc(ox + r * 0.1, -r * 0.14, r * 0.14 * scale, 0, Math.PI * 2)
    ctx.fill()
  }
  blob(-r * 0.32, 0.92)
  blob(r * 0.34, 1)
  ctx.strokeStyle = 'rgba(0,0,0,0.5)'
  ctx.lineWidth = 2
  ctx.beginPath()
  ctx.moveTo(0, -r * 0.5)
  ctx.lineTo(r * 0.04, -r * 0.1)
  ctx.lineTo(-r * 0.04, r * 0.15)
  ctx.lineTo(0, r * 0.5)
  ctx.stroke()
}

function drawRegenStar(ctx: CanvasRenderingContext2D, r: number, pal: EnemyPal, t: number): void {
  ctx.strokeStyle = 'rgba(26, 188, 156, 0.55)'
  ctx.lineWidth = 1.4
  ctx.beginPath()
  ctx.arc(0, 0, r * (1.12 + 0.05 * Math.sin(t * 3)), 0, Math.PI * 2)
  ctx.stroke()
  ctx.lineWidth = 1.3
  ctx.save()
  ctx.rotate(t * 0.6)
  starPath(ctx, r * 1.05)
  body(ctx, pal, pal.lo)
  starPath(ctx, r * 0.86)
  body(ctx, pal, pal.color)
  ctx.restore()
  ctx.fillStyle = pal.hi
  ctx.beginPath()
  ctx.arc(0, 0, r * 0.25, 0, Math.PI * 2)
  ctx.fill()
}

function drawWagonCart(ctx: CanvasRenderingContext2D, r: number, pal: EnemyPal): void {
  ctx.strokeStyle = '#6b5a3c'
  ctx.lineWidth = 2
  ctx.beginPath()
  ctx.moveTo(r * 0.8, 0)
  ctx.lineTo(r * 1.4, 0)
  ctx.stroke()
  ctx.beginPath()
  ctx.rect(r * 1.3, -r * 0.3, r * 0.1, r * 0.6)
  body(ctx, pal, '#6b5a3c')
  ctx.lineWidth = 1.3
  for (const sy of [-1, 1]) {
    for (const x of [-0.6, 0.45]) {
      ctx.beginPath()
      roundRectPath(ctx, r * x - r * 0.28, sy * r * 0.9 - r * 0.12, r * 0.56, r * 0.24, r * 0.06)
      body(ctx, pal, '#201c16')
    }
  }
  ctx.beginPath()
  roundRectPath(ctx, -r * 1.0, -r * 0.8, r * 1.8, r * 1.6, r * 0.14)
  body(ctx, pal, pal.lo)
  ctx.beginPath()
  roundRectPath(ctx, -r * 0.92, -r * 0.7, r * 1.55, r * 1.4, r * 0.18)
  body(ctx, pal, pal.color)
  ctx.strokeStyle = 'rgba(0,0,0,0.3)'
  ctx.lineWidth = 1
  ctx.beginPath()
  for (let x = -r * 0.65; x < r * 0.6; x += r * 0.36) {
    ctx.moveTo(x, -r * 0.68)
    ctx.lineTo(x, r * 0.68)
  }
  ctx.stroke()
  ctx.save()
  ctx.globalAlpha *= 0.55
  ctx.fillStyle = pal.hi
  ctx.fillRect(-r * 0.9, -r * 0.7, r * 1.5, r * 0.18)
  ctx.restore()
  glowCore(ctx, r * 1.38, 0, r * 0.1, '#ffd36b')
}

function drawHaulerTruck(ctx: CanvasRenderingContext2D, r: number, pal: EnemyPal): void {
  for (const sy of [-1, 1]) {
    for (const x of [-0.8, -0.2, 0.7]) {
      ctx.beginPath()
      roundRectPath(ctx, r * x - r * 0.24, sy * r * 0.88 - r * 0.12, r * 0.48, r * 0.24, r * 0.05)
      body(ctx, pal, '#1d2026')
    }
  }
  ctx.beginPath()
  roundRectPath(ctx, -r * 1.15, -r * 0.78, r * 1.5, r * 1.56, r * 0.08)
  body(ctx, pal, pal.lo)
  const crates: [number, number][] = [
    [-1.05, -0.68],
    [-1.05, 0.0],
    [-0.45, -0.68],
    [-0.45, 0.0],
  ]
  crates.forEach(([x, y], i) => {
    ctx.beginPath()
    ctx.rect(r * x, r * y, r * 0.55, r * 0.66)
    body(ctx, pal, i % 3 === 0 ? '#c8a35a' : '#b08a44')
    ctx.strokeStyle = 'rgba(0,0,0,0.35)'
    ctx.lineWidth = 0.9
    ctx.beginPath()
    ctx.moveTo(r * x, r * y)
    ctx.lineTo(r * (x + 0.55), r * (y + 0.66))
    ctx.moveTo(r * (x + 0.55), r * y)
    ctx.lineTo(r * x, r * (y + 0.66))
    ctx.stroke()
  })
  ctx.lineWidth = 1.3
  ctx.beginPath()
  roundRectPath(ctx, r * 0.4, -r * 0.7, r * 0.75, r * 1.4, r * 0.18)
  body(ctx, pal, pal.color)
  ctx.beginPath()
  ctx.rect(r * 0.85, -r * 0.55, r * 0.2, r * 1.1)
  body(ctx, pal, '#243847')
  ctx.fillStyle = 'rgba(180, 220, 255, 0.35)'
  ctx.fillRect(r * 0.87, -r * 0.5, r * 0.06, r * 0.5)
  ctx.fillStyle = pal.hi
  ctx.fillRect(r * 0.45, -r * 0.62, r * 0.3, r * 0.2)
  glowCore(ctx, r * 1.15, -r * 0.45, r * 0.09, '#fff2b0')
  glowCore(ctx, r * 1.15, r * 0.45, r * 0.09, '#fff2b0')
}

function drawDroneQuad(ctx: CanvasRenderingContext2D, r: number, pal: EnemyPal, t: number): void {
  ctx.strokeStyle = pal.lo
  ctx.lineWidth = r * 0.14
  ctx.beginPath()
  ctx.moveTo(-r * 0.7, -r * 0.7)
  ctx.lineTo(r * 0.7, r * 0.7)
  ctx.moveTo(r * 0.7, -r * 0.7)
  ctx.lineTo(-r * 0.7, r * 0.7)
  ctx.stroke()
  for (const [x, y, k] of [
    [-0.75, -0.75, 1],
    [0.75, -0.75, -1],
    [-0.75, 0.75, -1],
    [0.75, 0.75, 1],
  ] as const) {
    ctx.fillStyle = 'rgba(210, 225, 240, 0.2)'
    ctx.beginPath()
    ctx.arc(r * x, r * y, r * 0.44, 0, Math.PI * 2)
    ctx.fill()
    ctx.strokeStyle = 'rgba(235, 245, 255, 0.75)'
    ctx.lineWidth = 1.3
    const a = t * 30 * k
    ctx.beginPath()
    ctx.moveTo(r * x + Math.cos(a) * r * 0.44, r * y + Math.sin(a) * r * 0.44)
    ctx.lineTo(r * x - Math.cos(a) * r * 0.44, r * y - Math.sin(a) * r * 0.44)
    ctx.stroke()
    ctx.strokeStyle = pal.outline
    ctx.lineWidth = 1
    ctx.beginPath()
    ctx.arc(r * x, r * y, r * 0.44, 0, Math.PI * 2)
    ctx.stroke()
  }
  ctx.lineWidth = 1.3
  ctx.beginPath()
  ctx.ellipse(0, 0, r * 0.6, r * 0.45, 0, 0, Math.PI * 2)
  body(ctx, pal, pal.color)
  glowCore(ctx, r * 0.25, 0, r * 0.15, '#9ee7ff')
}

function drawSkimmerWing(ctx: CanvasRenderingContext2D, r: number, pal: EnemyPal, t: number): void {
  ctx.beginPath()
  ctx.moveTo(r * 1.15, 0)
  ctx.lineTo(r * 0.1, r * 1.1)
  ctx.lineTo(-r * 0.85, r * 0.75)
  ctx.lineTo(-r * 0.5, 0)
  ctx.lineTo(-r * 0.85, -r * 0.75)
  ctx.lineTo(r * 0.1, -r * 1.1)
  ctx.closePath()
  body(ctx, pal, pal.lo)
  ctx.beginPath()
  ctx.moveTo(r * 1.0, 0)
  ctx.lineTo(r * 0.05, r * 0.75)
  ctx.lineTo(-r * 0.55, r * 0.45)
  ctx.lineTo(-r * 0.3, 0)
  ctx.lineTo(-r * 0.55, -r * 0.45)
  ctx.lineTo(r * 0.05, -r * 0.75)
  ctx.closePath()
  body(ctx, pal, pal.color)
  ctx.strokeStyle = pal.hi
  ctx.lineWidth = 1
  ctx.beginPath()
  ctx.moveTo(r * 0.7, 0)
  ctx.lineTo(-r * 0.2, 0)
  ctx.stroke()
  ctx.fillStyle = pal.hi
  ctx.beginPath()
  ctx.ellipse(r * 0.35, 0, r * 0.28, r * 0.15, 0, 0, Math.PI * 2)
  ctx.fill()
  const flick = 0.7 + 0.3 * Math.sin(t * 25)
  for (const sy of [-1, 1]) glowCore(ctx, -r * 0.62, sy * r * 0.32, r * 0.12 * flick, '#ffb46a')
}


function starPath(ctx: CanvasRenderingContext2D, rad: number): void {
  ctx.beginPath()
  for (let i = 0; i < 5; i++) {
    const a = (Math.PI * 2 * i) / 5 - Math.PI / 2
    const px = Math.cos(a) * rad
    const py = Math.sin(a) * rad
    if (i === 0) ctx.moveTo(px, py)
    else ctx.lineTo(px, py)
  }
  ctx.closePath()
}

function hexAlpha(hex: string, alpha: number): string {
  const { r, g, b } = parseHex(hex)
  return `rgba(${r}, ${g}, ${b}, ${alpha})`
}

function roundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  rad: number,
): void {
  if (ctx.roundRect) {
    ctx.roundRect(x, y, w, h, rad)
    return
  }
  ctx.rect(x, y, w, h)
}

function lighten(hex: string, amt: number): string {
  const { r, g, b } = parseHex(hex)
  return rgb(
    Math.min(255, r + 255 * amt),
    Math.min(255, g + 255 * amt),
    Math.min(255, b + 255 * amt),
  )
}

function darken(hex: string, amt: number): string {
  const { r, g, b } = parseHex(hex)
  return rgb(
    Math.max(0, r * (1 - amt)),
    Math.max(0, g * (1 - amt)),
    Math.max(0, b * (1 - amt)),
  )
}

function parseHex(hex: string): { r: number; g: number; b: number } {
  const h = hex.replace('#', '')
  if (h.length === 3) {
    return {
      r: parseInt(h[0] + h[0], 16),
      g: parseInt(h[1] + h[1], 16),
      b: parseInt(h[2] + h[2], 16),
    }
  }
  return {
    r: parseInt(h.slice(0, 2), 16),
    g: parseInt(h.slice(2, 4), 16),
    b: parseInt(h.slice(4, 6), 16),
  }
}

function rgb(r: number, g: number, b: number): string {
  return `rgb(${Math.round(r)},${Math.round(g)},${Math.round(b)})`
}