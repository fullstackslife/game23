import { ENEMIES } from '../content/enemies'
import type { EnemyId, FloatText, GameState } from '../core/types'
import { burstParticles } from '../entities'
import { getSettings } from '../ui/settings'

export function updateJuice(state: GameState, dt: number): void {
  if (state.screenShake > 0) {
    state.screenShake = Math.max(0, state.screenShake - dt * 14)
  }
  if (state.leakFlash > 0) {
    state.leakFlash = Math.max(0, state.leakFlash - dt * 1.8)
  }
  if (state.bossFlash > 0) {
    state.bossFlash = Math.max(0, state.bossFlash - dt * 1.4)
  }
  if (state.killStreakTimer > 0) {
    state.killStreakTimer -= dt
    if (state.killStreakTimer <= 0) {
      state.killStreak = 0
      state.comboMul = 1
    }
  }
  if (state.lives <= 5) {
    state.lowLivesPulse = (state.lowLivesPulse + dt * 3) % (Math.PI * 2)
  } else {
    state.lowLivesPulse = 0
  }
  const extra = Math.max(0, state.routeTileCount - state.baselineRouteTiles)
  if (extra > state.maxExtraRoute) state.maxExtraRoute = extra
  for (const f of state.floatTexts) {
    f.y += f.vy * dt
    f.vy *= Math.pow(0.92, dt * 60)
    f.life -= dt
  }
  state.floatTexts = state.floatTexts.filter((f) => f.life > 0)
  for (const t of state.towers) {
    if (t.muzzleFlash > 0) t.muzzleFlash = Math.max(0, t.muzzleFlash - dt)
    if (t.hitFlash > 0) t.hitFlash = Math.max(0, t.hitFlash - dt)
  }
}

export function addScreenShake(state: GameState, magnitude: number): void {
  state.screenShake = Math.max(state.screenShake, magnitude)
}

export function shakeOffset(state: GameState): { x: number; y: number } {
  if (state.screenShake <= 0) return { x: 0, y: 0 }
  const m = state.screenShake
  return {
    x: (Math.random() - 0.5) * m * 2,
    y: (Math.random() - 0.5) * m * 2,
  }
}

export function spawnGoldFloater(state: GameState, x: number, y: number, gold: number): void {
  if (gold <= 0) return
  const f: FloatText = {
    x,
    y: y - 8,
    text: `+$${gold}`,
    vy: -42,
    life: 0.85,
    maxLife: 0.85,
    color: '#f1c40f',
    scale: 1,
  }
  state.floatTexts.push(f)
  if (state.floatTexts.length > 48) state.floatTexts.shift()
}

export function spawnScoreFloater(state: GameState, x: number, y: number, points: number): void {
  const f: FloatText = {
    x: x + 12,
    y: y - 14,
    text: `+${points}`,
    vy: -28,
    life: 0.65,
    maxLife: 0.65,
    color: '#aab8d4',
    scale: 0.9,
  }
  state.floatTexts.push(f)
}

export function spawnDamageFloater(
  state: GameState,
  x: number,
  y: number,
  amount: number,
  crit = false,
): void {
  if (amount < 0.5) return
  const f: FloatText = {
    x: x + (Math.random() - 0.5) * 14,
    y: y - 6,
    text: crit ? `${Math.round(amount)}!` : String(Math.round(amount)),
    vy: -55,
    life: crit ? 0.75 : 0.55,
    maxLife: crit ? 0.75 : 0.55,
    color: crit ? '#f5d76e' : '#f5f7fa',
    scale: crit ? 1.15 : 0.85,
  }
  state.floatTexts.push(f)
  if (state.floatTexts.length > 64) state.floatTexts.shift()
}

export function triggerLeakFlash(state: GameState, magnitude = 1): void {
  state.leakFlash = Math.max(state.leakFlash, magnitude)
  addScreenShake(state, 2.2 * magnitude)
}

export function spawnLeakFloater(state: GameState, x: number, y: number, lives: number): void {
  const f: FloatText = {
    x,
    y: y - 10,
    text: `−${lives} LIFE${lives > 1 ? 'S' : ''}`,
    vy: -36,
    life: 1.1,
    maxLife: 1.1,
    color: '#e74c3c',
    scale: 1.05,
  }
  state.floatTexts.push(f)
}

export function placementPop(state: GameState, x: number, y: number, color: string): void {
  burstParticles(state, x, y, color, 10, { speed: 55, kind: 'spark' })
  const density = getSettings().particleDensity
  if (density === 'off') return
  const n = density === 'low' ? 3 : 6
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2
    const sp = 15 + Math.random() * 25
    state.particles.push({
      x,
      y,
      vx: Math.cos(a) * sp,
      vy: Math.sin(a) * sp - 20,
      life: 0.5 + Math.random() * 0.3,
      maxLife: 0.8,
      color: 'rgba(255,255,255,0.7)',
      size: 3 + Math.random() * 2,
      kind: 'smoke',
    })
  }
}

export function sellPuff(state: GameState, x: number, y: number): void {
  burstParticles(state, x, y, '#95a5a6', 12, { speed: 35, kind: 'smoke' })
  burstParticles(state, x, y, '#ecf0f1', 6, { speed: 50, kind: 'spark' })
}

export function richDeathBurst(state: GameState, x: number, y: number, enemyType: EnemyId): void {
  const def = ENEMIES[enemyType]
  const n = def.isBoss ? 28 : 12
  burstParticles(state, x, y, def.color, n, { speed: def.isBoss ? 95 : 70, kind: 'spark' })
  if (def.isBoss) {
    burstParticles(state, x, y, '#f1c40f', 14, { speed: 110, kind: 'spark' })
    const density = getSettings().particleDensity
    if (density === 'off') return
    const n = density === 'low' ? 4 : 8
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2
      state.particles.push({
        x,
        y,
        vx: Math.cos(a) * (30 + Math.random() * 40),
        vy: Math.sin(a) * (30 + Math.random() * 40),
        life: 0.6 + Math.random() * 0.4,
        maxLife: 1,
        color: 'rgba(255,255,255,0.35)',
        size: 4 + Math.random() * 4,
        kind: 'smoke',
      })
    }
  }
}

export function showToast(
  state: GameState,
  message: string,
  kind: GameState['placementToastKind'] = 'info',
  duration = 1.4,
): void {
  state.placementToast = message
  state.placementToastKind = kind
  state.placementToastUntil = state.elapsed + duration
}

export function triggerWaveBanner(state: GameState, waveNum: number): void {
  state.waveBannerNum = waveNum
  state.waveBannerUntil = state.elapsed + 2.1
}

/** Projectile ids cancelled without a detonation (sell/undo) — skip splash rings. */
const cancelledSplashIds = new Set<number>()

export function suppressSplashFx(projectileId: number): void {
  cancelledSplashIds.add(projectileId)
}

export function takeSuppressedSplash(projectileId: number): boolean {
  if (!cancelledSplashIds.has(projectileId)) return false
  cancelledSplashIds.delete(projectileId)
  return true
}