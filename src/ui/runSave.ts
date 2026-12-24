import { DIFFICULTY_ORDER } from '../content/difficulty'
import { ENEMIES } from '../content/enemies'
import { MAPS, tileAt } from '../content/maps'
import { MODE_ORDER } from '../content/modes'
import { TOWERS } from '../content/towers'
import { CTF_CAPTURES_TO_WIN } from '../content/ctf'
import type {
  DailyRunMeta,
  DifficultyId,
  EnemyId,
  EnemyInstance,
  FlagState,
  GameState,
  MapDef,
  ModeId,
  SideId,
  TargetPriority,
  TowerId,
  TowerInstance,
} from '../core/types'
import { assignEnemyWaypoints, recomputeRoute, towerBlockSet } from '../systems/pathfind'
import { createInitialState } from '../systems/waves'
import { isDateKey, sanitizeDailyMeta } from './daily'

export const SAVE_KEY = 'game23-saved-run-v1'
export const SAVE_VERSION = 1

export interface SavedRun {
  version: number
  savedAt: number
  state: GameState
}

export interface SavedRunSummary {
  mode: ModeId
  difficulty: DifficultyId
  mapId: string
  /** Current/near wave index (0-based); display uses wave + 1. */
  wave: number
  score: number
  waveActive: boolean
  savedAt: number
  daily?: DailyRunMeta
}

export interface RestoredRun {
  state: GameState
  map: MapDef
  daily?: DailyRunMeta
}

const PRIORITIES: readonly TargetPriority[] = ['first', 'last', 'strongest', 'closest', 'air']

/** Own-property check so prototype keys such as "constructor" can never pass as content IDs. */
function hasOwn(obj: object, key: PropertyKey): boolean {
  return Object.prototype.hasOwnProperty.call(obj, key)
}

function finite(v: unknown, fallback: number, min = -Infinity, max = Infinity): number {
  if (typeof v !== 'number' || !Number.isFinite(v)) return fallback
  return Math.min(max, Math.max(min, v))
}

function isObj(v: unknown): v is Record<string, unknown> {
  return !!v && typeof v === 'object' && !Array.isArray(v)
}

function sanitizeTowers(raw: unknown, map: MapDef, nextIdRef: { value: number }): TowerInstance[] {
  if (!Array.isArray(raw)) return []
  const out: TowerInstance[] = []
  const usedCells = new Set<string>()
  const usedIds = new Set<number>()
  for (const item of raw) {
    if (!isObj(item)) continue
    const type = item.type as TowerId
    if (typeof type !== 'string' || !hasOwn(TOWERS, type)) continue
    const col = item.col
    const row = item.row
    if (typeof col !== 'number' || typeof row !== 'number' || !Number.isInteger(col) || !Number.isInteger(row)) continue
    if (col < 0 || row < 0 || col >= map.cols || row >= map.rows) continue
    if (tileAt(map, col, row) !== 'build') continue
    const cell = `${col},${row}`
    if (usedCells.has(cell)) continue
    usedCells.add(cell)
    const level = Math.round(finite(item.level, 1, 1, 3))
    const upgradePath = item.upgradePath === 'a' || item.upgradePath === 'b' ? item.upgradePath : null
    const owner: SideId = item.owner === 'ai' ? 'ai' : 'player'
    let id = finite(item.id, 0, 0, 1e9)
    id = Math.floor(id)
    if (!Number.isFinite(id) || id <= 0 || usedIds.has(id)) {
      id = Math.max(nextIdRef.value, ...usedIds, 0) + 1
    }
    usedIds.add(id)
    const maxHp = finite(item.maxHp, 100, 1, 1e7)
    const hp = finite(item.hp, maxHp, 1, maxHp)
    const priority = PRIORITIES.includes(item.priority as TargetPriority)
      ? (item.priority as TargetPriority)
      : 'first'
    out.push({
      id,
      type,
      col,
      row,
      x: col * map.tileSize + map.tileSize / 2,
      y: row * map.tileSize + map.tileSize / 2,
      level,
      upgradePath,
      cooldown: finite(item.cooldown, 0, 0, 60),
      laserTargetId: typeof item.laserTargetId === 'number' ? item.laserTargetId : null,
      laserTargetTowerId: typeof item.laserTargetTowerId === 'number' ? item.laserTargetTowerId : null,
      muzzleFlash: 0,
      hitFlash: 0,
      hp,
      maxHp,
      owner,
      engaged: item.engaged === true,
      priority,
    })
  }
  const maxId = out.reduce((m, t) => Math.max(m, t.id), 0)
  nextIdRef.value = Math.max(nextIdRef.value, maxId + 1)
  return out
}

