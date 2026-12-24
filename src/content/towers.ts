import type { TowerDef, TowerId, TowerPathDef, UpgradePath } from '../core/types'

const defaultPath = (label: string, desc: string, patch: Partial<TowerPathDef>): TowerPathDef => ({
  label,
  description: desc,
  damageMul: 1,
  fireRateMul: 1,
  rangeMul: 1,
  splashRadiusMul: 1,
  slowFactorMul: 1,
  slowDurationMul: 1,
  level3DamageMul: 1.25,
  level3FireRateMul: 1.15,
  ...patch,
})

export const TOWERS: Record<TowerId, TowerDef> = {
  basic: {
    id: 'basic',
    name: 'Basic',
    kind: 'projectile',
    cost: 22,
    range: 120,
    damage: 12,
    fireRate: 1.1,
    projectileSpeed: 320,
    splashRadius: 0,
    slowFactor: 1,
    slowDuration: 0,
    color: '#5b8def',
    accentColor: '#3d6fd4',
    upgradeCost: 18,
    damageType: 'bullet',
    pathA: defaultPath('Rapid', 'Fast fire, lighter hits', { fireRateMul: 1.55, damageMul: 0.88 }),
    pathB: defaultPath('Heavy', 'Big bolts', { damageMul: 1.55, fireRateMul: 0.72 }),
  },
  sniper: {
    id: 'sniper',
    name: 'Sniper',
    kind: 'projectile',
    cost: 108,
    range: 220,
    damage: 40,
    fireRate: 0.55,
    projectileSpeed: 520,
    splashRadius: 0,
    slowFactor: 1,
    slowDuration: 0,
    color: '#9b59b6',
    accentColor: '#7d3c98',
    upgradeCost: 82,
    damageType: 'bullet',
    pathA: defaultPath('Pierce', 'Shots pass through', { pierce: true, damageMul: 0.9, fireRateMul: 1.1 }),
    pathB: defaultPath('Crit', 'Lucky headshots', { critChance: 0.32, critMul: 2.6, damageMul: 1.05 }),
  },
  splash: {
    id: 'splash',
    name: 'Splash',
    kind: 'projectile',
    cost: 128,
    range: 110,
    damage: 18,
    fireRate: 0.75,
    projectileSpeed: 260,
    splashRadius: 48,
    slowFactor: 1,
    slowDuration: 0,
    color: '#e67e22',
    accentColor: '#d35400',
    upgradeCost: 95,
    damageType: 'explosive',
    pathA: defaultPath('Blast', 'Wider boom', { splashRadiusMul: 1.45, damageMul: 1.1 }),
    pathB: defaultPath('Cluster', 'Mini splashes', { clusterRadius: 36, damageMul: 0.95, fireRateMul: 1.2 }),
  },
  slow: {
    id: 'slow',
    name: 'Slow',
    kind: 'projectile',
    cost: 36,
    range: 130,
    damage: 4,
    fireRate: 1.4,
    projectileSpeed: 280,
    splashRadius: 0,
    slowFactor: 0.45,
    slowDuration: 1.6,
    color: '#1abc9c',
    accentColor: '#16a085',
    upgradeCost: 28,
    damageType: 'frost',
    pathA: defaultPath('Freeze', 'Longer chill', { slowDurationMul: 1.7, slowFactorMul: 0.85 }),
    pathB: defaultPath('Deep Chill', 'Aura slow', { slowFactorMul: 0.55, damageMul: 0.6, rangeMul: 0.9 }),
  },
  laser: {
    id: 'laser',
    name: 'Laser',
    kind: 'laser',
    cost: 150,
    range: 150,
    damage: 22,
    fireRate: 2.8,
    projectileSpeed: 0,
    splashRadius: 0,
    slowFactor: 1,
    slowDuration: 0,
    color: '#ff6b6b',
    accentColor: '#ee5a5a',
    upgradeCost: 110,
    damageType: 'energy',
    pathA: defaultPath('Cut', 'Narrow beam DPS', { fireRateMul: 1.35, damageMul: 1.2, beamWidth: 3 }),
    pathB: defaultPath('Sweep', 'Wide meltdown', { beamWidth: 14, damageMul: 0.75, rangeMul: 1.12 }),
  },
  poison: {
    id: 'poison',
    name: 'Poison',
    kind: 'projectile',
    cost: 92,
    range: 125,
    damage: 6,
    fireRate: 1.2,
    projectileSpeed: 300,
    splashRadius: 0,
    slowFactor: 1,
    slowDuration: 0,
    color: '#8e44ad',
    accentColor: '#6c3483',
    upgradeCost: 65,
    damageType: 'toxin',
    pathA: defaultPath('Toxin', 'Stronger DoT', {
      poisonDps: 10,
      poisonDuration: 3.5,
      damageMul: 0.85,
    }),
    pathB: defaultPath('Plague', 'Spreading rot', {
      poisonDps: 6,
      poisonDuration: 5,
      splashRadiusMul: 0,
      damageMul: 1,
      fireRateMul: 1.15,
    }),
  },
  multishot: {
    id: 'multishot',
    name: 'Volley',
    kind: 'projectile',
    cost: 118,
    range: 115,
    damage: 9,
    fireRate: 0.95,
    projectileSpeed: 340,
    splashRadius: 0,
    slowFactor: 1,
    slowDuration: 0,
    color: '#f39c12',
    accentColor: '#e67e22',
    upgradeCost: 88,
    damageType: 'bullet',
    pathA: defaultPath('Triple', '3 targets', { shots: 3, damageMul: 0.92 }),
    pathB: defaultPath('Barrage', '5 weak shots', { shots: 5, damageMul: 0.65, fireRateMul: 1.25 }),
  },
  support: {
    id: 'support',
    name: 'Support',
    kind: 'support',
    cost: 48,
    range: 95,
    damage: 0,
    fireRate: 0,
    projectileSpeed: 0,
    splashRadius: 0,
    slowFactor: 1,
    slowDuration: 0,
    color: '#3498db',
    accentColor: '#2980b9',
    upgradeCost: 38,
    damageType: 'energy',
    pathA: defaultPath('War Cry', '+damage aura', { buffRadius: 100, buffDamageMul: 1.35 }),
    pathB: defaultPath('Overclock', '+speed aura', {
      buffRadius: 90,
      buffDamageMul: 1.15,
      fireRateMul: 1.4,
      level3FireRateMul: 1.25,
    }),
  },
  flame: {
    id: 'flame',
    name: 'Flame',
    kind: 'projectile',
    cost: 95,
    range: 105,
    damage: 14,
    fireRate: 1.35,
    projectileSpeed: 240,
    splashRadius: 28,
    slowFactor: 1,
    slowDuration: 0,
    color: '#e74c3c',
    accentColor: '#c0392b',
    upgradeCost: 72,
    damageType: 'fire',
    targeting: 'ground',
    pathA: defaultPath('Napalm', 'Stronger burn DoT', { damageMul: 1.05, fireRateMul: 1.1 }),
    pathB: defaultPath('Inferno', 'Wider fireball', {
      splashRadiusMul: 1.55,
      damageMul: 1.15,
      fireRateMul: 0.9,
    }),
  },
  bomb: {
    id: 'bomb',
    name: 'Bomb',
    kind: 'projectile',
    cost: 145,
    range: 125,
    damage: 32,
    fireRate: 0.48,
    projectileSpeed: 210,
    splashRadius: 62,
    slowFactor: 1,
    slowDuration: 0,
    color: '#b9770e',
    accentColor: '#7e5103',
    upgradeCost: 108,
    damageType: 'explosive',
    pathA: defaultPath('Payload', 'Huge crater', { splashRadiusMul: 1.5, damageMul: 1.25, fireRateMul: 0.85 }),
    pathB: defaultPath('Salvo', 'Faster bombs', { fireRateMul: 1.45, damageMul: 0.82, splashRadiusMul: 0.9 }),
  },
  flak: {
    id: 'flak',
    name: 'Flak',
    kind: 'projectile',
    cost: 112,
    range: 165,
    damage: 16,
    fireRate: 1.15,
    projectileSpeed: 380,
    splashRadius: 22,
    slowFactor: 1,
    slowDuration: 0,
    color: '#48c9b0',
    accentColor: '#148f77',
    upgradeCost: 84,
    damageType: 'flak',
    targeting: 'air',
    pathA: defaultPath('Burst', 'Shrapnel cloud', { splashRadiusMul: 1.6, damageMul: 1.05, shots: 2 }),
    pathB: defaultPath('Interceptor', 'Hard hits', { damageMul: 1.55, fireRateMul: 0.85, rangeMul: 1.12 }),
  },
}

