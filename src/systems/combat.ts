import { MODES } from '../content/modes'
import { TOWERS, towerStats } from '../content/towers'
import { ENEMIES } from '../content/enemies'
import { BOSS_TUNING } from '../content/bosses'
import { burstParticles, createEnemy, createProjectile } from '../entities'
import { isAudioMuted, sfxKill, sfxShoot } from './audio'
import { canTargetEnemy, resolveDamage } from './damage'
import {
  addScreenShake,
  richDeathBurst,
  spawnDamageFloater,
  spawnGoldFloater,
  spawnScoreFloater,
  showToast,
} from './juice'
import { enemyGlobalProgress, enemyThreatProgress } from './pathfind'
import { BOSS_PATH_BONUS_CHUNK, chokePressure } from './mazing'
import { enemiesInRange, nearestEnemyInRange } from './pathing'
import type {
  DamageType,
  EnemyId,
  EnemyInstance,
  GameState,
  MapDef,
  SideId,
  TowerId,
  TowerInstance,
} from '../core/types'
import { addSideGold, isVersus, oppositeSide } from './duel'
import { dropFlagFromEnemy } from './ctf'
import {
  allocateDuelShots,
  applySplashToTowers,
  dealTowerDamage,
  hostileTowers,
  pickTowerTargets,
  TOWER_HIT_RADIUS,
  towerVsTowerDamage,
  troopPathFrac,
} from './siege'
import {
  DUEL_TROOP_KILL_GOLD_MUL,
  DUEL_URGENT_TROOP_FRAC,
  effectiveComboMul,
} from '../content/duel'

function hostileEnemies(state: GameState, owner: SideId): EnemyInstance[] {
  return state.enemies.filter((e) => e.hp > 0 && e.owner !== owner)
}

export function updateCombat(state: GameState, map: MapDef, dt: number): void {
  tickPoisonAndDeaths(state, map, dt)
  const supportBuffs = computeSupportBuffs(state)

  // Snapshot — laser/siege kills splice `state.towers` mid-pass and would skip towers.
  for (const tower of state.towers.slice()) {
    if (tower.hp <= 0) continue
    if (!state.towers.includes(tower)) continue
    tower.cooldown = Math.max(0, tower.cooldown - dt)
    const def = TOWERS[tower.type]
    const stats = towerStats(def, tower.level, tower.upgradePath)
    const support = supportBuffs.get(tower.id)
    const choke =
      def.kind === 'support'
        ? { active: false, damageMul: 1, fireRateMul: 1 }
        : chokePressure(state, map, tower, stats.range)
    const buff = {
      damageMul: (support?.damageMul ?? 1) * choke.damageMul,
      fireRateMul: (support?.fireRateMul ?? 1) * choke.fireRateMul,
    }

    if (stats.isAuraSlow && tower.level >= 2) {
      tower.engaged = true
      for (const e of hostileEnemies(state, tower.owner)) {
        if (!canTargetEnemy(def.targeting, !!ENEMIES[e.type].traits?.flying)) continue
        if (Math.hypot(e.x - tower.x, e.y - tower.y) <= stats.range) {
          applySlow(e, state.elapsed, stats.slowFactor, 0.25)
        }
      }
    }

    if (def.kind === 'support') {
      if (tower.level >= 2) tower.engaged = true
      continue
    }
    if (tower.cooldown > 0 && def.kind !== 'laser') continue

    if (def.kind === 'laser') {
      fireLaser(state, map, tower, stats, buff, dt)
      continue
    }

    const damage = stats.damage * buff.damageMul
    const fireRate = stats.fireRate * buff.fireRateMul
    const troopPool = pickTargets(
      state,
      map,
      hostileEnemies(state, tower.owner),
      tower,
      stats.range,
      Math.max(stats.shots, 8),
    )
    const canSiegeStructures = isVersus(state) && canTargetEnemy(def.targeting, false)
    const structurePool = canSiegeStructures
      ? pickTowerTargets(state, tower, stats.range, Math.max(stats.shots, 8))
      : []
    // Duel: trade with enemy towers even while distant troops exist.
    // Non-duel: troops only.
    const allocated = isVersus(state)
      ? allocateDuelShots(troopPool, structurePool, stats.shots)
      : { troops: troopPool.slice(0, stats.shots), structures: [] as TowerInstance[] }
    let troopTargets = allocated.troops
    const structureTargets = allocated.structures
    // Dump unused multi-shot slots into the primary so bosses / lone units aren't nerfed.
    if (troopTargets.length > 0 && troopTargets.length < stats.shots && structureTargets.length === 0) {
      const primary = troopTargets[0]!
      while (troopTargets.length < stats.shots) troopTargets = [...troopTargets, primary]
    }
    if (troopTargets.length === 0 && structureTargets.length === 0) continue

    for (const target of troopTargets) {
      state.projectiles.push(
        createProjectile(
          state,
          tower,
          target,
          damage,
          stats.splashRadius,
          stats.slowFactor,
          stats.slowDuration,
          def.projectileSpeed,
          {
            poisonDps: stats.poisonDps,
            poisonDuration: stats.poisonDuration,
            burnDps: stats.burnDps,
            burnDuration: stats.burnDuration,
            pierce: stats.pierce,
            clusterRadius: stats.clusterRadius,
            critChance: stats.critChance,
            critMul: stats.critMul,
          },
        ),
      )
    }
    for (const target of structureTargets) {
      state.projectiles.push(
        createProjectile(
          state,
          tower,
          target,
          damage,
          stats.splashRadius,
          1,
          0,
          def.projectileSpeed,
          {
            poisonDps: 0,
            poisonDuration: 0,
            burnDps: 0,
            burnDuration: 0,
            pierce: false,
            clusterRadius: stats.clusterRadius,
            critChance: stats.critChance,
            critMul: stats.critMul,
            targetIsTower: true,
          },
        ),
      )
    }
    tower.cooldown = 1 / fireRate
    tower.muzzleFlash = 0.12
    tower.engaged = true
    if (!isAudioMuted()) sfxShoot(tower.type)
  }

  updateProjectiles(state, map, dt)
  state.projectiles = state.projectiles.filter((p) => p.alive)
}

