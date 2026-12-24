/** Shared contracts — all agents must honor these shapes. */

export type ModeId = 'classic' | 'survival' | 'bossRush' | 'duel' | 'ctf'
export type SideId = 'player' | 'ai'
export type HudPanel = 'towers' | 'troops'
/** HUD slot whose info card is showing (desktop hover or touch tap). */
export type HudInfoTarget =
  | { kind: 'tower'; id: TowerId }
  | { kind: 'troop'; id: EnemyId }
export type DifficultyId = 'easy' | 'normal' | 'hard'

/** Daily Challenge identity: one UTC date and its deterministic seed. */
export interface DailyRunMeta {
  date: string
  seed: number
}
export type DamageType = 'bullet' | 'explosive' | 'fire' | 'frost' | 'energy' | 'toxin' | 'flak'
export type TowerId =
  | 'basic'
  | 'sniper'
  | 'splash'
  | 'slow'
  | 'laser'
  | 'poison'
  | 'multishot'
  | 'support'
  | 'flame'
  | 'bomb'
  | 'flak'
export type UpgradePath = 'a' | 'b'
export type TowerKind = 'projectile' | 'laser' | 'support'
/** Who a tower can engage. Default is both when omitted. */
export type TowerTargeting = 'any' | 'ground' | 'air'
/** Player-selected target priority per tower. */
export type TargetPriority = 'first' | 'last' | 'strongest' | 'closest' | 'air'
/** Active DEFEND abilities. */
export type AbilityId = 'rally' | 'frost' | 'strike'

export interface AbilityFx {
  kind: AbilityId
  x: number
  y: number
  radius: number
  life: number
  maxLife: number
}
export type EnemyId =
  | 'grunt'
  | 'fast'
  | 'tank'
  | 'swarm'
  | 'boss'
  | 'healer'
  | 'armored'
  | 'flyer'
  | 'splitter'
  | 'regenerator'
  | 'runner'
  | 'breacher'
  | 'wagon'
  | 'hauler'
  | 'drone'
  | 'skimmer'
export type TileType = 'build' | 'blocked' | 'spawn' | 'exit'

/** Per-damage-type multipliers: 1 = normal, <1 resistant, >1 vulnerable. */
export type DamageResistances = Partial<Record<DamageType, number>>

export interface Vec2 {
  x: number
  y: number
}

export interface TowerPathDef {
  label: string
  description: string
  /** Level 2 modifiers (relative to base) */
  damageMul: number
  fireRateMul: number
  rangeMul: number
  splashRadiusMul: number
  slowFactorMul: number
  slowDurationMul: number
  pierce?: boolean
  critChance?: number
  critMul?: number
  clusterRadius?: number
  poisonDps?: number
  poisonDuration?: number
  shots?: number
  buffRadius?: number
  buffDamageMul?: number
  beamWidth?: number
  /** Level 3 extra bump on top of level 2 */
  level3DamageMul: number
  level3FireRateMul: number
}

export interface TowerDef {
  id: TowerId
  name: string
  kind: TowerKind
  cost: number
  range: number
  damage: number
  fireRate: number
  projectileSpeed: number
  splashRadius: number
  slowFactor: number
  slowDuration: number
  color: string
  accentColor: string
  upgradeCost: number
  /** Elemental / kinetic channel used for resistance matchups. */
  damageType: DamageType
  /** Defaults to `any` (ground + air). */
  targeting?: TowerTargeting
  pathA: TowerPathDef
  pathB: TowerPathDef
}

export interface EnemyTraits {
  flying?: boolean
  armor?: number
  healRadius?: number
  healAmount?: number
  healInterval?: number
  splitInto?: EnemyId
  splitCount?: number
  regenPerSec?: number
  slowResist?: number
  runner?: boolean
  breacher?: boolean
  /** Damage multipliers by type (Guns & Glory-style matchups). */
  resistances?: DamageResistances
}

export interface EnemyDef {
  id: EnemyId
  name: string
  hp: number
  speed: number
  gold: number
  radius: number
  color: string
  isBoss?: boolean
  traits?: EnemyTraits
}

export interface WaveSpawn {
  enemy: EnemyId
  count: number
  interval: number
  delay?: number
}

export interface WaveDef {
  spawns: WaveSpawn[]
}

export interface ModeConfig {
  id: ModeId
  name: string
  description: string
  mapId: string
  startingGold: number
  startingLives: number
  waves: WaveDef[]
  endless?: boolean
  winOnClearWaves?: boolean
}

export interface MapDef {
  id: string
  name: string
  cols: number
  rows: number
  tileSize: number
  tiles: TileType[]
}

