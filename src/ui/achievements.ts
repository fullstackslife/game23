import type { DifficultyId, ModeId } from '../core/types'

export type AchievementId =
  | 'firstWin'
  | 'mazeArtist'
  | 'chokeMaster'
  | 'bossSlayer'
  | 'hardClear'
  | 'survival20'
  | 'wave30'
  | 'noLeakClassic'
  | 'combo10'
  | 'duelWin'
  | 'duelFlawless'
  | 'ctfCapture'
  | 'ctfWin'
  | 'ctfShutout'
  | 'versusHard'
  | 'survivalClean10'
  | 'grandTour'
  | 'allMapsWon'

export interface AchievementDef {
  id: AchievementId
  name: string
  description: string
}

export const ACHIEVEMENTS: AchievementDef[] = [
  { id: 'firstWin', name: 'First Clear', description: 'Win any mode once' },
  { id: 'mazeArtist', name: 'Maze Artist', description: 'Force a route +25 tiles over baseline' },
  { id: 'chokeMaster', name: 'Choke Master', description: 'Get a kill streak of 10' },
  { id: 'bossSlayer', name: 'Boss Slayer', description: 'Clear Boss Rush' },
  { id: 'hardClear', name: 'Iron Will', description: 'Win on Hard difficulty' },
  { id: 'survival20', name: 'Endurance', description: 'Reach wave 20 in Survival' },
  { id: 'wave30', name: 'Thirty Deep', description: 'Reach wave 30 in any run' },
  { id: 'survivalClean10', name: 'Iron Wall', description: 'Clear 10 Survival waves without a leak' },
  { id: 'noLeakClassic', name: 'Perfect Lane', description: 'Clear Classic without leaking' },
  { id: 'combo10', name: 'Hot Streak', description: 'Hit a x2 combo multiplier' },
  { id: 'duelWin', name: 'Duelist', description: 'Win a Duel' },
  { id: 'duelFlawless', name: 'Untouchable', description: 'Win a Duel without your base taking damage' },
  { id: 'ctfCapture', name: 'Flag Runner', description: 'Return the enemy flag to your base' },
  { id: 'ctfWin', name: 'Standard Bearer', description: 'Win Capture the Flag' },
  { id: 'ctfShutout', name: 'Clean Sheet', description: 'Win CTF without the AI scoring' },
  { id: 'versusHard', name: 'Warlord', description: 'Win Duel or CTF on Hard' },
  { id: 'grandTour', name: 'Grand Tour', description: 'Win Classic, Boss Rush, Duel and CTF' },
  { id: 'allMapsWon', name: 'Map Master', description: 'Win on all 7 maps (Citadel: reach wave 20)' },
]

/** Modes that can end in a win (Survival is endless). */
export const GRAND_TOUR_MODES: ModeId[] = ['classic', 'bossRush', 'duel', 'ctf']

const KEY = 'game23-achievements-v1'
const MODE_WINS_KEY = 'game23-mode-wins-v1'
const MAP_CLEARS_KEY = 'game23-map-clears-v1'

/** Every playable map; Citadel counts as cleared at Survival wave 20 (it has no win screen). */
export const ALL_MAP_IDS = [
  'openYard',
  'crossroads',
  'switchback',
  'citadel',
  'gauntlet',
  'duelArena',
  'flagField',
] as const

export function loadUnlockedAchievements(): Set<AchievementId> {
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return new Set()
    const arr = JSON.parse(raw) as AchievementId[]
    return new Set(arr)
  } catch {
    return new Set()
  }
}

export function unlockAchievement(id: AchievementId): boolean {
  const set = loadUnlockedAchievements()
  if (set.has(id)) return false
  set.add(id)
  try {
    localStorage.setItem(KEY, JSON.stringify([...set]))
  } catch {
    return false
  }
  return true
}

/** Modes won at least once. Backfills from achievements that imply a win, for saves predating this list. */
export function loadModeWins(): Set<ModeId> {
  const wins = new Set<ModeId>()
  try {
    const raw = localStorage.getItem(MODE_WINS_KEY)
    if (raw) for (const m of JSON.parse(raw) as ModeId[]) wins.add(m)
  } catch {
    // fall through with whatever was parsed
  }
  const unlocked = loadUnlockedAchievements()
  if (unlocked.has('noLeakClassic')) wins.add('classic')
  if (unlocked.has('bossSlayer')) wins.add('bossRush')
  if (unlocked.has('duelWin')) wins.add('duel')
  if (unlocked.has('ctfWin')) wins.add('ctf')
  return wins
}

function recordModeWin(mode: ModeId): Set<ModeId> {
  const wins = loadModeWins()
  wins.add(mode)
  try {
    localStorage.setItem(MODE_WINS_KEY, JSON.stringify([...wins]))
  } catch {
    // progress still counts for this session's evaluation
  }
  return wins
}