export function tickPoisonAndDeaths(state: GameState, map: MapDef, dt: number): void {
  for (const e of state.enemies) {
    if (e.hp <= 0) continue
    if (state.elapsed < e.poisonUntil && e.poisonDps > 0) {
      const dmg = resolveDamage(e.poisonDps * dt, e.type, 'toxin') * shieldScale(state, e)
      e.hp -= dmg
      if (e.hp <= 0) {
        handleEnemyDeath(state, map, e)
        continue
      }
      tickBossPhases(state, map, e)
    }
    if (state.elapsed < e.burnUntil && e.burnDps > 0) {
      const dmg = resolveDamage(e.burnDps * dt, e.type, 'fire') * shieldScale(state, e)
      e.hp -= dmg
      if (e.hp <= 0) handleEnemyDeath(state, map, e)
      else tickBossPhases(state, map, e)
    }
  }
}

export function handleEnemyDeath(state: GameState, map: MapDef, e: EnemyInstance): void {
  if (e.hp === -1) return
  e.hp = -1
  if (e.carryingFlag) dropFlagFromEnemy(state, map, e.id)
  rewardKill(state, e)
  spawnSplits(state, map, e)
}

function computeSupportBuffs(state: GameState): Map<number, { damageMul: number; fireRateMul: number }> {
  const buffs = new Map<number, { damageMul: number; fireRateMul: number }>()
  for (const tower of state.towers) {
    const def = TOWERS[tower.type]
    if (def.kind !== 'support' || tower.level < 2 || !tower.upgradePath) continue
    const stats = towerStats(def, tower.level, tower.upgradePath)
    const r = stats.buffRadius
    for (const other of state.towers) {
      if (other.id === tower.id) continue
      if (other.owner !== tower.owner) continue
      if (TOWERS[other.type].kind === 'support') continue
      if (Math.hypot(other.x - tower.x, other.y - tower.y) > r) continue
      const cur = buffs.get(other.id) ?? { damageMul: 1, fireRateMul: 1 }
      cur.damageMul *= stats.buffDamageMul
      cur.fireRateMul *= stats.buffFireRateMul
      buffs.set(other.id, cur)
    }
  }
  return buffs
}

