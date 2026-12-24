import {
  ABILITY_BY_ID,
  ABILITY_ORDER,
  FROST_DURATION,
  FROST_RADIUS,
  FROST_SLOW_FACTOR,
  RALLY_DURATION,
  RALLY_FIRE_RATE_MUL,
  STRIKE_DAMAGE,
  STRIKE_RADIUS,
} from '../content/abilities'
import type { AbilityId, EnemyInstance, GameState, MapDef } from '../core/types'
import { sfxAbility } from './audio'
import { applySlow, dealAreaDamage } from './combat'
import { isVersus } from './duel'
import { addScreenShake, showToast } from './juice'
import { isDefendPhase } from './mazing'

function hostileTroops(state: GameState): EnemyInstance[] {
  const versus = isVersus(state)
  return state.enemies.filter((e) => e.hp > 0 && (!versus || e.owner !== 'player'))
}

/** Pick the enemy with the most neighbours within `radius` (ties: higher HP). */
function pickClusterTarget(enemies: EnemyInstance[], radius: number): EnemyInstance | null {
  if (enemies.length === 0) return null
  let best = enemies[0]!
  let bestScore = -1
  for (const e of enemies) {
    let cluster = 0
    for (const other of enemies) {
      if (Math.hypot(other.x - e.x, other.y - e.y) <= radius) cluster += 1
    }
    const score = cluster * 1000 + e.hp
    if (score > bestScore) {
      bestScore = score
      best = e
    }
  }
  return best
}

/** Cast a DEFEND ability. Returns false when not ready or no valid target. */
export function castAbility(state: GameState, map: MapDef, id: AbilityId): boolean {
  if (state.phase === 'won' || state.phase === 'lost') return false
  if (state.paused || state.settingsOpen || state.briefingOpen) return false
  if (!isDefendPhase(state)) {
    showToast(
      state,
      isVersus(state) ? 'Abilities ready when the bout starts' : 'Abilities ready during DEFEND',
      'info',
      1,
    )
    return false
  }
  const cd = state.abilityCooldowns[id] ?? 0
  if (cd > 0) {
    showToast(state, `${ABILITY_BY_ID[id].name} ready in ${Math.ceil(cd)}s`, 'info', 0.9)
    return false
  }

  if (id === 'rally') {
    state.rallyUntil = state.elapsed + RALLY_DURATION
    state.abilityCooldowns.rally = ABILITY_BY_ID.rally.cooldown
    spawnFx(state, 'rally', map.cols * map.tileSize * 0.5, map.rows * map.tileSize * 0.5, 160)
    showToast(
      state,
      `Rally! +${Math.round((RALLY_FIRE_RATE_MUL - 1) * 100)}% fire rate for ${RALLY_DURATION}s`,
      'success',
      1.4,
    )
    if (!state.audioMuted) sfxAbility('rally')
    return true
  }

  const targets = hostileTroops(state)

  if (id === 'frost') {
    const center = pickClusterTarget(targets, FROST_RADIUS)
    if (!center) {
      showToast(state, 'No enemies to chill', 'info', 0.9)
      return false
    }
    let slowed = 0
    for (const e of targets) {
      if (Math.hypot(e.x - center.x, e.y - center.y) > FROST_RADIUS + e.radius * 0.5) continue
      applySlow(e, state.elapsed, FROST_SLOW_FACTOR, FROST_DURATION)
      slowed += 1
    }
    state.abilityCooldowns.frost = ABILITY_BY_ID.frost.cooldown
    spawnFx(state, 'frost', center.x, center.y, FROST_RADIUS)
    showToast(
      state,
      `Frost Field! Slowed ${slowed} for ${FROST_DURATION}s`,
      'info',
      1.4,
    )
    if (!state.audioMuted) sfxAbility('frost')
    return true
  }

  const target = pickClusterTarget(targets, STRIKE_RADIUS)
  if (!target) {
    showToast(state, 'No targets for Artillery', 'info', 0.9)
    return false
  }
  state.abilityCooldowns.strike = ABILITY_BY_ID.strike.cooldown
  spawnFx(state, 'strike', target.x, target.y, STRIKE_RADIUS)
  addScreenShake(state, 3)
  dealAreaDamage(state, map, target.x, target.y, STRIKE_RADIUS, STRIKE_DAMAGE, 'explosive', '#e67e22')
  showToast(state, 'Artillery Strike!', 'success', 1.2)
  if (!state.audioMuted) sfxAbility('strike')
  return true
}

function spawnFx(
  state: GameState,
  kind: AbilityId,
  x: number,
  y: number,
  radius: number,
): void {
  state.abilityFx.push({ kind, x, y, radius, life: 0.5, maxLife: 0.5 })
  if (state.abilityFx.length > 8) state.abilityFx.shift()
}

/** Cooldown ticks + short-lived ability rings. */
export function updateAbilities(state: GameState, dt: number): void {
  for (const id of ABILITY_ORDER) {
    state.abilityCooldowns[id] = Math.max(0, (state.abilityCooldowns[id] ?? 0) - dt)
  }
  for (const fx of state.abilityFx) fx.life -= dt
  state.abilityFx = state.abilityFx.filter((fx) => fx.life > 0)
}
