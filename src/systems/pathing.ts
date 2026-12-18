import { BOSS_TUNING } from '../content/bosses'
import { ENEMIES } from '../content/enemies'
import type { EnemyInstance, GameState, MapDef } from '../core/types'
import { burstParticles } from '../entities'
import {
  assignEnemyWaypoints,
  cellKey,
  towerBlockSet,
  worldToCell,
} from './pathfind'
import { runnerRouteTiles, runnerSpeedMul } from './mazing'
import { addScreenShake, spawnLeakFloater, triggerLeakFlash, showToast } from './juice'
import { damageBase, isCtf, isDuel, isVersus, oppositeSide } from './duel'
import { dropFlagFromEnemy } from './ctf'
import { siegeSpeedMul, updateTroopSiege } from './siege'
import { isAudioMuted, sfxBaseHit, sfxLeak } from './audio'

export function updatePathing(state: GameState, map: MapDef, dt: number): void {
  updateEnemyBehaviors(state, dt)
  updateTroopSiege(state, map, dt)
  const blocked = towerBlockSet(state)
  const versus = isVersus(state)

  for (const e of state.enemies) {
    if (e.hp <= 0) continue
    const path = e.waypoints
    if (path.length < 2) continue
    const def = ENEMIES[e.type]
    const flying = !!def.traits?.flying
    const slowed = state.elapsed < e.slowUntil
    // slowFactor is already resistance-adjusted in applySlow — do not apply twice.
    const slowMul = slowed ? e.slowFactor : 1
    const flyBoost = flying ? 1.18 : 1
    const runnerMul = def.traits?.runner
      ? runnerSpeedMul(runnerRouteTiles(e, state.baselineRouteTiles), state.baselineRouteTiles)
      : 1
    const siegeMul = siegeSpeedMul(e, state.elapsed)
    // Flag carriers hurry home a touch — the objective is the run, not a stroll.
    const flagMul = e.carryingFlag ? 1.12 : 1
    const speed = e.speed * slowMul * flyBoost * runnerMul * siegeMul * flagMul
    let remaining = speed * dt

    while (remaining > 0 && e.pathIndex < path.length - 1) {
      // pathIndex = last reached waypoint. Approach it first after a repath; once at or past
      // it along the segment to the next waypoint, keep moving forward (never reverse).
      const atCorner = path[e.pathIndex]!
      const nextWp = path[e.pathIndex + 1]!
      const distAt = Math.hypot(e.x - atCorner.x, e.y - atCorner.y)
      const onCorner = distAt < 0.5
      const along =
        (nextWp.x - atCorner.x) * (e.x - atCorner.x) + (nextWp.y - atCorner.y) * (e.y - atCorner.y)
      const pastCorner = along > 0.01
      const target = onCorner || pastCorner ? nextWp : atCorner
      const headingToNext = target === nextWp
      const nextCell = worldToCell(map, target.x, target.y)
      // Ground units repath if a tower blocks the next cell; flyers ignore towers.
      if (!flying && blocked.has(cellKey(nextCell.col, nextCell.row))) {
        assignEnemyWaypoints(e, map, blocked, versus)
        break
      }
      // Reject ground steps that would enter a blocked cell mid-segment.
      if (!flying) {
        const stepCell = worldToCell(
          map,
          e.x + Math.sign(target.x - e.x) * Math.min(map.tileSize * 0.4, Math.abs(target.x - e.x) || 0),
          e.y + Math.sign(target.y - e.y) * Math.min(map.tileSize * 0.4, Math.abs(target.y - e.y) || 0),
        )
        if (blocked.has(cellKey(stepCell.col, stepCell.row))) {
          assignEnemyWaypoints(e, map, blocked, versus)
          break
        }
      }
      let dx = target.x - e.x
      let dy = target.y - e.y
      if (Math.abs(dx) < 0.001 && Math.abs(dy) < 0.001) {
        e.x = target.x
        e.y = target.y
        if (headingToNext) e.pathIndex += 1
        continue
      }

      // Flyers may take short diagonal cuts above the maze; ground stays orthogonal.
      let stepped = false
      if (flying && Math.abs(dx) >= 0.001 && Math.abs(dy) >= 0.001) {
        const dist = Math.hypot(dx, dy)
        const step = Math.min(remaining, dist)
        e.x += (dx / dist) * step
        e.y += (dy / dist) * step
        remaining -= step
        stepped = true
      } else if (Math.abs(dx) >= 0.001) {
        const move = Math.sign(dx) * Math.min(remaining, Math.abs(dx))
        e.x += move
        remaining -= Math.abs(move)
        stepped = true
      } else if (Math.abs(dy) >= 0.001) {
        const move = Math.sign(dy) * Math.min(remaining, Math.abs(dy))
        e.y += move
        remaining -= Math.abs(move)
        stepped = true
      }

      dx = target.x - e.x
      dy = target.y - e.y
      if (Math.abs(dx) < 0.001 && Math.abs(dy) < 0.001) {
        e.x = target.x
        e.y = target.y
        if (headingToNext) e.pathIndex += 1
      } else if (!stepped) {
        break
      }
    }

    if (e.pathIndex >= path.length - 1) {
      if (isCtf(state)) {
        // CTF win is capture-and-return — reaching the far portal just clears the troop.
        if (e.carryingFlag) {
          // Carrier arrived home via path end; scoring is handled in updateCtf pickup radius.
          e.pathIndex = Math.max(0, path.length - 2)
        } else {
          e.hp = 0
        }
      } else {
        const leak =
          e.type === 'boss' ? 3 : e.type === 'breacher' || def.traits?.breacher ? 2 : 1
        const targetBase = isDuel(state) ? oppositeSide(e.owner) : 'player'
        if (targetBase === 'player') {
          state.leakedThisRun = true
          state.killStreak = 0
          state.comboMul = 1
          state.killStreakTimer = 0
        }
        if (isDuel(state)) {
          damageBase(state, targetBase, leak)
          triggerLeakFlash(state, leak >= 2 ? 1.4 : 1)
          spawnLeakFloater(state, e.x, e.y, leak)
          const label = targetBase === 'player' ? 'Your base' : 'AI base'
          showToast(state, `${label} −${leak}`, targetBase === 'player' ? 'error' : 'success', 1.2)
          if (!isAudioMuted()) {
            if (targetBase === 'player') sfxLeak(leak)
            else sfxBaseHit()
          }
        } else {
          state.lives -= leak
          triggerLeakFlash(state, leak >= 2 ? 1.4 : 1)
          spawnLeakFloater(state, e.x, e.y, leak)
          if (!isAudioMuted()) sfxLeak(leak)
          showToast(state, `Leak −${leak} life`, 'error', 1.2)
          if (state.lives <= 0) {
            state.lives = 0
            state.phase = 'lost'
          }
        }
        e.hp = 0
      }
    }

    if (e.hitFlash > 0) e.hitFlash = Math.max(0, e.hitFlash - dt)
  }

  // Drop flags before pruning dead carriers.
  for (const e of state.enemies) {
    if (e.hp <= 0 && e.carryingFlag) dropFlagFromEnemy(state, map, e.id)
  }
  state.enemies = state.enemies.filter((e) => e.hp > 0)
}

