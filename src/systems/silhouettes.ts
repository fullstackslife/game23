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
  const hi = lighten(fill, 0.22)
  const lo = darken(fill, 0.28)
  const pathTint = path === 'a' ? '#f1c40f' : path === 'b' ? '#5dade2' : null

  ctx.save()
  ctx.globalAlpha = alpha
  ctx.translate(cx, cy + bob)

  const s = size
  drawPedestal(ctx, s, lo, pathTint, level)

  if (type === 'support') {
    drawSupportBeacon(ctx, s, fill, accent, hi, lo)
  } else {
    ctx.save()
    ctx.rotate(aim)
    switch (type) {
      case 'basic':
        drawBasicTurret(ctx, s, fill, accent, hi, lo)
        break
      case 'sniper':
        drawSniperTurret(ctx, s, fill, accent, hi, lo)
        break
      case 'splash':
        drawSplashMortar(ctx, s, fill, accent, hi, lo)
        break
      case 'slow':
        drawSlowCryo(ctx, s, fill, accent, hi, lo)
        break
      case 'laser':
        drawLaserEmitter(ctx, s, fill, accent, hi, lo)
        break
      case 'poison':
        drawPoisonBrewer(ctx, s, fill, accent, hi, lo)
        break
      case 'multishot':
        drawVolleyRack(ctx, s, fill, accent, hi, lo)
        break
      case 'flame':
        drawFlameThrower(ctx, s, fill, accent, hi, lo)
        break
      case 'bomb':
        drawBombLauncher(ctx, s, fill, accent, hi, lo)
        break
      case 'flak':
        drawFlakCannon(ctx, s, fill, accent, hi, lo)
        break
      default:
        drawBasicTurret(ctx, s, fill, accent, hi, lo)
    }
    if (muzzle > 0) {
      const tipX = s * 0.42
      ctx.globalAlpha = alpha * muzzle
      ctx.fillStyle = '#fff8e7'
      ctx.beginPath()
      ctx.arc(tipX, 0, s * 0.1 + muzzle * s * 0.06, 0, Math.PI * 2)
      ctx.fill()
      ctx.globalAlpha = alpha * muzzle * 0.5
      ctx.fillStyle = accent
      ctx.beginPath()
      ctx.arc(tipX + s * 0.04, 0, s * 0.14, 0, Math.PI * 2)
      ctx.fill()
    }
    ctx.restore()
  }

  drawLevelBadge(ctx, s, level, path, pathTint ?? accent)
  ctx.restore()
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
  const color = flash ? '#ffffff' : fill
  const hi = flash ? '#e8e8e8' : lighten(fill, 0.18)
  const lo = flash ? '#bbb' : darken(fill, 0.32)
  const outline = flash ? '#ddd' : 'rgba(255,255,255,0.42)'

  ctx.save()
  ctx.translate(cx, cy)
  const r = radius

  if (opts.flying) {
    ctx.globalAlpha = 0.55
    ctx.strokeStyle = 'rgba(200,180,255,0.35)'
    ctx.lineWidth = 1
    ctx.beginPath()
    ctx.ellipse(0, r * 0.35, r * 1.1, r * 0.35, 0, 0, Math.PI * 2)
    ctx.stroke()
    ctx.globalAlpha = 1
  }

  ctx.fillStyle = lo
  ctx.strokeStyle = outline
  ctx.lineWidth = 1.5

  switch (type) {
    case 'grunt':
      drawGruntBody(ctx, r, color, hi, lo, outline)
      break
    case 'fast':
      drawFastStreak(ctx, r, color, hi, lo, outline)
      break
    case 'tank':
      drawTankTread(ctx, r, color, hi, lo, outline)
      break
    case 'swarm':
      drawSwarmMite(ctx, r, color, hi, outline)
      break
    case 'boss':
      drawBossFortress(ctx, r, color, hi, lo, outline)
      break
    case 'armored':
      drawArmoredKnight(ctx, r, color, hi, lo, outline, armor, maxArmor)
      break
    case 'flyer':
      drawFlyerBat(ctx, r, color, hi, lo, outline)
      break
    case 'healer':
      drawHealerOrb(ctx, r, color, hi, lo, outline)
      break
    case 'splitter':
      drawSplitterTwin(ctx, r, color, hi, lo, outline)
      break
    case 'regenerator':
      drawRegenStar(ctx, r, color, hi, lo, outline)
      break
    case 'runner':
      drawFastStreak(ctx, r, color, hi, lo, outline)
      break
    case 'breacher':
      drawTankTread(ctx, r * 1.05, color, hi, lo, outline)
      break
    case 'wagon':
      drawWagonCart(ctx, r, color, hi, lo, outline)
      break
    case 'hauler':
      drawHaulerCart(ctx, r, color, hi, lo, outline)
      break
    case 'drone':
      drawDroneDisc(ctx, r, color, hi, lo, outline)
      break
    case 'skimmer':
      drawSkimmerWing(ctx, r, color, hi, lo, outline)
      break
    default:
      ctx.fillStyle = color
      ctx.beginPath()
      ctx.arc(0, 0, r, 0, Math.PI * 2)
      ctx.fill()
      ctx.stroke()
  }

  if (opts.slowed) {
    ctx.strokeStyle = 'rgba(93, 173, 226, 0.85)'
    ctx.lineWidth = 2
    ctx.setLineDash([3, 3])
    ctx.beginPath()
    ctx.arc(0, 0, r + 4, 0, Math.PI * 2)
    ctx.stroke()
    ctx.setLineDash([])
  }
  if (opts.poisoned) {
    ctx.fillStyle = 'rgba(142, 68, 173, 0.35)'
    ctx.beginPath()
    ctx.arc(0, 0, r * 0.55, 0, Math.PI * 2)
    ctx.fill()
  }
  if (opts.burning) {
    ctx.fillStyle = 'rgba(231, 76, 60, 0.4)'
    ctx.beginPath()
    ctx.arc(0, -r * 0.15, r * 0.5, 0, Math.PI * 2)
    ctx.fill()
    ctx.strokeStyle = 'rgba(241, 196, 15, 0.7)'
    ctx.lineWidth = 1.5
    ctx.beginPath()
    ctx.moveTo(-r * 0.25, -r * 0.5)
    ctx.quadraticCurveTo(0, -r * 1.1, r * 0.25, -r * 0.5)
    ctx.stroke()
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

// ——— Tower parts ———

function drawPedestal(
  ctx: CanvasRenderingContext2D,
  s: number,
  lo: string,
  pathTint: string | null,
  level: number,
): void {
  const r = s * 0.52
  ctx.fillStyle = '#0a0c12'
  ctx.strokeStyle = 'rgba(255,255,255,0.18)'
  ctx.lineWidth = Math.max(1, s * 0.05)
  ctx.beginPath()
  ctx.ellipse(0, s * 0.22, r * 1.05, s * 0.2, 0, 0, Math.PI * 2)
  ctx.fill()
  ctx.stroke()

  ctx.fillStyle = lo
  ctx.beginPath()
  ctx.moveTo(-r * 0.92, s * 0.08)
  ctx.lineTo(r * 0.92, s * 0.08)
  ctx.lineTo(r * 0.78, -s * 0.28)
  ctx.lineTo(0, -s * 0.42)
  ctx.lineTo(-r * 0.78, -s * 0.28)
  ctx.closePath()
  ctx.fill()
  ctx.stroke()

  if (level >= 2) {
    ctx.strokeStyle = pathTint ?? 'rgba(255,255,255,0.35)'
    ctx.lineWidth = Math.max(1.2, s * 0.06)
    ctx.beginPath()
    ctx.arc(0, -s * 0.02, r * 0.72, 0, Math.PI * 2)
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
  const bx = s * 0.38
  const by = -s * 0.38
  ctx.fillStyle = '#0d0f14'
  ctx.strokeStyle = accent
  ctx.lineWidth = 1.2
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
}

function drawBasicTurret(
  ctx: CanvasRenderingContext2D,
  s: number,
  fill: string,
  accent: string,
  hi: string,
  lo: string,
): void {
  ctx.fillStyle = lo
  ctx.strokeStyle = accent
  ctx.lineWidth = Math.max(1, s * 0.07)
  ctx.beginPath()
  ctx.arc(-s * 0.08, 0, s * 0.26, 0, Math.PI * 2)
  ctx.fill()
  ctx.stroke()

  ctx.fillStyle = fill
  ctx.beginPath()
  ctx.roundRect(-s * 0.05, -s * 0.14, s * 0.22, s * 0.28, s * 0.06)
  if (!ctx.roundRect) ctx.rect(-s * 0.05, -s * 0.14, s * 0.22, s * 0.28)
  ctx.fill()
  ctx.stroke()

  ctx.fillStyle = hi
  ctx.fillRect(s * 0.12, -s * 0.06, s * 0.38, s * 0.12)
  ctx.fillStyle = fill
  ctx.fillRect(s * 0.45, -s * 0.085, s * 0.12, s * 0.17)
  ctx.strokeStyle = accent
  ctx.strokeRect(s * 0.12, -s * 0.06, s * 0.38, s * 0.12)
}

function drawSniperTurret(
  ctx: CanvasRenderingContext2D,
  s: number,
  fill: string,
  accent: string,
  hi: string,
  lo: string,
): void {
  ctx.fillStyle = lo
  ctx.strokeStyle = accent
  ctx.lineWidth = Math.max(1, s * 0.06)
  ctx.beginPath()
  ctx.moveTo(-s * 0.22, s * 0.12)
  ctx.lineTo(-s * 0.22, -s * 0.12)
  ctx.lineTo(-s * 0.05, -s * 0.18)
  ctx.lineTo(s * 0.05, -s * 0.18)
  ctx.lineTo(s * 0.05, s * 0.12)
  ctx.closePath()
  ctx.fill()
  ctx.stroke()

  ctx.fillStyle = fill
  ctx.fillRect(s * 0.02, -s * 0.045, s * 0.52, s * 0.09)
  ctx.fillStyle = hi
  ctx.fillRect(s * 0.02, -s * 0.045, s * 0.52, s * 0.03)
  ctx.fillStyle = accent
  ctx.beginPath()
  ctx.arc(s * 0.54, 0, s * 0.06, 0, Math.PI * 2)
  ctx.fill()

  ctx.fillStyle = darken(fill, 0.1)
  ctx.beginPath()
  ctx.arc(-s * 0.02, -s * 0.28, s * 0.1, 0, Math.PI * 2)
  ctx.fill()
  ctx.strokeStyle = accent
  ctx.stroke()
}

function drawSplashMortar(
  ctx: CanvasRenderingContext2D,
  s: number,
  fill: string,
  accent: string,
  hi: string,
  lo: string,
): void {
  ctx.fillStyle = lo
  ctx.strokeStyle = accent
  ctx.lineWidth = Math.max(1, s * 0.07)
  ctx.beginPath()
  ctx.arc(-s * 0.05, s * 0.05, s * 0.28, Math.PI * 0.15, Math.PI * 1.85)
  ctx.lineTo(-s * 0.28, s * 0.05)
  ctx.closePath()
  ctx.fill()
  ctx.stroke()

  ctx.fillStyle = hi
  ctx.beginPath()
  ctx.arc(-s * 0.05, s * 0.02, s * 0.18, 0, Math.PI * 2)
  ctx.fill()

  ctx.fillStyle = fill
  ctx.beginPath()
  ctx.moveTo(s * 0.05, -s * 0.12)
  ctx.lineTo(s * 0.42, -s * 0.06)
  ctx.lineTo(s * 0.42, s * 0.06)
  ctx.lineTo(s * 0.05, s * 0.12)
  ctx.closePath()
  ctx.fill()
  ctx.stroke()

  for (let i = 0; i < 3; i++) {
    const a = ((i - 1) * Math.PI) / 10
    ctx.strokeStyle = accent
    ctx.beginPath()
    ctx.moveTo(-s * 0.3, s * 0.05)
    ctx.lineTo(-s * 0.3 + Math.cos(a) * s * 0.15, s * 0.05 + Math.sin(a) * s * 0.15)
    ctx.stroke()
  }
}

function drawSlowCryo(
  ctx: CanvasRenderingContext2D,
  s: number,
  fill: string,
  accent: string,
  hi: string,
  lo: string,
): void {
  const drawFin = (angle: number) => {
    ctx.save()
    ctx.rotate(angle)
    ctx.fillStyle = lo
    ctx.beginPath()
    ctx.moveTo(-s * 0.1, -s * 0.05)
    ctx.lineTo(-s * 0.22, 0)
    ctx.lineTo(-s * 0.1, s * 0.05)
    ctx.closePath()
    ctx.fill()
    ctx.restore()
  }
  drawFin(Math.PI * 0.5)
  drawFin(-Math.PI * 0.5)

  ctx.fillStyle = fill
  ctx.strokeStyle = accent
  ctx.lineWidth = Math.max(1, s * 0.07)
  ctx.beginPath()
  ctx.moveTo(-s * 0.08, 0)
  ctx.lineTo(s * 0.35, -s * 0.2)
  ctx.lineTo(s * 0.38, 0)
  ctx.lineTo(s * 0.35, s * 0.2)
  ctx.closePath()
  ctx.fill()
  ctx.stroke()

  ctx.fillStyle = hi
  ctx.beginPath()
  ctx.moveTo(s * 0.08, 0)
  ctx.lineTo(s * 0.32, -s * 0.12)
  ctx.lineTo(s * 0.32, s * 0.12)
  ctx.closePath()
  ctx.fill()

  ctx.strokeStyle = 'rgba(255,255,255,0.5)'
  ctx.beginPath()
  ctx.moveTo(s * 0.36, -s * 0.08)
  ctx.lineTo(s * 0.36, s * 0.08)
  ctx.stroke()
}

function drawLaserEmitter(
  ctx: CanvasRenderingContext2D,
  s: number,
  fill: string,
  accent: string,
  hi: string,
  lo: string,
): void {
  ctx.fillStyle = lo
  ctx.strokeStyle = accent
  ctx.lineWidth = Math.max(1, s * 0.06)
  ctx.beginPath()
  ctx.moveTo(-s * 0.2, -s * 0.22)
  ctx.lineTo(s * 0.08, -s * 0.22)
  ctx.lineTo(s * 0.12, s * 0.22)
  ctx.lineTo(-s * 0.2, s * 0.22)
  ctx.closePath()
  ctx.fill()
  ctx.stroke()

  ctx.fillStyle = fill
  ctx.fillRect(s * 0.1, -s * 0.1, s * 0.18, s * 0.2)

  ctx.fillStyle = hi
  ctx.fillRect(s * 0.26, -s * 0.035, s * 0.22, s * 0.07)
  ctx.fillStyle = lighten(accent, 0.25)
  ctx.shadowColor = accent
  ctx.shadowBlur = s * 0.15
  ctx.fillRect(s * 0.46, -s * 0.025, s * 0.04, s * 0.05)
  ctx.shadowBlur = 0
}

function drawPoisonBrewer(
  ctx: CanvasRenderingContext2D,
  s: number,
  fill: string,
  accent: string,
  hi: string,
  lo: string,
): void {
  ctx.fillStyle = lo
  ctx.strokeStyle = accent
  ctx.lineWidth = Math.max(1, s * 0.07)
  ctx.beginPath()
  ctx.moveTo(-s * 0.2, s * 0.15)
  ctx.lineTo(-s * 0.12, -s * 0.2)
  ctx.lineTo(s * 0.12, -s * 0.2)
  ctx.lineTo(s * 0.2, s * 0.15)
  ctx.closePath()
  ctx.fill()
  ctx.stroke()

  ctx.fillStyle = fill
  ctx.beginPath()
  ctx.ellipse(0, s * 0.02, s * 0.14, s * 0.18, 0, 0, Math.PI * 2)
  ctx.fill()

  ctx.fillStyle = hi
  ctx.beginPath()
  ctx.arc(-s * 0.05, -s * 0.04, s * 0.05, 0, Math.PI * 2)
  ctx.fill()

  ctx.fillStyle = accent
  ctx.beginPath()
  ctx.moveTo(s * 0.18, -s * 0.05)
  ctx.quadraticCurveTo(s * 0.45, s * 0.1, s * 0.42, s * 0.28)
  ctx.lineTo(s * 0.36, s * 0.26)
  ctx.quadraticCurveTo(s * 0.38, s * 0.12, s * 0.15, -s * 0.02)
  ctx.fill()
}

function drawVolleyRack(
  ctx: CanvasRenderingContext2D,
  s: number,
  fill: string,
  accent: string,
  hi: string,
  lo: string,
): void {
  ctx.fillStyle = lo
  ctx.strokeStyle = accent
  ctx.lineWidth = Math.max(1, s * 0.06)
  ctx.beginPath()
  ctx.roundRect(-s * 0.2, -s * 0.18, s * 0.28, s * 0.36, s * 0.05)
  if (!ctx.roundRect) ctx.rect(-s * 0.2, -s * 0.18, s * 0.28, s * 0.36)
  ctx.fill()
  ctx.stroke()

  for (const off of [-0.11, 0, 0.11]) {
    ctx.fillStyle = off === 0 ? fill : darken(fill, 0.12)
    ctx.fillRect(s * 0.06, s * off - s * 0.04, s * 0.38, s * 0.08)
    ctx.fillStyle = hi
    ctx.fillRect(s * 0.06, s * off - s * 0.04, s * 0.38, s * 0.025)
    ctx.strokeStyle = accent
    ctx.strokeRect(s * 0.06, s * off - s * 0.04, s * 0.38, s * 0.08)
  }
}

function drawSupportBeacon(
  ctx: CanvasRenderingContext2D,
  s: number,
  fill: string,
  accent: string,
  hi: string,
  lo: string,
): void {
  ctx.strokeStyle = accent
  ctx.lineWidth = Math.max(1.2, s * 0.07)
  ctx.beginPath()
  ctx.arc(0, 0, s * 0.3, 0, Math.PI * 2)
  ctx.stroke()

  ctx.strokeStyle = fill + '99'
  ctx.beginPath()
  ctx.arc(0, 0, s * 0.2, 0, Math.PI * 2)
  ctx.stroke()

  ctx.fillStyle = hi
  ctx.beginPath()
  ctx.moveTo(0, -s * 0.12)
  ctx.lineTo(s * 0.1, s * 0.08)
  ctx.lineTo(-s * 0.1, s * 0.08)
  ctx.closePath()
  ctx.fill()
  ctx.strokeStyle = accent
  ctx.stroke()

  for (let i = 0; i < 4; i++) {
    const a = (Math.PI / 2) * i + Math.PI / 4
    ctx.strokeStyle = accent
    ctx.lineWidth = Math.max(1, s * 0.05)
    ctx.beginPath()
    ctx.moveTo(Math.cos(a) * s * 0.22, Math.sin(a) * s * 0.22)
    ctx.lineTo(Math.cos(a) * s * 0.38, Math.sin(a) * s * 0.38)
    ctx.stroke()
  }
  void lo
}

// ——— Enemies ———

function drawGruntBody(
  ctx: CanvasRenderingContext2D,
  r: number,
  color: string,
  hi: string,
  lo: string,
  outline: string,
): void {
  ctx.fillStyle = lo
  ctx.beginPath()
  roundRectPath(ctx, -r * 0.85, -r * 0.5, r * 1.7, r * 1.05, r * 0.2)
  ctx.fill()
  ctx.fillStyle = color
  ctx.beginPath()
  roundRectPath(ctx, -r * 0.75, -r * 0.65, r * 1.5, r * 0.95, r * 0.18)
  ctx.fill()
  ctx.fillStyle = hi
  ctx.fillRect(-r * 0.5, -r * 0.55, r * 0.35, r * 0.25)
  ctx.strokeStyle = outline
  ctx.stroke()
}

function drawFastStreak(
  ctx: CanvasRenderingContext2D,
  r: number,
  color: string,
  hi: string,
  lo: string,
  outline: string,
): void {
  ctx.fillStyle = lo
  ctx.beginPath()
  ctx.moveTo(r * 1.2, 0)
  ctx.lineTo(-r * 0.6, r * 0.75)
  ctx.lineTo(-r * 0.35, 0)
  ctx.lineTo(-r * 0.6, -r * 0.75)
  ctx.closePath()
  ctx.fill()
  ctx.fillStyle = color
  ctx.beginPath()
  ctx.moveTo(r * 1.05, 0)
  ctx.lineTo(-r * 0.45, r * 0.55)
  ctx.lineTo(-r * 0.25, 0)
  ctx.lineTo(-r * 0.45, -r * 0.55)
  ctx.closePath()
  ctx.fill()
  ctx.fillStyle = hi
  ctx.beginPath()
  ctx.moveTo(r * 0.5, 0)
  ctx.lineTo(-r * 0.15, r * 0.2)
  ctx.lineTo(-r * 0.05, 0)
  ctx.lineTo(-r * 0.15, -r * 0.2)
  ctx.closePath()
  ctx.fill()
  ctx.strokeStyle = outline
  ctx.stroke()
}

function drawTankTread(
  ctx: CanvasRenderingContext2D,
  r: number,
  color: string,
  hi: string,
  lo: string,
  outline: string,
): void {
  ctx.fillStyle = lo
  ctx.beginPath()
  roundRectPath(ctx, -r * 1.25, -r * 0.45, r * 2.5, r * 0.9, r * 0.12)
  ctx.fill()
  ctx.fillStyle = color
  ctx.beginPath()
  roundRectPath(ctx, -r * 1.1, -r * 0.55, r * 2.2, r * 0.75, r * 0.1)
  ctx.fill()
  ctx.fillStyle = hi
  ctx.fillRect(-r * 0.2, -r * 0.62, r * 0.55, r * 0.22)
  ctx.strokeStyle = outline
  ctx.lineWidth = 2
  ctx.stroke()
}

function drawSwarmMite(ctx: CanvasRenderingContext2D, r: number, color: string, hi: string, outline: string): void {
  ctx.fillStyle = color
  ctx.beginPath()
  ctx.arc(0, 0, r * 0.85, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = hi
  ctx.beginPath()
  ctx.arc(-r * 0.2, -r * 0.2, r * 0.25, 0, Math.PI * 2)
  ctx.fill()
  for (const sign of [-1, 1]) {
    ctx.strokeStyle = outline
    ctx.beginPath()
    ctx.moveTo(-r * 0.5, sign * r * 0.3)
    ctx.lineTo(-r * 0.9, sign * r * 0.7)
    ctx.stroke()
  }
}

function drawBossFortress(
  ctx: CanvasRenderingContext2D,
  r: number,
  color: string,
  hi: string,
  lo: string,
  outline: string,
): void {
  const spikes = 10
  ctx.fillStyle = lo
  ctx.beginPath()
  for (let i = 0; i < spikes * 2; i++) {
    const a = (Math.PI * i) / spikes
    const rr = i % 2 === 0 ? r * 1.2 : r * 0.82
    const px = Math.cos(a) * rr
    const py = Math.sin(a) * rr
    if (i === 0) ctx.moveTo(px, py)
    else ctx.lineTo(px, py)
  }
  ctx.closePath()
  ctx.fill()

  ctx.fillStyle = color
  ctx.beginPath()
  for (let i = 0; i < 8; i++) {
    const a = (Math.PI * i) / 4
    const px = Math.cos(a) * r * 0.88
    const py = Math.sin(a) * r * 0.88
    if (i === 0) ctx.moveTo(px, py)
    else ctx.lineTo(px, py)
  }
  ctx.closePath()
  ctx.fill()

  ctx.fillStyle = '#f39c12'
  ctx.beginPath()
  ctx.arc(0, 0, r * 0.35, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = hi
  ctx.fillRect(-r * 0.08, -r * 0.5, r * 0.16, r * 0.35)

  ctx.strokeStyle = outline
  ctx.lineWidth = 2.5
  ctx.stroke()
}

function drawArmoredKnight(
  ctx: CanvasRenderingContext2D,
  r: number,
  color: string,
  hi: string,
  lo: string,
  outline: string,
  armor: number,
  maxArmor: number,
): void {
  ctx.fillStyle = lo
  ctx.beginPath()
  ctx.arc(0, 0, r * 0.95, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = color
  ctx.beginPath()
  ctx.arc(0, r * 0.05, r * 0.8, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = hi
  ctx.beginPath()
  ctx.moveTo(0, -r * 0.75)
  ctx.lineTo(r * 0.45, -r * 0.15)
  ctx.lineTo(-r * 0.45, -r * 0.15)
  ctx.closePath()
  ctx.fill()
  ctx.strokeStyle = outline
  ctx.stroke()

  if (maxArmor > 0 && armor > 0) {
    ctx.strokeStyle = '#5dade2'
    ctx.lineWidth = 3
    ctx.beginPath()
    ctx.arc(0, 0, r + 4, -Math.PI * 0.8, -Math.PI * 0.2)
    ctx.stroke()
  }
}

function drawFlyerBat(
  ctx: CanvasRenderingContext2D,
  r: number,
  color: string,
  hi: string,
  lo: string,
  outline: string,
): void {
  ctx.fillStyle = lo
  ctx.beginPath()
  ctx.moveTo(r * 0.2, 0)
  ctx.lineTo(-r * 0.2, r * 1.05)
  ctx.lineTo(-r * 0.45, 0)
  ctx.lineTo(-r * 0.2, -r * 1.05)
  ctx.closePath()
  ctx.fill()
  ctx.fillStyle = color
  ctx.beginPath()
  ctx.moveTo(r * 0.35, 0)
  ctx.lineTo(-r * 0.1, r * 0.85)
  ctx.lineTo(-r * 0.35, 0)
  ctx.lineTo(-r * 0.1, -r * 0.85)
  ctx.closePath()
  ctx.fill()
  ctx.fillStyle = hi
  ctx.beginPath()
  ctx.arc(r * 0.1, 0, r * 0.22, 0, Math.PI * 2)
  ctx.fill()
  ctx.strokeStyle = outline
  ctx.stroke()
}

function drawHealerOrb(
  ctx: CanvasRenderingContext2D,
  r: number,
  color: string,
  hi: string,
  lo: string,
  outline: string,
): void {
  ctx.fillStyle = lo
  ctx.beginPath()
  ctx.arc(0, 0, r * 0.75, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = color
  ctx.beginPath()
  ctx.arc(0, 0, r * 0.62, 0, Math.PI * 2)
  ctx.fill()
  const w = r * 0.28
  ctx.fillStyle = '#2ecc71'
  ctx.fillRect(-w / 2, -r * 0.45, w, r * 0.9)
  ctx.fillRect(-r * 0.45, -w / 2, r * 0.9, w)
  ctx.fillStyle = hi
  ctx.beginPath()
  ctx.arc(0, 0, r * 0.2, 0, Math.PI * 2)
  ctx.fill()
  ctx.strokeStyle = outline
  ctx.stroke()
}

function drawSplitterTwin(
  ctx: CanvasRenderingContext2D,
  r: number,
  color: string,
  hi: string,
  lo: string,
  outline: string,
): void {
  const blob = (ox: number) => {
    ctx.fillStyle = lo
    ctx.beginPath()
    ctx.arc(ox - r * 0.15, 0, r * 0.55, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = color
    ctx.beginPath()
    ctx.arc(ox, 0, r * 0.48, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = hi
    ctx.beginPath()
    ctx.arc(ox + r * 0.12, -r * 0.12, r * 0.15, 0, Math.PI * 2)
    ctx.fill()
  }
  blob(-r * 0.28)
  blob(r * 0.28)
  ctx.strokeStyle = outline
  ctx.lineWidth = 1.5
  ctx.beginPath()
  ctx.moveTo(-r * 0.5, 0)
  ctx.lineTo(r * 0.5, 0)
  ctx.stroke()
}

function drawRegenStar(
  ctx: CanvasRenderingContext2D,
  r: number,
  color: string,
  hi: string,
  lo: string,
  outline: string,
): void {
  ctx.strokeStyle = '#1abc9c'
  ctx.lineWidth = 1.5
  ctx.beginPath()
  ctx.arc(0, 0, r * 1.15, 0, Math.PI * 2)
  ctx.stroke()

  ctx.fillStyle = lo
  starPath(ctx, r * 1.05)
  ctx.fill()
  ctx.fillStyle = color
  starPath(ctx, r * 0.88)
  ctx.fill()
  ctx.fillStyle = hi
  ctx.beginPath()
  ctx.arc(0, 0, r * 0.25, 0, Math.PI * 2)
  ctx.fill()
  ctx.strokeStyle = outline
  ctx.stroke()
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

function drawFlameThrower(
  ctx: CanvasRenderingContext2D,
  s: number,
  fill: string,
  accent: string,
  hi: string,
  lo: string,
): void {
  ctx.fillStyle = lo
  ctx.beginPath()
  roundRectPath(ctx, -s * 0.22, -s * 0.16, s * 0.4, s * 0.32, s * 0.06)
  ctx.fill()
  ctx.fillStyle = fill
  ctx.beginPath()
  roundRectPath(ctx, -s * 0.08, -s * 0.1, s * 0.55, s * 0.2, s * 0.05)
  ctx.fill()
  ctx.fillStyle = accent
  ctx.beginPath()
  ctx.moveTo(s * 0.42, 0)
  ctx.quadraticCurveTo(s * 0.55, s * 0.12, s * 0.7, s * 0.04)
  ctx.quadraticCurveTo(s * 0.55, 0, s * 0.7, -s * 0.04)
  ctx.quadraticCurveTo(s * 0.55, -s * 0.12, s * 0.42, 0)
  ctx.fill()
  ctx.fillStyle = hi
  ctx.beginPath()
  ctx.arc(s * 0.05, -s * 0.02, s * 0.06, 0, Math.PI * 2)
  ctx.fill()
}

function drawBombLauncher(
  ctx: CanvasRenderingContext2D,
  s: number,
  fill: string,
  accent: string,
  hi: string,
  lo: string,
): void {
  ctx.fillStyle = lo
  ctx.beginPath()
  ctx.arc(0, s * 0.05, s * 0.28, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = fill
  ctx.beginPath()
  ctx.arc(-s * 0.05, 0, s * 0.22, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = accent
  ctx.beginPath()
  roundRectPath(ctx, s * 0.02, -s * 0.12, s * 0.38, s * 0.24, s * 0.08)
  ctx.fill()
  ctx.fillStyle = hi
  ctx.beginPath()
  ctx.arc(s * 0.28, 0, s * 0.08, 0, Math.PI * 2)
  ctx.fill()
}

function drawFlakCannon(
  ctx: CanvasRenderingContext2D,
  s: number,
  fill: string,
  accent: string,
  hi: string,
  lo: string,
): void {
  ctx.fillStyle = lo
  ctx.beginPath()
  roundRectPath(ctx, -s * 0.2, -s * 0.18, s * 0.36, s * 0.36, s * 0.05)
  ctx.fill()
  ctx.fillStyle = fill
  for (const oy of [-s * 0.1, s * 0.1]) {
    ctx.beginPath()
    roundRectPath(ctx, -s * 0.05, oy - s * 0.05, s * 0.5, s * 0.1, s * 0.03)
    ctx.fill()
  }
  ctx.fillStyle = accent
  ctx.beginPath()
  ctx.arc(-s * 0.02, 0, s * 0.1, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = hi
  ctx.beginPath()
  ctx.arc(s * 0.4, -s * 0.1, s * 0.045, 0, Math.PI * 2)
  ctx.fill()
  ctx.beginPath()
  ctx.arc(s * 0.4, s * 0.1, s * 0.045, 0, Math.PI * 2)
  ctx.fill()
}

function drawWagonCart(
  ctx: CanvasRenderingContext2D,
  r: number,
  color: string,
  hi: string,
  lo: string,
  outline: string,
): void {
  ctx.fillStyle = lo
  ctx.beginPath()
  roundRectPath(ctx, -r * 0.95, -r * 0.45, r * 1.9, r * 0.95, r * 0.12)
  ctx.fill()
  ctx.fillStyle = color
  ctx.beginPath()
  roundRectPath(ctx, -r * 0.85, -r * 0.55, r * 1.7, r * 0.75, r * 0.1)
  ctx.fill()
  ctx.fillStyle = hi
  ctx.beginPath()
  roundRectPath(ctx, -r * 0.7, -r * 0.45, r * 1.4, r * 0.22, r * 0.06)
  ctx.fill()
  ctx.fillStyle = darken(color, 0.25)
  ctx.beginPath()
  ctx.arc(-r * 0.55, r * 0.55, r * 0.28, 0, Math.PI * 2)
  ctx.fill()
  ctx.beginPath()
  ctx.arc(r * 0.55, r * 0.55, r * 0.28, 0, Math.PI * 2)
  ctx.fill()
  ctx.strokeStyle = outline
  ctx.lineWidth = 1.5
  ctx.beginPath()
  ctx.arc(r * 0.55, r * 0.55, r * 0.28, 0, Math.PI * 2)
  ctx.stroke()
}

function drawHaulerCart(
  ctx: CanvasRenderingContext2D,
  r: number,
  color: string,
  hi: string,
  lo: string,
  outline: string,
): void {
  ctx.fillStyle = lo
  ctx.beginPath()
  roundRectPath(ctx, -r * 0.7, -r * 0.25, r * 1.5, r * 0.7, r * 0.1)
  ctx.fill()
  ctx.fillStyle = color
  ctx.beginPath()
  roundRectPath(ctx, -r * 0.55, -r * 0.55, r * 0.9, r * 0.55, r * 0.08)
  ctx.fill()
  ctx.fillStyle = hi
  ctx.beginPath()
  roundRectPath(ctx, -r * 0.4, -r * 0.45, r * 0.55, r * 0.25, r * 0.05)
  ctx.fill()
  ctx.fillStyle = darken(color, 0.2)
  for (const ox of [-r * 0.35, r * 0.15, r * 0.65]) {
    ctx.beginPath()
    ctx.arc(ox, r * 0.45, r * 0.22, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.strokeStyle = outline
  ctx.lineWidth = 1.5
  ctx.beginPath()
  ctx.arc(-r * 0.35, r * 0.45, r * 0.22, 0, Math.PI * 2)
  ctx.stroke()
}

function drawDroneDisc(
  ctx: CanvasRenderingContext2D,
  r: number,
  color: string,
  hi: string,
  lo: string,
  outline: string,
): void {
  ctx.fillStyle = lo
  ctx.beginPath()
  ctx.ellipse(0, 0, r * 1.05, r * 0.55, 0, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = color
  ctx.beginPath()
  ctx.ellipse(0, -r * 0.05, r * 0.85, r * 0.4, 0, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = hi
  ctx.beginPath()
  ctx.arc(0, -r * 0.08, r * 0.22, 0, Math.PI * 2)
  ctx.fill()
  ctx.strokeStyle = outline
  ctx.lineWidth = 1.5
  ctx.beginPath()
  ctx.moveTo(-r * 1.1, 0)
  ctx.lineTo(r * 1.1, 0)
  ctx.stroke()
  ctx.beginPath()
  ctx.arc(0, -r * 0.08, r * 0.22, 0, Math.PI * 2)
  ctx.stroke()
}

function drawSkimmerWing(
  ctx: CanvasRenderingContext2D,
  r: number,
  color: string,
  hi: string,
  lo: string,
  outline: string,
): void {
  ctx.fillStyle = lo
  ctx.beginPath()
  ctx.moveTo(-r * 1.2, r * 0.15)
  ctx.lineTo(0, -r * 0.85)
  ctx.lineTo(r * 1.2, r * 0.15)
  ctx.lineTo(r * 0.35, r * 0.45)
  ctx.lineTo(-r * 0.35, r * 0.45)
  ctx.closePath()
  ctx.fill()
  ctx.fillStyle = color
  ctx.beginPath()
  ctx.moveTo(-r * 0.9, r * 0.05)
  ctx.lineTo(0, -r * 0.6)
  ctx.lineTo(r * 0.9, r * 0.05)
  ctx.lineTo(0, r * 0.25)
  ctx.closePath()
  ctx.fill()
  ctx.fillStyle = hi
  ctx.beginPath()
  ctx.arc(0, -r * 0.1, r * 0.18, 0, Math.PI * 2)
  ctx.fill()
  ctx.strokeStyle = outline
  ctx.lineWidth = 1.5
  ctx.stroke()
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