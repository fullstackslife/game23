import type { GameState } from '../core/types'

export function updateParticles(state: GameState, dt: number): void {
  for (const p of state.particles) {
    p.x += p.vx * dt
    p.y += p.vy * dt
    p.vx *= Math.pow(0.9, dt * 60)
    p.vy *= Math.pow(0.9, dt * 60)
    p.life -= dt
  }
  state.particles = state.particles.filter((p) => p.life > 0)
}