import { loadUnlockedAchievements, type AchievementId } from './achievements'

export type BoardThemeId = 'slate' | 'gilded' | 'frost' | 'ember' | 'royal'

export interface BoardThemeDef {
  id: BoardThemeId
  name: string
  blurb: string
  /** Achievement that unlocks this finish; null = available from the start. */
  unlock: AchievementId | null
  accent: string
  /** Full-board colour wash; null for the default look. */
  wash: string | null
  /** Soft edge tint from the shared top-left light; null for the default look. */
  sheen: string | null
  swatch: readonly [string, string, string]
}

export const BOARD_THEMES: readonly BoardThemeDef[] = [
  {
    id: 'slate',
    name: 'Slate Standard',
    blurb: 'The classic slate and brass finish.',
    unlock: null,
    accent: '#c9a45c',
    wash: null,
    sheen: null,
    swatch: ['#141d2b', '#c9a45c', '#e9edf5'],
  },
  {
    id: 'gilded',
    name: 'Gilded Yard',
    blurb: 'Warm gold wash with a bright brass edge.',
    unlock: 'firstWin',
    accent: '#e3bd6b',
    wash: 'rgba(201, 164, 92, 0.11)',
    sheen: 'rgba(255, 222, 150, 0.16)',
    swatch: ['#2a2418', '#c9a45c', '#f1d48a'],
  },
  {
    id: 'frost',
    name: 'Frostbound',
    blurb: 'Cool ice light over every lane.',
    unlock: 'noLeakClassic',
    accent: '#9fd3ef',
    wash: 'rgba(125, 190, 235, 0.12)',
    sheen: 'rgba(205, 238, 255, 0.16)',
    swatch: ['#162534', '#7fb7d9', '#d9efff'],
  },
  {
    id: 'ember',
    name: 'Emberforge',
    blurb: 'Forge orange heat and a hot rim.',
    unlock: 'wave30',
    accent: '#e88a4f',
    wash: 'rgba(230, 104, 52, 0.11)',
    sheen: 'rgba(255, 150, 80, 0.16)',
    swatch: ['#1d1717', '#c4663b', '#ffb070'],
  },
  {
    id: 'royal',
    name: 'Royal Standard',
    blurb: 'Deep violet light and a gold crown trim.',
    unlock: 'allMapsWon',
    accent: '#b99af0',
    wash: 'rgba(132, 96, 210, 0.13)',
    sheen: 'rgba(214, 186, 255, 0.15)',
    swatch: ['#1b1730', '#8f72d6', '#e3c67a'],
  },
]

export const COSMETIC_KEY = 'game23-board-theme-v1'
const DEFAULT_THEME_ID: BoardThemeId = 'slate'

let cachedId: BoardThemeId | null = null

function isThemeId(value: unknown): value is BoardThemeId {
  return typeof value === 'string' && BOARD_THEMES.some((t) => t.id === value)
}

export function getBoardTheme(id: string): BoardThemeDef {
  return BOARD_THEMES.find((t) => t.id === id) ?? BOARD_THEMES[0]!
}

export function isThemeUnlocked(id: BoardThemeId, unlocked: ReadonlySet<AchievementId> = loadUnlockedAchievements()): boolean {
  const def = getBoardTheme(id)
  return def.unlock == null || unlocked.has(def.unlock)
}

export function loadSelectedThemeId(): BoardThemeId {
  try {
    const raw = localStorage.getItem(COSMETIC_KEY)
    return isThemeId(raw) ? raw : DEFAULT_THEME_ID
  } catch {
    return DEFAULT_THEME_ID
  }
}

/**
 * Active board finish. Cached so board drawing never touches localStorage per frame;
 * falls back to Slate Standard if the saved theme is no longer unlocked.
 */
export function getActiveBoardTheme(): BoardThemeDef {
  if (cachedId == null) {
    const selected = loadSelectedThemeId()
    cachedId = isThemeUnlocked(selected) ? selected : DEFAULT_THEME_ID
  }
  return getBoardTheme(cachedId)
}

/** Select an unlocked finish. Returns false when locked, unknown or storage is blocked. */
export function selectBoardTheme(id: BoardThemeId, unlocked?: ReadonlySet<AchievementId>): boolean {
  if (!isThemeId(id)) return false
  if (!isThemeUnlocked(id, unlocked)) return false
  try {
    localStorage.setItem(COSMETIC_KEY, id)
  } catch {
    return false
  }
  cachedId = id
  return true
}

/** Test helper: drop the in-memory selection cache. */
export function resetCosmeticCache(): void {
  cachedId = null
}