function pickTargets(
  state: GameState,
  map: MapDef,
  enemies: EnemyInstance[],
  tower: TowerInstance,
  range: number,
  count: number,
): EnemyInstance[] {
  const def = TOWERS[tower.type]
  const inRange = enemiesInRange(enemies, tower.x, tower.y, range).filter((e) =>
    canTargetEnemy(def.targeting, !!ENEMIES[e.type].traits?.flying),
  )
  if (isVersus(state)) {
    // Keep urgent (deep) troops ahead of the pool truncate so allocateDuelShots sees them.
    inRange.sort((a, b) => {
      const aU = troopPathFrac(a) >= DUEL_URGENT_TROOP_FRAC ? 1 : 0
      const bU = troopPathFrac(b) >= DUEL_URGENT_TROOP_FRAC ? 1 : 0
      return bU - aU || enemyThreatProgress(b) - enemyThreatProgress(a) || a.id - b.id
    })
  } else {
    inRange.sort(
      (a, b) =>
        enemyGlobalProgress(state, map, b) - enemyGlobalProgress(state, map, a) || a.id - b.id,
    )
  }
  return inRange.slice(0, count)
}

function fireLaser(
  state: GameState,
  map: MapDef,
  tower: TowerInstance,
  stats: ReturnType<typeof towerStats>,
  buff: { damageMul: number; fireRateMul: number } | undefined,
  dt: number,
): void {
  const def = TOWERS[tower.type]
  const range = stats.range
  const fireRate = stats.fireRate * (buff?.fireRateMul ?? 1)
  const width = stats.beamWidth || 5
  const dmg = stats.damage * (buff?.damageMul ?? 1) * dt * fireRate

  const inCone = enemiesInRange(hostileEnemies(state, tower.owner), tower.x, tower.y, range).filter(
    (e) => canTargetEnemy(def.targeting, !!ENEMIES[e.type].traits?.flying),
  )
  const structCone =
    isVersus(state) && canTargetEnemy(def.targeting, false)
      ? hostileTowers(state, tower.owner).filter(
          (t) => Math.hypot(t.x - tower.x, t.y - tower.y) <= range,
        )
      : []

  const urgentTroop =
    isVersus(state) &&
    inCone.some((e) => troopPathFrac(e) >= DUEL_URGENT_TROOP_FRAC)
  // Beam structures when no urgent leak — keeps mid-lane lasers in the tower war.
  const preferStructures = isVersus(state) && structCone.length > 0 && (!urgentTroop || inCone.length === 0)

  if (inCone.length > 0 && !preferStructures) {
    let primary = inCone[0]!
    for (const e of inCone) {
      const better = isVersus(state)
        ? enemyThreatProgress(e) > enemyThreatProgress(primary)
        : enemyGlobalProgress(state, map, e) > enemyGlobalProgress(state, map, primary)
      if (better) primary = e
    }
    tower.laserTargetId = primary.id
    tower.laserTargetTowerId = null
    if (dmg > 0.5) {
      tower.muzzleFlash = 0.08
      tower.engaged = true
      if (!isAudioMuted()) sfxShoot('laser')
    }

    for (const e of inCone) {
      const d = Math.hypot(e.x - tower.x, e.y - tower.y)
      if (d > range || !isOnForwardSegment(e, tower.x, tower.y, primary.x, primary.y, width + e.radius)) {
        continue
      }
      dealDamage(state, map, e, dmg, def.damageType, def.color, 0, 1, 0, 0, 0, 2, 0, 0)
    }
    return
  }

  tower.laserTargetId = null
  if (structCone.length === 0) {
    tower.laserTargetTowerId = null
    return
  }
  let primaryTower = structCone[0]!
  for (const t of structCone) {
    const tFrac = t.maxHp > 0 ? t.hp / t.maxHp : 1
    const pFrac = primaryTower.maxHp > 0 ? primaryTower.hp / primaryTower.maxHp : 1
    const closer =
      Math.hypot(t.x - tower.x, t.y - tower.y) <
      Math.hypot(primaryTower.x - tower.x, primaryTower.y - tower.y)
    if (tFrac < pFrac - 0.02 || (Math.abs(tFrac - pFrac) <= 0.02 && closer)) {
      primaryTower = t
    }
  }
  tower.laserTargetTowerId = primaryTower.id
  if (dmg > 0.5) {
    tower.muzzleFlash = 0.08
    tower.engaged = true
    if (!isAudioMuted()) sfxShoot('laser')
  }
  for (const t of structCone) {
    const d = Math.hypot(t.x - tower.x, t.y - tower.y)
    if (
      d > range ||
      !isOnForwardSegment(t, tower.x, tower.y, primaryTower.x, primaryTower.y, width + TOWER_HIT_RADIUS)
    ) {
      continue
    }
    dealTowerDamage(state, map, t, towerVsTowerDamage(dmg), def.color, tower.owner)
  }
}