export const TOWER_ORDER: TowerId[] = [
  'basic',
  'slow',
  'splash',
  'sniper',
  'flame',
  'flak',
  'poison',
  'multishot',
  'bomb',
  'support',
  'laser',
]

export interface ResolvedTowerStats {
  damage: number
  range: number
  fireRate: number
  splashRadius: number
  slowFactor: number
  slowDuration: number
  pierce: boolean
  critChance: number
  critMul: number
  clusterRadius: number
  poisonDps: number
  poisonDuration: number
  burnDps: number
  burnDuration: number
  shots: number
  buffRadius: number
  buffDamageMul: number
  buffFireRateMul: number
  beamWidth: number
  upgradeCost: number
  sellValue: number
  pathLabel: string | null
  isAuraSlow: boolean
}

function pathFor(def: TowerDef, path: UpgradePath | null): TowerPathDef | null {
  if (!path) return null
  return path === 'a' ? def.pathA : def.pathB
}

export function towerStats(def: TowerDef, level: number, upgradePath: UpgradePath | null = null): ResolvedTowerStats {
  const path = level >= 2 ? pathFor(def, upgradePath) : null
  const l3 = level >= 3 && path

  let damage = def.damage
  let fireRate = def.fireRate
  let range = def.range
  let splashRadius = def.splashRadius
  let slowFactor = def.slowFactor
  let slowDuration = def.slowDuration

  if (path) {
    damage *= path.damageMul
    fireRate *= path.fireRateMul
    range *= path.rangeMul
    splashRadius *= path.splashRadiusMul
    slowFactor *= path.slowFactorMul
    slowDuration *= path.slowDurationMul
    if (l3) {
      damage *= path.level3DamageMul
      fireRate *= path.level3FireRateMul
    }
  } else if (level > 1) {
    const mul = 1 + (level - 1) * 0.15
    damage *= mul
    fireRate *= 1 + (level - 1) * 0.08
    range *= 1 + (level - 1) * 0.05
  }

  const upgradeBase = def.upgradeCost
  const upgradeCost =
    level >= 3
      ? 0
      : level === 1
        ? upgradeBase
        : Math.floor(upgradeBase * 1.4)

  const upgradesPaid = level > 1 ? (level === 2 ? upgradeBase : upgradeBase + Math.floor(upgradeBase * 1.4)) : 0

  const isFlameNapalm = def.id === 'flame' && upgradePath === 'a' && level >= 2
  const flameBurnDps = def.id === 'flame' ? (isFlameNapalm ? 9 : 3.5) : 0
  const flameBurnDur = def.id === 'flame' ? (isFlameNapalm ? 3.8 : 2.2) : 0

  return {
    damage,
    range,
    fireRate,
    splashRadius,
    slowFactor,
    slowDuration,
    pierce: !!path?.pierce,
    critChance: path?.critChance ?? 0,
    critMul: path?.critMul ?? 2,
    clusterRadius: path?.clusterRadius ?? 0,
    poisonDps: path?.poisonDps ?? (def.id === 'poison' ? 4 : 0),
    poisonDuration: path?.poisonDuration ?? (def.id === 'poison' ? 2.5 : 0),
    burnDps: flameBurnDps,
    burnDuration: flameBurnDur,
    shots: path?.shots ?? (def.id === 'multishot' ? 2 : def.id === 'flak' && upgradePath === 'a' && level >= 2 ? 2 : 1),
    buffRadius: path?.buffRadius ?? (def.kind === 'support' ? 85 : 0),
    buffDamageMul: (() => {
      let mul = path?.buffDamageMul ?? (def.kind === 'support' ? 1.2 : 1)
      if (l3 && path?.buffDamageMul) mul *= path.level3DamageMul
      return mul
    })(),
    buffFireRateMul: (() => {
      if (def.kind !== 'support') return 1
      let mul =
        path?.fireRateMul && path.label === 'Overclock'
          ? path.fireRateMul
          : path?.label === 'War Cry'
            ? 1
            : 1
      if (l3 && path?.label === 'Overclock') mul *= path.level3FireRateMul
      return mul
    })(),
    beamWidth: path?.beamWidth ?? (def.kind === 'laser' ? 5 : 0),
    upgradeCost,
    sellValue: Math.floor(def.cost * 0.65 + upgradesPaid * 0.5),
    pathLabel: path?.label ?? null,
    isAuraSlow: def.id === 'slow' && upgradePath === 'b' && level >= 2,
  }
}

