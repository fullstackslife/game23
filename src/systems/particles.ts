import type { GameState } from '../core/types'

export function updateParticles(state: GameState, dt: number): void {
  for (const p of state.particles) {
    p.x += p.vx * dt
    p.y += p.vy * dt
    const drag = p.kind === 'smoke' ? 0.88 : 0.9
    p.vx *= Math.pow(drag, dt * 60)
    p.vy *= Math.pow(drag, dt * 60)
    if (p.kind === 'smoke') p.vy -= 12 * dt
    p.life -= dt
  }
  state.particles = state.particles.filter((p) => p.life > 0)
}