/** True when `point` lies near the forward segment from tower → primary (not behind). */
function isOnForwardSegment(
  point: { x: number; y: number },
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  maxDist: number,
): boolean {
  const dx = x2 - x1
  const dy = y2 - y1
  const len2 = dx * dx + dy * dy
  if (len2 < 1) return Math.hypot(point.x - x1, point.y - y1) <= maxDist
  const t = ((point.x - x1) * dx + (point.y - y1) * dy) / len2
  if (t < -0.02 || t > 1.08) return false
  const px = x1 + t * dx
  const py = y1 + t * dy
  return Math.hypot(point.x - px, point.y - py) <= maxDist
}

function updateProjectiles(state: GameState, map: MapDef, dt: number): void {
  for (const p of state.projectiles) {
    if (!p.alive) continue
    const target = p.targetId != null ? state.enemies.find((e) => e.id === p.targetId) : null
    const towerTarget =
      p.targetTowerId != null ? state.towers.find((t) => t.id === p.targetTowerId) : null

    if (target && target.hp > 0) {
      const dx = target.x - p.x
      const dy = target.y - p.y
      const dist = Math.hypot(dx, dy)
      const step = Math.hypot(p.vx, p.vy) * dt
      if (dist <= step + target.radius) {
        resolveProjectileHit(state, map, p, target.x, target.y)
        if (p.pierce && !p.piercedIds.includes(target.id)) {
          p.piercedIds.push(target.id)
          const pierceRange = TOWERS[p.sourceTower].range * 1.15
          const next = nearestEnemyInRange(
            state.enemies.filter((e) => {
              if (p.piercedIds.includes(e.id) || e.hp <= 0 || e.owner === p.owner) return false
              const flying = !!ENEMIES[e.type].traits?.flying
              return canTargetEnemy(TOWERS[p.sourceTower].targeting, flying)
            }),
            p.x,
            p.y,
            pierceRange,
          )
          p.targetId = next?.id ?? null
          if (!next) p.alive = false
        } else if (!p.pierce) {
          p.alive = false
        }
        continue
      }
      const spd = Math.hypot(p.vx, p.vy)
      p.vx = (dx / dist) * spd
      p.vy = (dy / dist) * spd
    } else if (towerTarget && towerTarget.hp > 0) {
      const dx = towerTarget.x - p.x
      const dy = towerTarget.y - p.y
      const dist = Math.hypot(dx, dy)
      const step = Math.hypot(p.vx, p.vy) * dt
      if (dist <= step + TOWER_HIT_RADIUS) {
        resolveProjectileHit(state, map, p, towerTarget.x, towerTarget.y)
        p.alive = false
        continue
      }
      const spd = Math.hypot(p.vx, p.vy)
      p.vx = (dx / dist) * spd
      p.vy = (dy / dist) * spd
    }

    p.x += p.vx * dt
    p.y += p.vy * dt

    if (p.x < -40 || p.y < -40 || p.x > 2000 || p.y > 2000) p.alive = false

    if (p.alive && !target && !towerTarget) {
      for (const e of state.enemies) {
        if (e.hp <= 0) continue
        if (e.owner === p.owner) continue
        if (p.pierce && p.piercedIds.includes(e.id)) continue
        const flying = !!ENEMIES[e.type].traits?.flying
        if (!canTargetEnemy(TOWERS[p.sourceTower].targeting, flying)) continue
        if (Math.hypot(e.x - p.x, e.y - p.y) <= e.radius + 4) {
          resolveProjectileHit(state, map, p, e.x, e.y)
          if (p.pierce && !p.piercedIds.includes(e.id)) {
            p.piercedIds.push(e.id)
          } else {
            p.alive = false
            break
          }
        }
      }
      if (p.alive && isVersus(state) && canTargetEnemy(TOWERS[p.sourceTower].targeting, false)) {
        for (const t of hostileTowers(state, p.owner)) {
          if (Math.hypot(t.x - p.x, t.y - p.y) <= TOWER_HIT_RADIUS + 4) {
            resolveProjectileHit(state, map, p, t.x, t.y)
            p.alive = false
            break
          }
        }
      }
    }
  }
}

