import type { GameState, Particle } from '../core/types'
import { getSettings } from '../ui/settings'

const PARTICLE_POOL: Particle[] = []

function particleCap(): number {
  const d = getSettings().particleDensity
  if (d === 'off') return 0
  if (d === 'low') return 48
  return 120
}

export function acquireParticle(): Particle {
  return (
    PARTICLE_POOL.pop() ?? {
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      life: 0,
      maxLife: 0,
      color: '#fff',
      size: 2,
      kind: 'spark',
    }
  )
}

export function releaseParticle(p: Particle): void {
  if (PARTICLE_POOL.length < 200) PARTICLE_POOL.push(p)
}

export function updateParticles(state: GameState, dt: number): void {
  const cap = particleCap()
  if (cap === 0) {
    for (const p of state.particles) releaseParticle(p)
    state.particles.length = 0
    return
  }
  for (const p of state.particles) {
    p.x += p.vx * dt
    p.y += p.vy * dt
    const drag = p.kind === 'smoke' ? 0.88 : 0.9
    p.vx *= Math.pow(drag, dt * 60)
    p.vy *= Math.pow(drag, dt * 60)
    if (p.kind === 'smoke') p.vy -= 12 * dt
    p.life -= dt
  }
  const alive: Particle[] = []
  for (const p of state.particles) {
    if (p.life > 0) alive.push(p)
    else releaseParticle(p)
  }
  while (alive.length > cap) {
    releaseParticle(alive.shift()!)
  }
  state.particles = alive
}