function updateEnemyBehaviors(state: GameState, dt: number): void {
  for (const e of state.enemies) {
    if (e.hp <= 0) continue
    const def = ENEMIES[e.type]

    if (def.traits?.regenPerSec) {
      e.hp = Math.min(e.maxHp, e.hp + def.traits.regenPerSec * dt)
    }

    if (def.traits?.healRadius) {
      e.healCooldown -= dt
      if (e.healCooldown <= 0) {
        e.healCooldown = def.traits.healInterval ?? 1
        const r = def.traits.healRadius
        // Scale heal with wave so early packs aren't immortal and late allies stay relevant.
        const waveScale = 1 + Math.min(1.4, Math.max(0, state.wave) * 0.06)
        const amount = (def.traits.healAmount ?? 5) * waveScale
        let healed = 0
        const maxTargets = 4
        for (const ally of state.enemies) {
          if (healed >= maxTargets) break
          if (ally.id === e.id || ally.hp <= 0) continue
          if (ally.owner !== e.owner) continue
          if (ally.hp >= ally.maxHp) continue
          if (Math.hypot(ally.x - e.x, ally.y - e.y) <= r) {
            ally.hp = Math.min(ally.maxHp, ally.hp + amount)
            healed += 1
          }
        }
      }
    }

    if (def.isBoss && e.mendPulsesLeft > 0) {
      e.mendTimer -= dt
      if (e.mendTimer <= 0) bossMendPulse(state, e)
    }
  }
}

function bossMendPulse(state: GameState, boss: EnemyInstance): void {
  const t = BOSS_TUNING[state.difficulty]
  boss.mendPulsesLeft -= 1
  boss.mendTimer = t.mendInterval
  const cap = boss.maxHp * t.mendCapFrac
  const healed = Math.max(0, Math.min(boss.maxHp * t.mendFrac, cap - boss.hp))
  boss.hp += healed
  let allies = 0
  for (const ally of state.enemies) {
    if (ally === boss || ally.hp <= 0 || ally.owner !== boss.owner) continue
    if (ENEMIES[ally.type].isBoss) continue
    if (Math.hypot(ally.x - boss.x, ally.y - boss.y) > t.mendRadius) continue
    ally.hp = Math.min(ally.maxHp, ally.hp + ally.maxHp * t.mendAllyFrac)
    allies += 1
  }
  burstParticles(state, boss.x, boss.y, '#2ecc71', 16, { speed: 90, kind: 'spark' })
  if (healed >= 1) {
    state.floatTexts.push({
      x: boss.x,
      y: boss.y - boss.radius - 18,
      text: `+${Math.round(healed)}`,
      vy: -40,
      life: 0.9,
      maxLife: 0.9,
      color: '#2ecc71',
      scale: 1.15,
    })
  }
  addScreenShake(state, 2)
  state.bossFlash = Math.max(state.bossFlash, 0.4)
  showToast(state, allies > 0 ? `Boss Mend — healed self + ${allies} allies` : 'Boss Mend pulse', 'error', 1.4)
}

export function nearestEnemyInRange(
  enemies: EnemyInstance[],
  x: number,
  y: number,
  range: number,
): EnemyInstance | null {
  let best: EnemyInstance | null = null
  let bestD = range
  for (const e of enemies) {
    if (e.hp <= 0) continue
    const d = Math.hypot(e.x - x, e.y - y)
    if (d <= bestD) {
      bestD = d
      best = e
    }
  }
  return best
}

export function enemiesInRange(
  enemies: EnemyInstance[],
  x: number,
  y: number,
  range: number,
): EnemyInstance[] {
  const out: EnemyInstance[] = []
  for (const e of enemies) {
    if (e.hp <= 0) continue
    if (Math.hypot(e.x - x, e.y - y) <= range) out.push(e)
  }
  return out
}