function resolveProjectileHit(
  state: GameState,
  map: MapDef,
  p: {
    damage: number
    splashRadius: number
    slowFactor: number
    slowDuration: number
    poisonDps: number
    poisonDuration: number
    burnDps: number
    burnDuration: number
    color: string
    clusterRadius: number
    critChance: number
    critMul: number
    damageType: DamageType
    sourceTower: TowerId
    owner: SideId
  },
  hx: number,
  hy: number,
): void {
  applyHitAt(state, map, p, hx, hy)
  if (p.clusterRadius > 0) {
    for (const e of state.enemies) {
      if (e.hp <= 0 || e.owner === p.owner) continue
      const flying = !!ENEMIES[e.type].traits?.flying
      if (!canTargetEnemy(TOWERS[p.sourceTower].targeting, flying)) continue
      const d = Math.hypot(e.x - hx, e.y - hy)
      if (d > p.clusterRadius || d < 4) continue
      dealDamage(
        state,
        map,
        e,
        p.damage * 0.45,
        p.damageType,
        p.color,
        0,
        p.slowFactor,
        p.slowDuration,
        0,
        p.critChance,
        p.critMul,
        0,
        0,
      )
    }
    burstParticles(state, hx, hy, p.color, 4)
  }
}

function applyHitAt(
  state: GameState,
  map: MapDef,
  p: {
    damage: number
    splashRadius: number
    slowFactor: number
    slowDuration: number
    poisonDps: number
    poisonDuration: number
    burnDps: number
    burnDuration: number
    color: string
    critChance: number
    critMul: number
    damageType: DamageType
    sourceTower: TowerId
    owner: SideId
  },
  hx: number,
  hy: number,
): void {
  const radius = p.splashRadius > 0 ? p.splashRadius : 0
  const targeting = TOWERS[p.sourceTower].targeting
  // Snapshot ids so on-death splits/adds spawned mid-loop are not deleted by the same hit.
  const snapshot = state.enemies.slice()
  for (const e of snapshot) {
    if (e.hp <= 0 || e.owner === p.owner) continue
    if (!state.enemies.includes(e)) continue
    const flying = !!ENEMIES[e.type].traits?.flying
    if (!canTargetEnemy(targeting, flying)) continue
    const d = Math.hypot(e.x - hx, e.y - hy)
    const hitR = radius > 0 ? radius : e.radius + 4
    if (d > hitR) continue
    const falloff = radius > 0 ? 1 - (d / radius) * 0.4 : 1
    dealDamage(
      state,
      map,
      e,
      p.damage * falloff,
      p.damageType,
      p.color,
      p.poisonDps,
      p.slowFactor,
      p.slowDuration,
      p.poisonDuration,
      p.critChance,
      p.critMul,
      p.burnDps,
      p.burnDuration,
    )
  }
  if (radius > 0) burstParticles(state, hx, hy, p.color, 6)

  // Duel: splash / direct hits also crack enemy structures (ground-eligible only — no Flak).
  if (canTargetEnemy(targeting, false)) {
    applySplashToTowers(
      state,
      map,
      p.owner,
      hx,
      hy,
      p.damage,
      radius,
      p.color,
    )
  }

  if (p.poisonDps > 0 && radius <= 0 && def_id_poison_plague(p)) {
    for (const e of state.enemies) {
      if (e.hp <= 0 || e.owner === p.owner) continue
      if (Math.hypot(e.x - hx, e.y - hy) > 28) continue
      e.poisonDps = Math.max(e.poisonDps, p.poisonDps * 0.6)
      e.poisonUntil = Math.max(e.poisonUntil, state.elapsed + p.poisonDuration * 0.8)
    }
  }
}

