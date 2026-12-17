import type { DifficultyId, ModeId } from '../core/types'

export type AchievementId =
  | 'firstWin'
  | 'mazeArtist'
  | 'chokeMaster'
  | 'bossSlayer'
  | 'hardClear'
  | 'survival20'
  | 'noLeakClassic'
  | 'combo10'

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
  { id: 'noLeakClassic', name: 'Perfect Lane', description: 'Clear Classic without leaking' },
  { id: 'combo10', name: 'Hot Streak', description: 'Hit a x2 combo multiplier' },
]

const KEY = 'game23-achievements-v1'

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

export function evaluateEndRunAchievements(opts: {
  won: boolean
  mode: ModeId
  difficulty: DifficultyId
  wavesCompleted: number
  /** Highest wave number that actually started (incl. in-progress). */
  highestWave: number
  maxExtraRoute: number
  leaked: boolean
  maxStreak: number
  maxComboMul: number
}): AchievementId[] {
  const newly: AchievementId[] = []
  const tryUnlock = (id: AchievementId) => {
    if (unlockAchievement(id)) newly.push(id)
  }

  if (opts.won) tryUnlock('firstWin')
  if (opts.won && opts.mode === 'bossRush') tryUnlock('bossSlayer')
  if (opts.won && opts.difficulty === 'hard') tryUnlock('hardClear')
  if (opts.won && opts.mode === 'classic' && !opts.leaked) tryUnlock('noLeakClassic')
  // Endurance: unlock when wave 20 has started, even if the run ends mid-wave.
  if (opts.mode === 'survival' && opts.highestWave >= 20) tryUnlock('survival20')
  if (opts.maxExtraRoute >= 25) tryUnlock('mazeArtist')
  if (opts.maxStreak >= 10) tryUnlock('chokeMaster')
  if (opts.maxComboMul >= 2) tryUnlock('combo10')

  return newly
}

export function achievementName(id: AchievementId): string {
  return ACHIEVEMENTS.find((a) => a.id === id)?.name ?? id
}