export interface TowerInstance {
  id: number
  type: TowerId
  col: number
  row: number
  x: number
  y: number
  level: number
  upgradePath: UpgradePath | null
  cooldown: number
  laserTargetId: number | null
  /** Duel: laser may lock an enemy tower when no troops are in range. */
  laserTargetTowerId: number | null
  /** Brief muzzle flash after firing (seconds remaining). */
  muzzleFlash: number
  /** Hit flash when damaged (duel siege / tower fire). */
  hitFlash: number
  /** Structural HP — only damaged in Duel. */
  hp: number
  maxHp: number
  /** Owning side — PvE modes always use `player`. */
  owner: SideId
  /** True once the tower has fired, buffed, or taken siege damage — blocks full undo refund. */
  engaged: boolean
  /** Selected target priority (default `first` = closest to the goal). */
  priority: TargetPriority
}

export interface EnemyInstance {
  id: number
  type: EnemyId
  x: number
  y: number
  hp: number
  maxHp: number
  speed: number
  /** Index into `waypoints` (BFS route from current tile → exit). */
  pathIndex: number
  /** Per-enemy orthogonal route; never join global polyline via straight-line snap. */
  waypoints: Vec2[]
  slowUntil: number
  slowFactor: number
  /** Duel: linger while chewing on a tower (independent of frost slow). */
  siegeUntil: number
  gold: number
  radius: number
  hitFlash: number
  armor: number
  maxArmor: number
  poisonUntil: number
  poisonDps: number
  burnUntil: number
  burnDps: number
  healCooldown: number
  /** Boss enrage stages: 0 base, 1 mid, 2 final */
  bossPhase: 0 | 1 | 2
  /** Damage taken multiplier while `elapsed < shieldUntil` (boss Bulwark). */
  shieldMul: number
  shieldUntil: number
  /** Boss Mend: seconds until next pulse and pulses remaining. */
  mendTimer: number
  mendPulsesLeft: number
  /** Who dispatched this unit. PvE waves are `ai` (attack the player). */
  owner: SideId
  /** CTF: this troop is carrying the enemy flag home. */
  carryingFlag: boolean
}

export interface ProjectileInstance {
  id: number
  x: number
  y: number
  vx: number
  vy: number
  damage: number
  splashRadius: number
  slowFactor: number
  slowDuration: number
  poisonDps: number
  poisonDuration: number
  burnDps: number
  burnDuration: number
  pierce: boolean
  piercedIds: number[]
  clusterRadius: number
  critChance: number
  critMul: number
  damageType: DamageType
  /** Homing troop id, or null when seeking a tower / ballistic. */
  targetId: number | null
  /** Duel: homing enemy tower id (mutually exclusive with a live targetId). */
  targetTowerId: number | null
  sourceTower: TowerId
  color: string
  alive: boolean
  /** Side that fired — splash/pierce only harm the opposite side. */
  owner: SideId
}

export interface Particle {
  x: number
  y: number
  vx: number
  vy: number
  life: number
  maxLife: number
  color: string
  size: number
  kind?: 'spark' | 'smoke'
}

export interface FloatText {
  x: number
  y: number
  text: string
  vy: number
  life: number
  maxLife: number
  color: string
  scale: number
}

export type GamePhase = 'playing' | 'won' | 'lost' | 'betweenWaves'

/** Capture-the-Flag objective state for one side's banner. */
export interface FlagState {
  /** Side that owns this flag at their base. */
  home: SideId
  status: 'home' | 'carried' | 'dropped'
  carrierId: number | null
  x: number
  y: number
  /** Seconds until a dropped flag snaps home. */
  returnTimer: number
}