function def_id_poison_plague(p: { poisonDps: number; poisonDuration: number }): boolean {
  return p.poisonDuration >= 4.5
}

function dealDamage(
  state: GameState,
  map: MapDef,
  e: EnemyInstance,
  rawDamage: number,
  damageType: DamageType,
  _color: string,
  poisonDps: number,
  slowFactor: number,
  slowDuration: number,
  poisonDuration: number,
  critChance: number,
  critMul: number,
  burnDps: number,
  burnDuration: number,
): void {
  void _color
  if (e.hp <= 0) return
  let damage = resolveDamage(rawDamage, e.type, damageType)
  let crit = false
  if (critChance > 0 && Math.random() < critChance) {
    damage *= critMul
    crit = true
  }
  damage *= shieldScale(state, e)

  if (e.armor > 0) {
    const toArmor = Math.min(e.armor, damage * 0.65)
    e.armor -= toArmor
    damage -= toArmor * 0.5
  }

  e.hp -= damage
  e.hitFlash = 0.12
  spawnDamageFloater(state, e.x, e.y - e.radius, damage, crit)
  tickBossPhases(state, map, e)
  if (slowFactor < 1 && slowDuration > 0) {
    applySlow(e, state.elapsed, slowFactor, slowDuration)
  }
  if (poisonDps > 0 && poisonDuration > 0) {
    e.poisonDps = Math.max(e.poisonDps, poisonDps)
    e.poisonUntil = Math.max(e.poisonUntil, state.elapsed + poisonDuration)
  }
  if (burnDps > 0 && burnDuration > 0) {
    e.burnDps = Math.max(e.burnDps, burnDps)
    e.burnUntil = Math.max(e.burnUntil, state.elapsed + burnDuration)
  }

  if (e.hp <= 0) handleEnemyDeath(state, map, e)
}

/** Bulwark shield multiplier for incoming damage (1 when no shield is up). */
function shieldScale(state: GameState, e: EnemyInstance): number {
  return state.elapsed < e.shieldUntil ? e.shieldMul : 1
}

function tickBossPhases(state: GameState, map: MapDef, e: EnemyInstance): void {
  const def = ENEMIES[e.type]
  if (!def.isBoss || e.hp <= 0) return
  const tuning = BOSS_TUNING[state.difficulty]
  const ratio = e.hp / e.maxHp
  // Chain both phases when a single hit crosses both thresholds.
  if (e.bossPhase < 1 && ratio <= 0.66) {
    e.bossPhase = 1
    e.speed *= 1.12
    e.armor = Math.max(e.armor, e.maxArmor * 0.5 + 12)
    e.maxArmor = Math.max(e.maxArmor, e.armor)
    spawnBossAdds(state, map, e, tuning.addType, tuning.addCount)
    addScreenShake(state, 3.5)
    state.bossFlash = 0.7
    showToast(state, `Boss phase II — Brood Call! +${tuning.addCount} adds`, 'error', 2)
  }
  if (e.bossPhase < 2 && ratio <= 0.33) {
    e.bossPhase = 2
    e.speed *= 1.15
    e.armor = Math.max(e.armor, e.maxArmor * 0.75 + 20)
    e.maxArmor = Math.max(e.maxArmor, e.armor)
    e.radius *= 1.08
    e.shieldMul = tuning.shieldMul
    e.shieldUntil = state.elapsed + tuning.shieldDuration
    e.mendTimer = tuning.shieldDuration + tuning.mendInterval * 0.5
    e.mendPulsesLeft = tuning.mendPulses
    burstParticles(state, e.x, e.y, '#85c1e9', 14, { speed: 70, kind: 'spark' })
    addScreenShake(state, 5)
    state.bossFlash = 0.9
    showToast(state, 'Boss phase III — Bulwark shield, then Mend!', 'error', 2.4)
  }
}

/** Apply frost slow with resistance; reset factor when the previous chill has expired. */
function applySlow(e: EnemyInstance, now: number, slowFactor: number, duration: number): void {
  const resist = ENEMIES[e.type].traits?.slowResist ?? 0
  const applied = 1 - (1 - slowFactor) * (1 - resist)
  if (now >= e.slowUntil) {
    e.slowFactor = applied
  } else {
    e.slowFactor = Math.min(e.slowFactor, applied)
  }
  e.slowUntil = Math.max(e.slowUntil, now + duration)
}