/** Maps cleared at least once. Fixed-map modes backfill from their win achievements. */
export function loadMapClears(): Set<string> {
  const clears = new Set<string>()
  try {
    const raw = localStorage.getItem(MAP_CLEARS_KEY)
    if (raw) {
      for (const m of JSON.parse(raw) as string[]) {
        if ((ALL_MAP_IDS as readonly string[]).includes(m)) clears.add(m)
      }
    }
  } catch {
    // fall through with backfilled clears
  }
  const unlocked = loadUnlockedAchievements()
  if (unlocked.has('bossSlayer')) clears.add('gauntlet')
  if (unlocked.has('duelWin')) clears.add('duelArena')
  if (unlocked.has('ctfWin')) clears.add('flagField')
  if (unlocked.has('survival20')) clears.add('citadel')
  return clears
}

function recordMapClear(mapId: string): Set<string> {
  const clears = loadMapClears()
  if (!(ALL_MAP_IDS as readonly string[]).includes(mapId)) return clears
  clears.add(mapId)
  try {
    localStorage.setItem(MAP_CLEARS_KEY, JSON.stringify([...clears]))
  } catch {
    // still counts for this session's evaluation
  }
  return clears
}

export function evaluateEndRunAchievements(opts: {
  won: boolean
  mode: ModeId
  /** Map the run was played on (used for Map Master). */
  mapId?: string
  difficulty: DifficultyId
  wavesCompleted: number
  /** Highest wave number that actually started (incl. in-progress). */
  highestWave: number
  /** Waves cleared before the first leak this run. */
  cleanWaves: number
  maxExtraRoute: number
  leaked: boolean
  maxStreak: number
  maxComboMul: number
  /** CTF: successful flag returns by the player. */
  playerCaptures: number
  /** CTF: successful flag returns by the AI. */
  aiCaptures: number
}): AchievementId[] {
  const newly: AchievementId[] = []
  const tryUnlock = (id: AchievementId) => {
    if (unlockAchievement(id)) newly.push(id)
  }
  const versus = opts.mode === 'duel' || opts.mode === 'ctf'

  if (opts.won) tryUnlock('firstWin')
  if (opts.won && opts.mode === 'bossRush') tryUnlock('bossSlayer')
  if (opts.won && opts.difficulty === 'hard') tryUnlock('hardClear')
  if (opts.won && opts.mode === 'classic' && !opts.leaked) tryUnlock('noLeakClassic')
  // Endurance: unlock when wave 20 has started, even if the run ends mid-wave.
  if (opts.mode === 'survival' && opts.highestWave >= 20) tryUnlock('survival20')
  if (opts.highestWave >= 30) tryUnlock('wave30')
  if (opts.mode === 'survival' && opts.cleanWaves >= 10) tryUnlock('survivalClean10')
  if (opts.maxExtraRoute >= 25) tryUnlock('mazeArtist')
  if (opts.maxStreak >= 10) tryUnlock('chokeMaster')
  if (opts.maxComboMul >= 2) tryUnlock('combo10')

  if (opts.won && opts.mode === 'duel') tryUnlock('duelWin')
  if (opts.won && opts.mode === 'duel' && !opts.leaked) tryUnlock('duelFlawless')
  if (opts.mode === 'ctf' && opts.playerCaptures >= 1) tryUnlock('ctfCapture')
  if (opts.won && opts.mode === 'ctf') tryUnlock('ctfWin')
  if (opts.won && opts.mode === 'ctf' && opts.aiCaptures === 0) tryUnlock('ctfShutout')
  if (opts.won && versus && opts.difficulty === 'hard') tryUnlock('versusHard')

  if (opts.won) {
    const wins = recordModeWin(opts.mode)
    if (GRAND_TOUR_MODES.every((m) => wins.has(m))) tryUnlock('grandTour')
  }

  // Map Master: win each map; Citadel is Survival-only, so wave 20 counts as its clear.
  let clears = loadMapClears()
  if (opts.won && opts.mapId && (ALL_MAP_IDS as readonly string[]).includes(opts.mapId)) {
    clears = recordMapClear(opts.mapId)
  }
  if (opts.mode === 'survival' && opts.highestWave >= 20) clears = recordMapClear('citadel')
  if (ALL_MAP_IDS.every((m) => clears.has(m))) tryUnlock('allMapsWon')

  return newly
}

/** Short progress hint for locked multi-step achievements, e.g. "2/4". */
export function achievementProgress(id: AchievementId): string | null {
  if (id === 'grandTour') {
    const wins = loadModeWins()
    return `${GRAND_TOUR_MODES.filter((m) => wins.has(m)).length}/${GRAND_TOUR_MODES.length}`
  }
  if (id === 'allMapsWon') {
    const clears = loadMapClears()
    return `${ALL_MAP_IDS.filter((m) => clears.has(m)).length}/${ALL_MAP_IDS.length}`
  }
  return null
}

export function achievementName(id: AchievementId): string {
  return ACHIEVEMENTS.find((a) => a.id === id)?.name ?? id
}