function sanitizeEnemies(raw: unknown, state: GameState, map: MapDef, nextIdRef: { value: number }): EnemyInstance[] {
  if (!Array.isArray(raw)) return []
  const out: EnemyInstance[] = []
  const usedIds = new Set<number>()
  const versus = state.mode === 'duel' || state.mode === 'ctf'
  const blocked = towerBlockSet(state)
  for (const item of raw) {
    if (!isObj(item)) continue
    const type = item.type as EnemyId
    if (typeof type !== 'string' || !hasOwn(ENEMIES, type)) continue
    const x = finite(item.x, NaN, 0, map.cols * map.tileSize)
    const y = finite(item.y, NaN, 0, map.rows * map.tileSize)
    if (!Number.isFinite(x) || !Number.isFinite(y)) continue
    const maxHp = finite(item.maxHp, NaN, 1, 1e9)
    const hp = finite(item.hp, NaN, 0.01, maxHp)
    if (!Number.isFinite(maxHp) || !Number.isFinite(hp)) continue
    const def = ENEMIES[type]
    let id = Math.floor(finite(item.id, 0, 0, 1e9))
    if (id <= 0 || usedIds.has(id)) id = Math.max(nextIdRef.value, ...usedIds, 0) + 1
    usedIds.add(id)
    const owner: SideId = item.owner === 'player' ? 'player' : 'ai'
    const bossPhase = item.bossPhase === 1 || item.bossPhase === 2 ? item.bossPhase : 0
    const enemy: EnemyInstance = {
      id,
      type,
      x,
      y,
      hp,
      maxHp,
      speed: finite(item.speed, def.speed, 0, 5000),
      pathIndex: 0,
      waypoints: [],
      slowUntil: finite(item.slowUntil, 0, 0, 1e9),
      slowFactor: finite(item.slowFactor, 1, 0.05, 1),
      siegeUntil: finite(item.siegeUntil, 0, 0, 1e9),
      gold: finite(item.gold, 0, 0, 1e6),
      radius: finite(item.radius, def.radius, 1, 200),
      hitFlash: 0,
      armor: finite(item.armor, 0, 0, 1e6),
      maxArmor: finite(item.maxArmor, 0, 0, 1e6),
      poisonUntil: finite(item.poisonUntil, 0, 0, 1e9),
      poisonDps: finite(item.poisonDps, 0, 0, 1e6),
      burnUntil: finite(item.burnUntil, 0, 0, 1e9),
      burnDps: finite(item.burnDps, 0, 0, 1e6),
      healCooldown: finite(item.healCooldown, 0, 0, 1e6),
      bossPhase,
      shieldMul: finite(item.shieldMul, 1, 0, 10),
      shieldUntil: finite(item.shieldUntil, 0, 0, 1e9),
      mendTimer: finite(item.mendTimer, 0, 0, 1e6),
      mendPulsesLeft: finite(item.mendPulsesLeft, 0, 0, 99),
      owner,
      carryingFlag: item.carryingFlag === true,
    }
    // Rebuild waypoints from the current maze instead of trusting saved routes.
    assignEnemyWaypoints(enemy, map, blocked, versus)
    out.push(enemy)
  }
  const maxId = out.reduce((m, e) => Math.max(m, e.id), 0)
  nextIdRef.value = Math.max(nextIdRef.value, maxId + 1)
  return out
}