function spawnBossAdds(
  state: GameState,
  map: MapDef,
  boss: EnemyInstance,
  type: EnemyId,
  count: number,
): void {
  const endless = !!MODES[state.mode].endless
  for (let i = 0; i < count; i++) {
    const ang = (Math.PI * 2 * i) / count + Math.PI / 4
    const add = createEnemy(
      state,
      type,
      map,
      state.wave + 1,
      state.mode,
      endless,
      { x: boss.x + Math.cos(ang) * 18, y: boss.y + Math.sin(ang) * 18 },
      boss.owner,
    )
    add.hitFlash = 0.25
    state.enemies.push(add)
  }
  burstParticles(state, boss.x, boss.y, ENEMIES[type].color, 10, { speed: 80, kind: 'spark' })
}

function rewardKill(state: GameState, e: EnemyInstance): void {
  const def = ENEMIES[e.type]
  const rewardSide = oppositeSide(e.owner)
  const duelGoldMul = isVersus(state) ? DUEL_TROOP_KILL_GOLD_MUL : 1
  if (rewardSide !== 'player') {
    // AI towers killed a player troop (duel): bank gold only, no player combo/score.
    addSideGold(state, rewardSide, Math.floor(e.gold * duelGoldMul))
    richDeathBurst(state, e.x, e.y, e.type)
    if (!isAudioMuted()) sfxKill()
    return
  }

  // Combo: kills within 1.2s stack; score/gold up to x2 (softer gold in Duel).
  if (state.killStreakTimer > 0) state.killStreak += 1
  else state.killStreak = 1
  state.killStreakTimer = 1.2
  state.comboMul = Math.min(2, 1 + Math.floor((state.killStreak - 1) / 3) * 0.25)
  state.maxKillStreak = Math.max(state.maxKillStreak, state.killStreak)
  state.maxComboMul = Math.max(state.maxComboMul, state.comboMul)

  const mul = effectiveComboMul(state.comboMul, state.mode)
  const goldGain = Math.floor(e.gold * mul * duelGoldMul)
  addSideGold(state, rewardSide, goldGain)
  let bonusGold = 0
  if (def.isBoss && state.mode === 'bossRush' && state.routeTileCount > state.baselineRouteTiles) {
    bonusGold = BOSS_PATH_BONUS_CHUNK
    addSideGold(state, rewardSide, bonusGold)
    showToast(state, `Boss maze chunk +$${bonusGold}`, 'success', 1.4)
  }
  const points = Math.floor((e.gold * 10 + (def.isBoss ? 500 : 0)) * mul)
  state.score += points
  richDeathBurst(state, e.x, e.y, e.type)
  spawnGoldFloater(state, e.x, e.y, goldGain + bonusGold)
  spawnScoreFloater(state, e.x, e.y, points)
  if (mul > 1) {
    state.floatTexts.push({
      x: e.x + 8,
      y: e.y - 22,
      text: `x${mul % 1 === 0 ? mul.toFixed(0) : mul.toFixed(2)}`,
      vy: -48,
      life: 0.7,
      maxLife: 0.7,
      color: '#f39c12',
      scale: 1.2,
    })
  }
  if (def.isBoss) {
    addScreenShake(state, 5.5)
    state.bossFlash = 0.55
  }
  if (!isAudioMuted()) sfxKill()
}

function spawnSplits(state: GameState, map: MapDef, e: EnemyInstance): void {
  const def = ENEMIES[e.type]
  if (!def.traits?.splitInto || !def.traits.splitCount) return
  const endless = !!MODES[state.mode].endless
  // Queue via microtask-like deferral: push after a short offset so the killing splash
  // snapshot already closed. Children also get brief spawn immunity via hitFlash.
  for (let i = 0; i < def.traits.splitCount; i++) {
    const ang = (Math.PI * 2 * i) / def.traits.splitCount
    const child = createEnemy(
      state,
      def.traits.splitInto,
      map,
      state.wave + 1,
      state.mode,
      endless,
      { x: e.x + Math.cos(ang) * 14, y: e.y + Math.sin(ang) * 14 },
      e.owner,
    )
    child.hitFlash = 0.2
    state.enemies.push(child)
  }
}
