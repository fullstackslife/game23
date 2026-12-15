import { ENEMIES, scaledEnemy } from '../content/enemies'
import { TOWERS } from '../content/towers'
import { assignEnemyWaypoints, towerBlockSet } from '../systems/pathfind'
import type {
  EnemyId,
  EnemyInstance,
  GameState,
  MapDef,
  Particle,
  ProjectileInstance,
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
): TowerInstance {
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
): EnemyInstance {
  const def = scaledEnemy(ENEMIES[type], wave, mode, endless)
  const path = state.routePath
  const armor = def.traits?.armor ?? 0
  const x = at?.x ?? path[0]?.x ?? 0
  const y = at?.y ?? path[0]?.y ?? 0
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
    gold: def.gold,
    radius: def.radius,
    hitFlash: 0,
    armor,
    maxArmor: armor,
    poisonUntil: 0,
    poisonDps: 0,
    healCooldown: 0,
  }
  assignEnemyWaypoints(enemy, map, towerBlockSet(state))
  return enemy
}

export function createProjectile(
  state: GameState,
  from: TowerInstance,
  target: EnemyInstance,
  damage: number,
  splashRadius: number,
  slowFactor: number,
  slowDuration: number,
  speed: number,
  extras?: {
    poisonDps?: number
    poisonDuration?: number
    pierce?: boolean
    clusterRadius?: number
    critChance?: number
    critMul?: number
  },
): ProjectileInstance {
  const def = TOWERS[from.type]
  const dx = target.x - from.x
  const dy = target.y - from.y
  const len = Math.hypot(dx, dy) || 1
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
    pierce: extras?.pierce ?? false,
    piercedIds: [],
    clusterRadius: extras?.clusterRadius ?? 0,
    critChance: extras?.critChance ?? 0,
    critMul: extras?.critMul ?? 2,
    targetId: target.id,
    sourceTower: from.type,
    color: def.color,
    alive: true,
  }
}

export function burstParticles(
  state: GameState,
  x: number,
  y: number,
  color: string,
  count = 8,
): void {
  for (let i = 0; i < count; i++) {
    const a = (Math.PI * 2 * i) / count + Math.random() * 0.4
    const sp = 40 + Math.random() * 80
    const p: Particle = {
      x,
      y,
      vx: Math.cos(a) * sp,
      vy: Math.sin(a) * sp,
      life: 0.35 + Math.random() * 0.25,
      maxLife: 0.6,
      color,
      size: 2 + Math.random() * 3,
    }
    p.maxLife = p.life
    state.particles.push(p)
  }
}