import type { GameState } from '../core/types'

export const TUTORIAL_STORAGE_KEY = 'game23-tutorial-v1'

export type TutorialStep = 0 | 1 | 2 | 3 | 4

export const TUTORIAL_COPY: Record<Exclude<TutorialStep, 4>, string> = {
  0: 'BUILD: place cheap Basics to bend the dirt road — don’t seal IN→OUT',
  1: 'Watch Route (+N). Towers covering detour tiles pay a maze bonus on wave clear',
  2: 'Put DPS at the choke. A thin ring means the choke buff is active',
  3: 'Upgrade / Sell on the HUD (U / S). Better sell refund during BUILD',
}

export function shouldShowTutorial(state: GameState): boolean {
  return state.mode === 'classic' && state.tutorialStep < 4 && !state.tutorialDismissed
}

export function tutorialTip(state: GameState): string | null {
  if (!shouldShowTutorial(state)) return null
  if (state.tutorialStep >= 4) return null
  return TUTORIAL_COPY[state.tutorialStep as 0 | 1 | 2 | 3]
}

export function loadTutorialDone(): boolean {
  try {
    return localStorage.getItem(TUTORIAL_STORAGE_KEY) === '1'
  } catch {
    return false
  }
}

export function markTutorialDone(): void {
  try {
    localStorage.setItem(TUTORIAL_STORAGE_KEY, '1')
  } catch {
    /* ignore */
  }
}

export function advanceTutorial(state: GameState, to: TutorialStep | number): void {
  if (state.tutorialDismissed) return
  if (to > state.tutorialStep) state.tutorialStep = to
  if (state.tutorialStep >= 4) {
    state.tutorialDismissed = true
    markTutorialDone()
  }
}