export function needsPathChoice(level: number): boolean {
  return level === 1
}

/** Per-target damage per second (laser is continuous; support deals none). */
export function towerDps(stats: Pick<ResolvedTowerStats, 'damage' | 'fireRate' | 'shots'>): number {
  return Math.max(0, stats.damage) * Math.max(0, stats.fireRate) * Math.max(1, stats.shots)
}

export function formatDps(n: number): string {
  const rounded = Math.round(n * 10) / 10
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1)
}

function auraLabel(stats: ResolvedTowerStats, compact: boolean): string {
  const dmg = Math.round((stats.buffDamageMul - 1) * 100)
  const rate = Math.round((stats.buffFireRateMul - 1) * 100)
  const parts = [compact ? `+${dmg}% dmg` : `+${dmg}% damage`]
  if (rate > 0) parts.push(compact ? `+${rate}% rate` : `+${rate}% fire rate`)
  if (compact) return `${parts.join('/')} R${Math.round(stats.buffRadius)}`
  return `${parts.join(', ')} · radius ${Math.round(stats.buffRadius)}`
}

export interface TowerPathPreview {
  /** Level 2 exact stat change, e.g. "DPS 13.2 → 18.1 · Range 120 → 120". */
  level2Line: string
  /** Path-defining changes that DPS/range do not show (slow, burn, splash, crit, ...). */
  level2Note: string
  /** Level 3 exact totals on the chosen path. */
  level3Line: string
}

