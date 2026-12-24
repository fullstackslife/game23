import type { ModeId } from '../core/types'
import { ABILITY_BY_ID } from './abilities'
import { CTF_DROP_RETURN_SECONDS } from './ctf'
import { DUEL_INCOME_INTERVAL } from './duel'

export type BriefingMode = 'duel' | 'ctf'

const STORAGE_PREFIX = 'game23-briefing-v1-'

export interface ModeBriefing {
  title: string
  subtitle: string
  lines: string[]
}

const RALLY = ABILITY_BY_ID.rally
const FROST = ABILITY_BY_ID.frost
const STRIKE = ABILITY_BY_ID.strike
const INCOME_LINE = `Passive income arrives every ${DUEL_INCOME_INTERVAL}s (Income timer). ${RALLY.name} ${RALLY.key}, ${FROST.name} ${FROST.key}, and ${STRIKE.name} ${STRIKE.key} are ready during the bout.`

export const MODE_BRIEFINGS: Record<BriefingMode, ModeBriefing> = {
  duel: {
    title: 'Duel',
    subtitle: 'Race the AI to break its base',
    lines: [
      'Build towers on your left half. Start Bout when ready; build and rebuild during the bout.',
      'Send troops from the Troops panel (T / R). Towers and troops trade fire across the mid-line.',
      INCOME_LINE,
      'Repair damaged towers from the selected-tower bar; repairs cost less during PREP.',
      'Leak troops into the enemy portal to cut AI base HP. Base HP shows at both portals.',
    ],
  },
  ctf: {
    title: 'Capture the Flag',
    subtitle: 'Steal their flag — first to 3 captures',
    lines: [
      'Send troops to grab the enemy flag and escort it back to your portal.',
      `A dropped flag returns home after ${CTF_DROP_RETURN_SECONDS}s. The map timer shows the countdown; touch it with a friendly troop to return it early.`,
      'Flag carriers show an arrow toward their goal. Base capture progress is shown at both portals.',
      'Towers can be destroyed — select one and press Repair (cheaper during PREP).',
      INCOME_LINE,
    ],
  },
}

export function isBriefingMode(mode: ModeId): mode is BriefingMode {
  return mode === 'duel' || mode === 'ctf'
}

/** True once the player has dismissed the first-time briefing for this mode. */
export function loadBriefingSeen(mode: BriefingMode): boolean {
  try {
    return localStorage.getItem(STORAGE_PREFIX + mode) === '1'
  } catch {
    // No storage (tests / blocked storage): keep normal tests quiet and do not nag.
    return true
  }
}

export function markBriefingSeen(mode: BriefingMode): void {
  try {
    localStorage.setItem(STORAGE_PREFIX + mode, '1')
  } catch {
    /* ignore */
  }
}

export function briefingFor(mode: ModeId): ModeBriefing | null {
  return isBriefingMode(mode) ? MODE_BRIEFINGS[mode] : null
}