function sanitizeFlags(raw: unknown, map: MapDef, enemies: EnemyInstance[]): FlagState[] | null {
  if (!Array.isArray(raw) || raw.length !== 2) return null
  const w = map.cols * map.tileSize
  const h = map.rows * map.tileSize
  const out: FlagState[] = []
  const homes = new Set<SideId>()
  for (const item of raw) {
    if (!isObj(item)) return null
    const home = item.home
    if (home !== 'player' && home !== 'ai') return null
    if (homes.has(home)) return null
    homes.add(home)
    const status = item.status
    if (status !== 'home' && status !== 'carried' && status !== 'dropped') return null
    const x = finite(item.x, NaN, 0, w)
    const y = finite(item.y, NaN, 0, h)
    if (!Number.isFinite(x) || !Number.isFinite(y)) return null
    const carrierId = typeof item.carrierId === 'number' && Number.isFinite(item.carrierId) ? item.carrierId : null
    if (status === 'carried') {
      const carrier = enemies.find((e) => e.id === carrierId)
      if (!carrier || !carrier.carryingFlag) return null
    }
    out.push({
      home,
      status,
      carrierId: status === 'carried' ? carrierId : null,
      x,
      y,
      returnTimer: finite(item.returnTimer, 0, 0, 60),
    })
  }
  if (!homes.has('player') || !homes.has('ai')) return null
  // Every enemy that claims to carry a flag must match a carried flag.
  const carried = new Set(out.filter((f) => f.status === 'carried').map((f) => f.carrierId))
  for (const e of enemies) if (e.carryingFlag && !carried.has(e.id)) e.carryingFlag = false
  return out
}

/**
 * Save the active run. Writes are synchronous and wrapped: storage errors never break play.
 * Only live phases are saved (won/lost runs are cleared by the scene).
 */
export function saveRun(state: GameState): boolean {
  if (state.phase !== 'betweenWaves' && state.phase !== 'playing') return false
  try {
    const clone = JSON.parse(JSON.stringify(state)) as GameState
    clone.paused = false
    clone.settingsOpen = false
    clone.hoverCol = -1
    clone.hoverRow = -1
    clone.tileFlash = null
    clone.hudHover = null
    clone.hudPinnedInfo = null
    clone.particles = []
    clone.floatTexts = []
    clone.projectiles = []
    clone.abilityFx = []
    clone.screenShake = 0
    clone.leakFlash = 0
    clone.lowLivesPulse = 0
    clone.bossFlash = 0
    clone.waveBannerUntil = 0
    const envelope: SavedRun = { version: SAVE_VERSION, savedAt: Date.now(), state: clone }
    localStorage.setItem(SAVE_KEY, JSON.stringify(envelope))
    return true
  } catch {
    return false
  }
}

/**
 * Read and verify the saved-run envelope. Unknown versions, old formats,
 * malformed JSON and blocked storage all return null instead of throwing.
 */
