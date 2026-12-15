import type { EnemyId, TowerId } from '../core/types'

/** Procedural vector icons — readable on dark maps, no image assets. */

export function drawTowerIcon(
  ctx: CanvasRenderingContext2D,
  type: TowerId,
  cx: number,
  cy: number,
  size: number,
  fill: string,
  accent: string,
  alpha = 1,
): void {
  ctx.save()
  ctx.globalAlpha = alpha
  ctx.translate(cx, cy)
  const s = size
  ctx.fillStyle = '#12151e'
  ctx.strokeStyle = 'rgba(255,255,255,0.22)'
  ctx.lineWidth = Math.max(1, s * 0.06)
  roundBase(ctx, s * 0.95)
  ctx.fill()
  ctx.stroke()

  ctx.fillStyle = fill
  ctx.strokeStyle = accent
  ctx.lineWidth = Math.max(1.2, s * 0.08)

  switch (type) {
    case 'basic':
      drawTriangleTurret(ctx, s)
      break
    case 'sniper':
      drawCrosshairSniper(ctx, s)
      break
    case 'splash':
      drawHexSplash(ctx, s)
      break
    case 'slow':
      drawDiamondSlow(ctx, s)
      break
    case 'laser':
      drawBeamRect(ctx, s)
      break
    case 'poison':
      drawPoisonDrip(ctx, s, fill, accent)
      break
    case 'multishot':
      drawMultishotFork(ctx, s)
      break
    case 'support':
      drawSupportRing(ctx, s, fill, accent)
      break
    default:
      drawTriangleTurret(ctx, s)
  }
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
): void {
  const color = flash ? '#fff' : fill
  ctx.save()
  ctx.translate(cx, cy)
  const r = radius
  ctx.fillStyle = color
  ctx.strokeStyle = flash ? '#ccc' : 'rgba(255,255,255,0.35)'
  ctx.lineWidth = 1.5

  switch (type) {
    case 'grunt':
      drawGruntBody(ctx, r)
      break
    case 'fast':
      drawFastChevron(ctx, r)
      break
    case 'tank':
      drawTankWide(ctx, r)
      break
    case 'swarm':
      drawSwarmDiamond(ctx, r)
      break
    case 'boss':
      drawBossSpiked(ctx, r)
      break
    case 'armored':
      drawArmoredShield(ctx, r, color)
      break
    case 'flyer':
      drawFlyerWing(ctx, r)
      break
    case 'healer':
      drawHealerCross(ctx, r, color)
      break
    case 'splitter':
      drawSplitterFork(ctx, r)
      break
    case 'regenerator':
      drawRegenPulse(ctx, r, color)
      break
    default:
      ctx.beginPath()
      ctx.rect(-r, -r, r * 2, r * 2)
      ctx.fill()
  }

  if (type === 'armored' && maxArmor > 0 && armor > 0) {
    ctx.strokeStyle = '#3498db'
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.arc(0, 0, r + 3, -Math.PI * 0.75, -Math.PI * 0.25)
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
  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(angle)
  ctx.fillStyle = fill
  ctx.strokeStyle = accent
  ctx.lineWidth = 1

  const len = 7
  switch (towerType) {
    case 'basic':
      ctx.beginPath()
      ctx.moveTo(len, 0)
      ctx.lineTo(-len * 0.5, len * 0.45)
      ctx.lineTo(-len * 0.25, 0)
      ctx.lineTo(-len * 0.5, -len * 0.45)
      ctx.closePath()
      ctx.fill()
      ctx.stroke()
      break
    case 'sniper':
      ctx.beginPath()
      ctx.moveTo(len + 2, 0)
      ctx.lineTo(-len, -1.5)
      ctx.lineTo(-len, 1.5)
      ctx.closePath()
      ctx.fill()
      ctx.stroke()
      break
    case 'splash':
      ctx.beginPath()
      for (let i = 0; i < 6; i++) {
        const a = (Math.PI / 3) * i
        const rr = i % 2 === 0 ? 5 : 3
        const px = Math.cos(a) * rr
        const py = Math.sin(a) * rr
        if (i === 0) ctx.moveTo(px + len * 0.3, py)
        else ctx.lineTo(px + len * 0.3, py)
      }
      ctx.closePath()
      ctx.fill()
      ctx.stroke()
      break
    case 'slow':
      ctx.beginPath()
      ctx.moveTo(len, 0)
      ctx.lineTo(0, 4)
      ctx.lineTo(-len * 0.6, 0)
      ctx.lineTo(0, -4)
      ctx.closePath()
      ctx.fill()
      ctx.stroke()
      break
    case 'poison':
      ctx.beginPath()
      ctx.arc(0, 0, 4, 0, Math.PI * 2)
      ctx.fill()
      ctx.beginPath()
      ctx.moveTo(2, 0)
      ctx.lineTo(len, 0)
      ctx.strokeStyle = fill
      ctx.stroke()
      break
    case 'multishot':
      ctx.beginPath()
      ctx.moveTo(len, 0)
      ctx.lineTo(-len * 0.4, 3)
      ctx.lineTo(-len * 0.15, 0)
      ctx.lineTo(-len * 0.4, -3)
      ctx.closePath()
      ctx.fill()
      break
    default:
      ctx.beginPath()
      ctx.moveTo(len, 0)
      ctx.lineTo(-len * 0.5, 2)
      ctx.lineTo(-len * 0.5, -2)
      ctx.closePath()
      ctx.fill()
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
  ctx.strokeStyle = color
  ctx.lineWidth = width
  ctx.lineCap = 'round'
  ctx.shadowColor = accent
  ctx.shadowBlur = 8
  ctx.beginPath()
  ctx.moveTo(x1, y1)
  ctx.lineTo(x2, y2)
  ctx.stroke()
  ctx.shadowBlur = 0
  ctx.strokeStyle = 'rgba(255,255,255,0.55)'
  ctx.lineWidth = Math.max(1, width * 0.35)
  ctx.stroke()
  ctx.restore()
}

function roundBase(ctx: CanvasRenderingContext2D, r: number): void {
  ctx.beginPath()
  ctx.moveTo(-r * 0.85, r * 0.55)
  ctx.lineTo(r * 0.85, r * 0.55)
  ctx.quadraticCurveTo(r, r * 0.55, r, r * 0.2)
  ctx.lineTo(r, -r * 0.35)
  ctx.quadraticCurveTo(r * 0.5, -r * 0.85, 0, -r * 0.85)
  ctx.quadraticCurveTo(-r * 0.5, -r * 0.85, -r, -r * 0.35)
  ctx.lineTo(-r, r * 0.2)
  ctx.quadraticCurveTo(-r, r * 0.55, -r * 0.85, r * 0.55)
  ctx.closePath()
}

function drawTriangleTurret(ctx: CanvasRenderingContext2D, s: number): void {
  ctx.beginPath()
  ctx.moveTo(s * 0.45, 0)
  ctx.lineTo(-s * 0.35, s * 0.32)
  ctx.lineTo(-s * 0.2, 0)
  ctx.lineTo(-s * 0.35, -s * 0.32)
  ctx.closePath()
  ctx.fill()
  ctx.stroke()
}

function drawCrosshairSniper(ctx: CanvasRenderingContext2D, s: number): void {
  const r = s * 0.32
  ctx.beginPath()
  ctx.arc(0, 0, r, 0, Math.PI * 2)
  ctx.stroke()
  ctx.beginPath()
  ctx.moveTo(-s * 0.5, 0)
  ctx.lineTo(s * 0.5, 0)
  ctx.moveTo(0, -s * 0.5)
  ctx.lineTo(0, s * 0.5)
  ctx.stroke()
  ctx.fillStyle = ctx.strokeStyle as string
  ctx.beginPath()
  ctx.arc(0, 0, r * 0.35, 0, Math.PI * 2)
  ctx.fill()
}

function drawHexSplash(ctx: CanvasRenderingContext2D, s: number): void {
  const r = s * 0.38
  ctx.beginPath()
  for (let i = 0; i < 6; i++) {
    const a = (Math.PI / 3) * i - Math.PI / 6
    const px = Math.cos(a) * r
    const py = Math.sin(a) * r
    if (i === 0) ctx.moveTo(px, py)
    else ctx.lineTo(px, py)
  }
  ctx.closePath()
  ctx.fill()
  ctx.stroke()
}

function drawDiamondSlow(ctx: CanvasRenderingContext2D, s: number): void {
  const r = s * 0.4
  ctx.beginPath()
  ctx.moveTo(0, -r)
  ctx.lineTo(r * 0.75, 0)
  ctx.lineTo(0, r)
  ctx.lineTo(-r * 0.75, 0)
  ctx.closePath()
  ctx.fill()
  ctx.stroke()
  ctx.beginPath()
  ctx.moveTo(-r * 0.3, 0)
  ctx.lineTo(r * 0.3, 0)
  ctx.strokeStyle = 'rgba(255,255,255,0.5)'
  ctx.stroke()
}

function drawBeamRect(ctx: CanvasRenderingContext2D, s: number): void {
  ctx.fillRect(-s * 0.12, -s * 0.45, s * 0.24, s * 0.9)
  ctx.strokeRect(-s * 0.12, -s * 0.45, s * 0.24, s * 0.9)
  ctx.beginPath()
  ctx.moveTo(s * 0.15, -s * 0.2)
  ctx.lineTo(s * 0.45, 0)
  ctx.lineTo(s * 0.15, s * 0.2)
  ctx.closePath()
  ctx.fill()
}

function drawPoisonDrip(ctx: CanvasRenderingContext2D, s: number, fill: string, accent: string): void {
  ctx.beginPath()
  ctx.arc(0, -s * 0.15, s * 0.22, 0, Math.PI * 2)
  ctx.fill()
  ctx.stroke()
  ctx.fillStyle = accent
  ctx.beginPath()
  ctx.moveTo(0, s * 0.05)
  ctx.quadraticCurveTo(s * 0.2, s * 0.35, 0, s * 0.45)
  ctx.quadraticCurveTo(-s * 0.2, s * 0.35, 0, s * 0.05)
  ctx.fill()
  void fill
}

function drawMultishotFork(ctx: CanvasRenderingContext2D, s: number): void {
  for (const sign of [-1, 0, 1]) {
    ctx.beginPath()
    ctx.moveTo(s * 0.1, sign * s * 0.08)
    ctx.lineTo(s * 0.45, sign * s * 0.28)
    ctx.lineWidth = Math.max(1.5, s * 0.1)
    ctx.stroke()
  }
  ctx.beginPath()
  ctx.arc(-s * 0.15, 0, s * 0.18, 0, Math.PI * 2)
  ctx.fill()
  ctx.stroke()
}

function drawSupportRing(ctx: CanvasRenderingContext2D, s: number, fill: string, accent: string): void {
  ctx.beginPath()
  ctx.arc(0, 0, s * 0.32, 0, Math.PI * 2)
  ctx.stroke()
  ctx.fillStyle = fill
  ctx.beginPath()
  ctx.arc(0, 0, s * 0.14, 0, Math.PI * 2)
  ctx.fill()
  ctx.strokeStyle = accent
  for (let i = 0; i < 4; i++) {
    const a = (Math.PI / 2) * i
    ctx.beginPath()
    ctx.moveTo(Math.cos(a) * s * 0.18, Math.sin(a) * s * 0.18)
    ctx.lineTo(Math.cos(a) * s * 0.42, Math.sin(a) * s * 0.42)
    ctx.stroke()
  }
}

function drawGruntBody(ctx: CanvasRenderingContext2D, r: number): void {
  ctx.beginPath()
  ctx.roundRect?.(-r * 0.9, -r * 0.75, r * 1.8, r * 1.5, r * 0.25)
  if (!ctx.roundRect) {
    ctx.rect(-r * 0.9, -r * 0.75, r * 1.8, r * 1.5)
  }
  ctx.fill()
  ctx.stroke()
}

function drawFastChevron(ctx: CanvasRenderingContext2D, r: number): void {
  ctx.beginPath()
  ctx.moveTo(r * 1.1, 0)
  ctx.lineTo(-r * 0.5, r * 0.85)
  ctx.lineTo(-r * 0.2, 0)
  ctx.lineTo(-r * 0.5, -r * 0.85)
  ctx.closePath()
  ctx.fill()
  ctx.stroke()
}

function drawTankWide(ctx: CanvasRenderingContext2D, r: number): void {
  ctx.beginPath()
  ctx.moveTo(-r * 1.2, r * 0.35)
  ctx.lineTo(r * 1.2, r * 0.35)
  ctx.lineTo(r * 1.05, -r * 0.35)
  ctx.lineTo(-r * 1.05, -r * 0.35)
  ctx.closePath()
  ctx.fill()
  ctx.stroke()
  ctx.beginPath()
  ctx.rect(-r * 0.15, -r * 0.55, r * 0.3, r * 0.35)
  ctx.fill()
}

function drawSwarmDiamond(ctx: CanvasRenderingContext2D, r: number): void {
  const s = r * 0.95
  ctx.beginPath()
  ctx.moveTo(0, -s)
  ctx.lineTo(s * 0.7, 0)
  ctx.lineTo(0, s)
  ctx.lineTo(-s * 0.7, 0)
  ctx.closePath()
  ctx.fill()
}

function drawBossSpiked(ctx: CanvasRenderingContext2D, r: number): void {
  const spikes = 8
  ctx.beginPath()
  for (let i = 0; i < spikes * 2; i++) {
    const a = (Math.PI * i) / spikes
    const rr = i % 2 === 0 ? r * 1.15 : r * 0.75
    const px = Math.cos(a) * rr
    const py = Math.sin(a) * rr
    if (i === 0) ctx.moveTo(px, py)
    else ctx.lineTo(px, py)
  }
  ctx.closePath()
  ctx.fill()
  ctx.strokeStyle = '#f39c12'
  ctx.lineWidth = 2
  ctx.stroke()
}

function drawArmoredShield(ctx: CanvasRenderingContext2D, r: number, color: string): void {
  ctx.fillStyle = color
  ctx.beginPath()
  ctx.arc(0, r * 0.1, r * 0.85, 0, Math.PI * 2)
  ctx.fill()
  ctx.stroke()
  ctx.strokeStyle = '#5dade2'
  ctx.lineWidth = 2.5
  ctx.beginPath()
  ctx.arc(0, 0, r + 2, -Math.PI * 0.8, -Math.PI * 0.2)
  ctx.stroke()
}

function drawFlyerWing(ctx: CanvasRenderingContext2D, r: number): void {
  ctx.beginPath()
  ctx.moveTo(r, 0)
  ctx.lineTo(-r * 0.3, r * 0.9)
  ctx.lineTo(-r * 0.5, 0)
  ctx.lineTo(-r * 0.3, -r * 0.9)
  ctx.closePath()
  ctx.fill()
  ctx.stroke()
}

function drawHealerCross(ctx: CanvasRenderingContext2D, r: number, color: string): void {
  ctx.fillStyle = color
  ctx.beginPath()
  ctx.arc(0, 0, r * 0.65, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = '#2ecc71'
  const w = r * 0.35
  ctx.fillRect(-w / 2, -r * 0.55, w, r * 1.1)
  ctx.fillRect(-r * 0.55, -w / 2, r * 1.1, w)
}

function drawSplitterFork(ctx: CanvasRenderingContext2D, r: number): void {
  ctx.beginPath()
  ctx.moveTo(r * 0.9, r * 0.5)
  ctx.lineTo(-r * 0.3, 0)
  ctx.lineTo(r * 0.9, -r * 0.5)
  ctx.closePath()
  ctx.fill()
  ctx.stroke()
  ctx.beginPath()
  ctx.moveTo(-r * 0.2, r * 0.55)
  ctx.lineTo(-r * 0.9, 0)
  ctx.lineTo(-r * 0.2, -r * 0.55)
  ctx.closePath()
  ctx.fill()
}

function drawRegenPulse(ctx: CanvasRenderingContext2D, r: number, color: string): void {
  ctx.fillStyle = color
  ctx.beginPath()
  for (let i = 0; i < 5; i++) {
    const a = (Math.PI * 2 * i) / 5 - Math.PI / 2
    const px = Math.cos(a) * r
    const py = Math.sin(a) * r
    if (i === 0) ctx.moveTo(px, py)
    else ctx.lineTo(px, py)
  }
  ctx.closePath()
  ctx.fill()
  ctx.strokeStyle = '#1abc9c'
  ctx.beginPath()
  ctx.arc(0, 0, r * 1.25, 0, Math.PI * 2)
  ctx.stroke()
}