function specialPathNote(
  def: TowerDef,
  s1: ResolvedTowerStats,
  s2: ResolvedTowerStats,
): string {
  const parts: string[] = []
  const changed = (a: number, b: number) => Math.abs(a - b) > 1e-6
  if (s1.slowFactor < 1 && s2.slowFactor < 1) {
    if (changed(s1.slowFactor, s2.slowFactor)) {
      parts.push(`Slow ${Math.round(s1.slowFactor * 100)}% → ${Math.round(s2.slowFactor * 100)}%`)
    }
    if (changed(s1.slowDuration, s2.slowDuration)) {
      parts.push(`${formatDps(s1.slowDuration)}s → ${formatDps(s2.slowDuration)}s`)
    }
  }
  if (def.id === 'flame') {
    if (changed(s1.burnDps, s2.burnDps)) {
      parts.push(`Burn ${formatDps(s1.burnDps)} → ${formatDps(s2.burnDps)}/s`)
    }
    if (changed(s1.burnDuration, s2.burnDuration)) {
      parts.push(`${formatDps(s1.burnDuration)}s → ${formatDps(s2.burnDuration)}s`)
    }
  }
  if (def.id === 'poison') {
    if (changed(s1.poisonDps, s2.poisonDps)) {
      parts.push(`Poison ${formatDps(s1.poisonDps)} → ${formatDps(s2.poisonDps)}/s`)
    }
    if (changed(s1.poisonDuration, s2.poisonDuration)) {
      parts.push(`${formatDps(s1.poisonDuration)}s → ${formatDps(s2.poisonDuration)}s`)
    }
  }
  if (def.splashRadius > 0 && changed(s1.splashRadius, s2.splashRadius)) {
    parts.push(`Splash ${Math.round(s1.splashRadius)} → ${Math.round(s2.splashRadius)}`)
  }
  if (s2.clusterRadius > 0 && s1.clusterRadius === 0) {
    parts.push(`Cluster ${Math.round(s2.clusterRadius)}`)
  }
  if (s2.shots !== s1.shots) parts.push(`Shots ${s1.shots} → ${s2.shots}`)
  if (s2.pierce && !s1.pierce) parts.push('Pierces enemies')
  if (s2.critChance > 0) parts.push(`Crit ${Math.round(s2.critChance * 100)}% ×${formatDps(s2.critMul)}`)
  return parts.join(' · ')
}

/** Exact numbers shown in the upgrade-path picker, derived from the same stats combat uses. */
export function towerPathPreview(def: TowerDef, path: UpgradePath): TowerPathPreview {
  const s1 = towerStats(def, 1, null)
  const s2 = towerStats(def, 2, path)
  const s3 = towerStats(def, 3, path)
  if (def.kind === 'support') {
    return {
      level2Line: `${auraLabel(s1, true)} → ${auraLabel(s2, true)}`,
      level2Note: '',
      level3Line: `Level 3: ${auraLabel(s3, true)}`,
    }
  }
  return {
    level2Line: `DPS ${formatDps(towerDps(s1))} → ${formatDps(towerDps(s2))} · Range ${Math.round(s1.range)} → ${Math.round(s2.range)}`,
    level2Note: specialPathNote(def, s1, s2),
    level3Line: `Level 3: DPS ${formatDps(towerDps(s3))} · Range ${Math.round(s3.range)}`,
  }
}

/** Aura description for shop / selected-tower info text. */
export function towerAuraSummary(stats: ResolvedTowerStats, compact = false): string {
  return auraLabel(stats, compact)
}

export function damageTypeLabel(id: TowerId): string {
  return TOWERS[id].damageType
}

/** Structural hit points for Duel siege / tower fire. Scales with cost and level. */
export function towerMaxHp(def: TowerDef, level: number): number {
  const upgradePad = (level - 1) * (def.upgradeCost * 0.5 + 24)
  // Lean enough that mid-lane tower wars resolve before both halves brick solid.
  return Math.max(52, Math.round(def.cost * 2.15 + 36 + upgradePad))
}