export function loadSavedRun(): SavedRun | null {
  try {
    const raw = localStorage.getItem(SAVE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as unknown
    if (!isObj(parsed)) {
      localStorage.removeItem(SAVE_KEY)
      return null
    }
    const version = parsed.version
    if (typeof version !== 'number' || version !== SAVE_VERSION) {
      // A save from an older or newer build: discard quietly, never crash.
      localStorage.removeItem(SAVE_KEY)
      return null
    }
    if (!isObj(parsed.state)) {
      localStorage.removeItem(SAVE_KEY)
      return null
    }
    return {
      version: SAVE_VERSION,
      savedAt: finite(parsed.savedAt, Date.now(), 0),
      state: parsed.state as unknown as GameState,
    }
  } catch {
    try {
      localStorage.removeItem(SAVE_KEY)
    } catch {
      /* ignore */
    }
    return null
  }
}

export function clearSavedRun(): void {
  try {
    localStorage.removeItem(SAVE_KEY)
  } catch {
    /* ignore */
  }
}

function normalizeSavedState(raw: GameState): { state: GameState; map: MapDef; daily?: DailyRunMeta } | null {
  const source = raw as unknown as Record<string, unknown>
  const mode = source.mode
  const difficulty = source.difficulty
  const mapId = source.mapId
  const phase = source.phase
  if (typeof mode !== 'string' || !MODE_ORDER.includes(mode as ModeId)) return null
  if (typeof difficulty !== 'string' || !DIFFICULTY_ORDER.includes(difficulty as DifficultyId)) return null
  if (typeof mapId !== 'string' || !hasOwn(MAPS, mapId)) return null
  if (phase !== 'betweenWaves' && phase !== 'playing') return null
  const map = MAPS[mapId] as MapDef

  const daily = sanitizeDailyMeta(source.daily) ?? undefined
  const base = createInitialState(mode as ModeId, mapId, map, difficulty as DifficultyId, daily)
  const nextIdRef = { value: finite(source.nextEntityId, base.nextEntityId, 1, 1e9) }

  // Merge safe primitive fields; every missing or wrong-typed field keeps its fresh default.
  const state: GameState = { ...base }
  for (const key of Object.keys(base) as (keyof GameState)[]) {
    if (key === 'daily') continue
    const fallback = base[key]
    const value = source[key as string]
    if (typeof fallback === 'number') {
      if (typeof value === 'number' && Number.isFinite(value)) {
        ;(state as unknown as Record<string, unknown>)[key] = value
      }
    } else if (typeof fallback === 'boolean') {
      if (typeof value === 'boolean') (state as unknown as Record<string, unknown>)[key] = value
    } else if (typeof fallback === 'string') {
      if (typeof value === 'string') (state as unknown as Record<string, unknown>)[key] = value
    }
  }

  // Core run values must make sense before we accept the save.
  if (!Number.isFinite(state.gold) || state.gold < 0) return null
  if (!Number.isFinite(state.lives) || state.lives <= 0) return null
  if (!Number.isFinite(state.wave) || state.wave < 0) return null
  if (!Number.isFinite(state.score) || state.score < 0) return null
  state.gold = Math.floor(state.gold)
  state.lives = Math.ceil(state.lives)
  state.wave = Math.floor(state.wave)
  state.score = Math.floor(state.score)
  state.wavesCompleted = Math.max(0, Math.floor(finite(state.wavesCompleted, base.wavesCompleted)))
  state.phase = phase
  state.difficulty = difficulty as DifficultyId
  state.mapId = mapId
  state.daily = daily
  state.rngState = daily ? finite(source.rngState, daily.seed) >>> 0 : 0
  state.speed = source.speed === 2 ? 2 : 1
  state.paused = false
  state.settingsOpen = false
  state.hoverCol = -1
  state.hoverRow = -1
  state.tileFlash = null
  state.hudHover = null
  state.hudPinnedInfo = null
  state.particles = []
  state.floatTexts = []
  state.projectiles = []
  state.abilityFx = []
  state.screenShake = 0
  state.leakFlash = 0
  state.lowLivesPulse = 0
  state.bossFlash = 0
  state.waveBannerUntil = 0
  state.placementToast = ''
  state.placementToastUntil = 0
  state.audioMuted = false
  state.selectedTowerId = null
  state.towers = sanitizeTowers(source.towers, map, nextIdRef)

  // Blocked cells in spawnQueue / towers must still leave a route; reject broken saves.
  if (!recomputeRoute(state, map)) return null

  state.enemies = sanitizeEnemies(source.enemies, state, map, nextIdRef)
  state.spawnQueue = (Array.isArray(source.spawnQueue) ? source.spawnQueue : [])
    .filter(isObj)
    .map((job) => ({ enemy: job.enemy as EnemyId, at: finite(job.at, NaN, 0, 1e9) }))
    .filter((job) => typeof job.enemy === 'string' && hasOwn(ENEMIES, job.enemy) && Number.isFinite(job.at))
    .sort((a, b) => a.at - b.at)

  if (mode === 'ctf') {
    const flags = sanitizeFlags(source.flags, map, state.enemies)
    if (flags) {
      state.flags = flags
    } else {
      state.flags = base.flags
      for (const e of state.enemies) e.carryingFlag = false
    }
    state.capturesToWin = CTF_CAPTURES_TO_WIN
  } else {
    state.flags = []
    state.capturesToWin = 0
  }

  // Rebuild unlocked tower list and selections safely.
  const validUnlocked = (Array.isArray(source.unlockedTowers) ? source.unlockedTowers : []).filter(
    (id): id is TowerId => typeof id === 'string' && hasOwn(TOWERS, id),
  )
  const unlocked = validUnlocked.length ? [...new Set(validUnlocked)] : base.unlockedTowers
  state.unlockedTowers = unlocked
  const selectedTower = source.selectedTower
  state.selectedTower =
    typeof selectedTower === 'string' && hasOwn(TOWERS, selectedTower) && unlocked.includes(selectedTower as TowerId)
      ? (selectedTower as TowerId)
      : unlocked[0] ?? base.selectedTower
  const towerIds = new Set(state.towers.map((t) => t.id))
  state.selectedTowerId =
    typeof source.selectedTowerId === 'number' && towerIds.has(source.selectedTowerId)
      ? source.selectedTowerId
      : null
  state.upgradeChoiceTowerId =
    typeof source.upgradeChoiceTowerId === 'number' && towerIds.has(source.upgradeChoiceTowerId)
      ? source.upgradeChoiceTowerId
      : null
  state.selectedTroop =
    typeof source.selectedTroop === 'string' && hasOwn(ENEMIES, source.selectedTroop)
      ? (source.selectedTroop as EnemyId)
      : base.selectedTroop
  state.hudPanel = source.hudPanel === 'troops' ? 'troops' : 'towers'
  state.placeUndoStack = (Array.isArray(source.placeUndoStack) ? source.placeUndoStack : []).filter(
    (id): id is number => typeof id === 'number' && towerIds.has(id),
  )

  const abilityRaw = isObj(source.abilityCooldowns) ? source.abilityCooldowns : {}
  for (const id of ['rally', 'frost', 'strike'] as const) {
    const fallback = base.abilityCooldowns[id]
    state.abilityCooldowns[id] = finite(abilityRaw[id], fallback, 0, 999)
  }
  state.abilityCooldowns = {
    rally: finite(state.abilityCooldowns.rally, 0, 0, 999),
    frost: finite(state.abilityCooldowns.frost, 0, 0, 999),
    strike: finite(state.abilityCooldowns.strike, 0, 0, 999),
  }

  // PvE "playing" always means a wave is active; versus keeps its bout flag.
  if (mode !== 'duel' && mode !== 'ctf') {
    state.waveActive = phase === 'playing'
    if (state.waveActive && state.spawnQueue.length === 0 && state.enemies.length === 0) {
      // Nothing left to fight: roll back to the build phase instead of stalling.
      state.phase = 'betweenWaves'
      state.waveActive = false
    }
  } else {
    state.waveActive = source.waveActive === true
  }

  state.nextEntityId = Math.max(
    nextIdRef.value,
    state.towers.reduce((m, t) => Math.max(m, t.id), 0) + 1,
    state.enemies.reduce((m, e) => Math.max(m, e.id), 0) + 1,
  )
  state.tutorialStep = finite(state.tutorialStep, base.tutorialStep, 0, 4)
  state.maxExtraRoute = finite(state.maxExtraRoute, 0, 0, 1e5)
  state.cleanWaves = finite(state.cleanWaves, 0, 0, 1e6)
  state.killStreakTimer = finite(state.killStreakTimer, 0, 0, 1e6)
  state.rallyUntil = finite(state.rallyUntil, 0, 0, 1e9)
  state.aiGold = finite(state.aiGold, base.aiGold, 0)
  state.aiLives = finite(state.aiLives, base.aiLives, 0)
  state.playerCaptures = finite(state.playerCaptures, 0, 0, 99)
  state.aiCaptures = finite(state.aiCaptures, 0, 0, 99)
  state.baseMaxLives = finite(state.baseMaxLives, base.baseMaxLives, 1)
  state.unlockedTowers = unlocked

  return { state, map, daily }
}

/** Rebuild a clean live GameState from a verified envelope. Never throws. */
export function restoreSavedRun(saved: SavedRun | null | undefined): RestoredRun | null {
  if (!saved || saved.version !== SAVE_VERSION || !isObj(saved.state)) return null
  try {
    return normalizeSavedState(saved.state)
  } catch {
    return null
  }
}

export function loadAndRestoreRun(): RestoredRun | null {
  return restoreSavedRun(loadSavedRun())
}

/** Lightweight summary for the menu Continue card; null when no valid save exists. */
export function getSavedRunSummary(): SavedRunSummary | null {
  const saved = loadSavedRun()
  if (!saved) return null
  const restored = restoreSavedRun(saved)
  if (!restored) {
    // A save that fails validation can never be resumed: drop it quietly.
    clearSavedRun()
    return null
  }
  return {
    mode: restored.state.mode,
    difficulty: restored.state.difficulty,
    mapId: restored.state.mapId,
    wave: restored.state.wave,
    score: restored.state.score,
    waveActive: restored.state.waveActive,
    savedAt: saved.savedAt,
    daily: restored.daily,
  }
}

/** True when the saved run is today's Daily Challenge. */
export function isSavedRunForDaily(date: string): boolean {
  const summary = getSavedRunSummary()
  return !!summary?.daily && summary.daily.date === date && isDateKey(date)
}