export interface GameState {
  mode: ModeId
  difficulty: DifficultyId
  mapId: string
  gold: number
  lives: number
  wave: number
  score: number
  phase: GamePhase
  paused: boolean
  speed: 1 | 2
  selectedTower: TowerId | null
  selectedTowerId: number | null
  hoverCol: number
  hoverRow: number
  /** Brief tile highlight after a build tap (green = placed, red = rejected). */
  tileFlash: { col: number; row: number; ok: boolean; life: number } | null
  towers: TowerInstance[]
  enemies: EnemyInstance[]
  projectiles: ProjectileInstance[]
  particles: Particle[]
  nextEntityId: number
  waveTimer: number
  spawnQueue: { enemy: EnemyId; at: number }[]
  waveActive: boolean
  wavesCompleted: number
  elapsed: number
  /** Tower awaiting path A/B selection after player commits to upgrade */
  upgradeChoiceTowerId: number | null
  hudTowerScroll: number
  /** Grid cells of the shortest route (spawn → exit); sync with routePath. */
  routeCells: { col: number; row: number }[]
  /** Tile-center waypoints along routeCells; enemies follow this polyline. */
  routePath: Vec2[]
  /** Shortest path length with no towers (open map). */
  baselineRouteTiles: number
  /** Current forced path length in tiles (spawn → exit). */
  routeTileCount: number
  placementToast: string
  placementToastUntil: number
  placementToastKind: 'error' | 'success' | 'info'
  floatTexts: FloatText[]
  screenShake: number
  waveBannerUntil: number
  waveBannerNum: number
  audioMuted: boolean
  /** Towers available to place this run */
  unlockedTowers: TowerId[]
  /** Classic guided tips 0–3, then 4 = done */
  tutorialStep: number
  tutorialDismissed: boolean
  /** Red vignette flash when a creep leaks */
  leakFlash: number
  /** Last known route length — used to tip when maze grows */
  tutorialRouteSeen: number
  /** Max route tiles over baseline this run (achievements) */
  maxExtraRoute: number
  /** True if any enemy leaked this run */
  leakedThisRun: boolean
  /** Waves cleared before the first leak this run (achievements) */
  cleanWaves: number
  /** Kill streak tracking */
  killStreak: number
  killStreakTimer: number
  comboMul: number
  maxKillStreak: number
  maxComboMul: number
  /** Undo stack of placed tower ids (BUILD) */
  placeUndoStack: number[]
  /** Low-lives warning pulse */
  lowLivesPulse: number
  /** Settings overlay open in-game */
  settingsOpen: boolean
  /** Boss telegraph flash */
  bossFlash: number
  /** Duel: AI bank (player uses `gold`). Unused in PvE. */
  aiGold: number
  /** Duel: AI base HP (player uses `lives`). Unused in PvE. */
  aiLives: number
  /** Duel HUD: towers vs dispatchable troops. */
  hudPanel: HudPanel
  /** Selected troop type to dispatch (duel). */
  selectedTroop: EnemyId | null
  /** Seconds until next passive income pulse (duel). */
  duelIncomeTimer: number
  /** Seconds until player may dispatch again. */
  playerDispatchCd: number
  /** Seconds until AI may act again. */
  aiThinkTimer: number
  /** Troop bar scroll offset (duel / CTF). */
  hudTroopScroll: number
  /** Desktop: HUD shop slot under the pointer. */
  hudHover: HudInfoTarget | null
  /** Touch: info card pinned after tapping a shop slot. */
  hudPinnedInfo: HudInfoTarget | null
  /** CTF: player / AI flags. Empty array outside CTF. */
  flags: FlagState[]
  /** CTF: successful returns by the player. */
  playerCaptures: number
  /** CTF: successful returns by the AI. */
  aiCaptures: number
  /** CTF: captures required to win. */
  capturesToWin: number
  /** Duel: base HP each side starts with (for portal bars). */
  baseMaxLives: number
  /** First-time Duel / CTF briefing is open; sim and input wait behind it. */
  briefingOpen: boolean
  /** Remaining cooldown per active DEFEND ability (seconds). */
  abilityCooldowns: Record<AbilityId, number>
  /** Rally: player towers get bonus fire rate while `elapsed < rallyUntil`. */
  rallyUntil: number
  /** Short-lived expanding rings for ability feedback. */
  abilityFx: AbilityFx[]
  /** Set when this run is a Daily Challenge; absent on normal runs. */
  daily?: DailyRunMeta
  /** Seeded PRNG state for Daily Challenge rolls (0 on normal runs). */
  rngState: number
}

export type SceneId = 'menu' | 'game' | 'results'

export interface SceneContext {
  canvas: HTMLCanvasElement
  ctx: CanvasRenderingContext2D
  width: number
  height: number
  goto: (scene: SceneId, data?: SceneData) => void
}

export interface SceneData {
  mode?: ModeId
  difficulty?: DifficultyId
  /** Classic-only map pick; other modes ignore it and use `MAP_FOR_MODE`. */
  mapId?: string
  /** Resume the saved run instead of starting a new one. */
  resume?: boolean
  /** Daily Challenge metadata for a seeded daily run. */
  daily?: DailyRunMeta
  result?: 'won' | 'lost'
  score?: number
  wave?: number
  achievements?: string[]
  /** CTF final tally (player / AI captures). */
  captures?: { player: number; ai: number }
}

export interface Scene {
  id: SceneId
  enter(data?: SceneData): void
  exit(): void
  update(dt: number): void
  draw(): void
  onPointerDown?(x: number, y: number, button: number, pointerType?: string): void
  onPointerMove?(x: number, y: number): void
  onPointerUp?(x: number, y: number, button: number, pointerType?: string): void
  onPointerCancel?(x: number, y: number, button: number): void
  onPointerLeave?(): void
  onKeyDown?(key: string): void
  onWheel?(deltaY: number, x: number, y: number): void
}