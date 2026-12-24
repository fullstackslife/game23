import { CTF_TROOP_HP_MUL, CTF_TROOP_SPEED_MUL } from '../content/ctf'
import { DIFFICULTIES } from '../content/difficulty'
import { ENEMIES, scaledEnemy } from '../content/enemies'
import { acquireParticle } from '../systems/particles'
import { getSettings } from '../ui/settings'
import { TOWERS, towerMaxHp } from '../content/towers'
import { assignEnemyWaypoints, towerBlockSet } from '../systems/pathfind'
import type {
  EnemyId,
  EnemyInstance,
  GameState,
  MapDef,
  Particle,
  ProjectileInstance,
  SideId,
  TowerId,
  TowerInstance,
} from '../core/types'

export function nextId(state: GameState): number {
  const id = state.nextEntityId
  state.nextEntityId += 1
  return id
}

export function createTower(
  state: GameState,
  type: TowerId,
  col: number,
  row: number,
  map: MapDef,
  owner: SideId = 'player',
): TowerInstance {
  const def = TOWERS[type]
  const hp = towerMaxHp(def, 1)
  return {
    id: nextId(state),
    type,
    col,
    row,
    x: col * map.tileSize + map.tileSize / 2,
    y: row * map.tileSize + map.tileSize / 2,
    level: 1,
    upgradePath: null,
    cooldown: 0,
    laserTargetId: null,
    laserTargetTowerId: null,
    muzzleFlash: 0,
    hitFlash: 0,
    hp,
    maxHp: hp,
    owner,
    engaged: false,
    priority: 'first',
  }
}

export function createEnemy(
  state: GameState,
  type: EnemyId,
  map: MapDef,
  wave: number,
  mode: GameState['mode'],
  endless: boolean,
  at?: { x: number; y: number },
  owner: SideId = 'ai',
): EnemyInstance {
  const diff = DIFFICULTIES[state.difficulty]
  const ctf = mode === 'ctf'
  const def = scaledEnemy(ENEMIES[type], wave, mode, endless, {
    hpMul: diff.hpMul * (ctf ? CTF_TROOP_HP_MUL : 1),
    goldMul: diff.goldRewardMul,
    speedMul: diff.speedMul * (ctf ? CTF_TROOP_SPEED_MUL : 1),
  })
  const path = state.routePath
  // Armor scales with wave so late Armored/Tank stay relevant vs flat mitigation.
  const baseArmor = def.traits?.armor ?? 0
  const armor =
    baseArmor > 0
      ? Math.round(baseArmor * (1 + Math.max(0, wave - 1) * 0.12))
      : 0
  // PvE waves default to AI-owned attackers. Versus modes pass an explicit spawn + owner.
  const x = at?.x ?? path[0]?.x ?? 0
  const y = at?.y ?? path[0]?.y ?? 0
  const versus = mode === 'duel' || mode === 'ctf'
  const enemy: EnemyInstance = {
    id: nextId(state),
    type,
    x,
    y,
    hp: def.hp,
    maxHp: def.hp,
    speed: def.speed,
    pathIndex: 0,
    waypoints: [],
    slowUntil: 0,
    slowFactor: 1,
    siegeUntil: 0,
    gold: def.gold,
    radius: def.radius,
    hitFlash: 0,
    armor,
    maxArmor: armor,
    poisonUntil: 0,
    poisonDps: 0,
    burnUntil: 0,
    burnDps: 0,
    healCooldown: 0,
    bossPhase: 0,
    shieldMul: 1,
    shieldUntil: 0,
    mendTimer: 0,
    mendPulsesLeft: 0,
    owner,
    carryingFlag: false,
  }
  assignEnemyWaypoints(enemy, map, towerBlockSet(state), versus)
  return enemy
}

export function createProjectile(
  state: GameState,
  from: TowerInstance,
  target: { id: number; x: number; y: number },
  damage: number,
  splashRadius: number,
  slowFactor: number,
  slowDuration: number,
  speed: number,
  extras?: {
    poisonDps?: number
    poisonDuration?: number
    burnDps?: number
    burnDuration?: number
    pierce?: boolean
    clusterRadius?: number
    critChance?: number
    critMul?: number
    /** When true, homes on an enemy tower instead of a troop. */
    targetIsTower?: boolean
  },
): ProjectileInstance {
  const def = TOWERS[from.type]
  const dx = target.x - from.x
  const dy = target.y - from.y
  const len = Math.hypot(dx, dy) || 1
  const toTower = !!extras?.targetIsTower
  return {
    id: nextId(state),
    x: from.x,
    y: from.y,
    vx: (dx / len) * speed,
    vy: (dy / len) * speed,
    damage,
    splashRadius,
    slowFactor,
    slowDuration,
    poisonDps: extras?.poisonDps ?? 0,
    poisonDuration: extras?.poisonDuration ?? 0,
    burnDps: extras?.burnDps ?? 0,
    burnDuration: extras?.burnDuration ?? 0,
    pierce: toTower ? false : (extras?.pierce ?? false),
    piercedIds: [],
    clusterRadius: extras?.clusterRadius ?? 0,
    critChance: extras?.critChance ?? 0,
    critMul: extras?.critMul ?? 2,
    damageType: def.damageType,
    targetId: toTower ? null : target.id,
    targetTowerId: toTower ? target.id : null,
    sourceTower: from.type,
    color: def.color,
    alive: true,
    owner: from.owner,
  }
}

export function burstParticles(
  state: GameState,
  x: number,
  y: number,
  color: string,
  count = 8,
  opts?: { speed?: number; kind?: Particle['kind'] },
): void {
  const density = getSettings().particleDensity
  if (density === 'off') return
  const scale = density === 'low' ? 0.45 : 1
  const n = Math.max(1, Math.round(count * scale))
  const baseSp = opts?.speed ?? 40 + Math.random() * 40
  const kind = opts?.kind ?? 'spark'
  for (let i = 0; i < n; i++) {
    const a = (Math.PI * 2 * i) / n + Math.random() * 0.5
    const sp = baseSp + Math.random() * (baseSp * 0.5)
    const p = acquireParticle()
    p.x = x
    p.y = y
    p.vx = Math.cos(a) * sp
    p.vy = Math.sin(a) * sp
    p.life = kind === 'smoke' ? 0.45 + Math.random() * 0.35 : 0.35 + Math.random() * 0.25
    p.maxLife = p.life
    p.color =
      kind === 'smoke' && color.startsWith('rgba') ? color.replace(/[\d.]+\)$/, '0.55)') : color
    p.size = kind === 'smoke' ? 3 + Math.random() * 4 : 2 + Math.random() * 3
    p.kind = kind
    state.particles.push(p)
  }
}