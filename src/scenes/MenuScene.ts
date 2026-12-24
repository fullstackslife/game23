import { DIFFICULTY_ORDER } from '../content/difficulty'
import { CLASSIC_MAP_IDS } from '../content/maps'
import { MODE_ORDER } from '../content/modes'
import type { DifficultyId, ModeId, Scene, SceneContext, SceneData } from '../core/types'
import {
  drawMenu,
  menuAchievementStripHit,
  menuCosmeticHitTest,
  menuDifficultyHitTest,
  menuHitTest,
  menuMapPickerHitTest,
  menuRewardsTabHit,
  menuUtilityHitTest,
  type MenuMeta,
} from '../systems/render'
import { sfxBack, sfxClick, sfxConfirm } from '../systems/audio'
import { loadUnlockedAchievements } from '../ui/achievements'
import { getActiveBoardTheme, selectBoardTheme } from '../ui/cosmetics'
import { getDailyBest, getDailyChallenge } from '../ui/daily'
import { getSavedRunSummary, isSavedRunForDaily } from '../ui/runSave'
import { getHighScore } from '../ui/scores'

const CLASSIC_MAP_KEY = 'game23-classic-map-v1'

function loadClassicMapIndex(): number {
  try {
    const idx = CLASSIC_MAP_IDS.indexOf(localStorage.getItem(CLASSIC_MAP_KEY) ?? '')
    return idx >= 0 ? idx : 0
  } catch {
    return 0
  }
}

function saveClassicMapIndex(idx: number): void {
  try {
    localStorage.setItem(CLASSIC_MAP_KEY, CLASSIC_MAP_IDS[idx]!)
  } catch {
    /* storage unavailable */
  }
}

export class MenuScene implements Scene {
  id = 'menu' as const
  private ctx!: SceneContext
  private hover = -1
  private difficulty: DifficultyId = 'normal'
  private hoverDiff = -1
  private meta: MenuMeta = {
    bests: {},
    unlocked: new Set(),
    galleryOpen: false,
    rewardsTab: 'achievements',
    cosmeticId: 'slate',
    hoverStrip: false,
    hoverUtility: null,
    savedRun: null,
    daily: null,
  }
  private classicMapIdx = loadClassicMapIndex()
  private hoverMapPicker = false

  enter(_data?: SceneData): void {
    void _data
    this.meta.galleryOpen = false
    this.meta.rewardsTab = 'achievements'
    this.meta.unlocked = loadUnlockedAchievements()
    this.meta.cosmeticId = getActiveBoardTheme().id
    this.meta.hoverUtility = null
    this.hover = -1
    this.hoverDiff = -1
    this.hoverMapPicker = false
    this.refreshBests()
    this.refreshExtras()
  }

  exit(): void {}

  update(_dt: number): void {
    void _dt
  }

  draw(): void {
    const { ctx, width, height } = this.ctx
    drawMenu(ctx, width, height, this.hover, this.difficulty, this.hoverDiff, {
      ...this.meta,
      classicMapId: CLASSIC_MAP_IDS[this.classicMapIdx]!,
      hoverMapPicker: this.hoverMapPicker,
    })
  }

  private refreshBests(): void {
    const bests: Partial<Record<ModeId, number>> = {}
    for (const mode of MODE_ORDER) bests[mode] = getHighScore(mode, this.difficulty)
    this.meta.bests = bests
  }

  /** Refresh the Continue card and today's Daily Challenge summary. */
  private refreshExtras(): void {
    const saved = getSavedRunSummary()
    this.meta.savedRun = saved
    const ch = getDailyChallenge()
    const best = getDailyBest(ch.date)
    this.meta.daily = {
      date: ch.date,
      mode: ch.mode,
      mapId: ch.mapId,
      difficulty: ch.difficulty,
      best: best?.bestScore ?? 0,
      resume: !!saved?.daily && saved.daily.date === ch.date,
    }
  }

  private setDifficulty(d: DifficultyId): void {
    this.difficulty = d
    this.refreshBests()
    sfxClick()
  }

  private startDaily(): void {
    const ch = getDailyChallenge()
    sfxConfirm()
    if (isSavedRunForDaily(ch.date)) {
      this.ctx.goto('game', { resume: true })
      return
    }
    this.ctx.goto('game', {
      mode: ch.mode,
      difficulty: ch.difficulty,
      mapId: ch.mapId,
      daily: ch.meta,
    })
  }

  onPointerMove(x: number, y: number): void {
    if (this.meta.galleryOpen) return
    const { width, height } = this.ctx
    this.hover = menuHitTest(x, y, width, height) ?? -1
    this.hoverDiff = menuDifficultyHitTest(x, y, width, height) ?? -1
    this.meta.hoverStrip = menuAchievementStripHit(x, y, width, height)
    this.meta.hoverUtility = menuUtilityHitTest(x, y, width, height)
    this.hoverMapPicker = menuMapPickerHitTest(x, y, width, height) != null
  }

  onPointerDown(x: number, y: number, _button: number): void {
    void _button
    const { width, height } = this.ctx
    if (this.meta.galleryOpen) {
      const tab = menuRewardsTabHit(x, y, width, height, this.meta.rewardsTab ?? 'achievements')
      if (tab) {
        this.meta.rewardsTab = tab
        sfxClick()
        return
      }
      if (this.meta.rewardsTab === 'cosmetics') {
        const id = menuCosmeticHitTest(x, y, width, height)
        if (id) {
          if (selectBoardTheme(id, this.meta.unlocked)) {
            this.meta.cosmeticId = id
            sfxConfirm()
          } else {
            sfxClick()
          }
          return
        }
      }
      this.meta.galleryOpen = false
      sfxBack()
      return
    }
    const utility = menuUtilityHitTest(x, y, width, height)
    if (utility === 'continue') {
      if (this.meta.savedRun) {
        sfxConfirm()
        this.ctx.goto('game', { resume: true })
      }
      return
    }
    if (utility === 'daily') {
      this.startDaily()
      return
    }
    if (menuAchievementStripHit(x, y, width, height)) {
      this.meta.galleryOpen = true
      this.meta.rewardsTab = 'achievements'
      this.meta.hoverStrip = false
      this.hover = -1
      this.hoverDiff = -1
      sfxClick()
      return
    }
    const mapHit = menuMapPickerHitTest(x, y, width, height)
    if (mapHit != null) {
      this.cycleClassicMap(mapHit)
      return
    }
    const diffHit = menuDifficultyHitTest(x, y, width, height)
    if (diffHit != null) {
      this.setDifficulty(DIFFICULTY_ORDER[diffHit]!)
      return
    }
    const hit = menuHitTest(x, y, width, height)
    if (hit == null) return
    const mode = MODE_ORDER[hit]
    if (mode) this.start(mode)
  }

  onKeyDown(key: string): void {
    if (this.meta.galleryOpen) {
      if (key === 'Escape' || key === 'a' || key === 'A' || key === 'Enter' || key === ' ') {
        this.meta.galleryOpen = false
        sfxBack()
        return
      }
      if (key === 'c' || key === 'C') {
        this.meta.rewardsTab = 'cosmetics'
        sfxClick()
      }
      return
    }
    if (key === 'a' || key === 'A') {
      this.meta.galleryOpen = true
      this.meta.rewardsTab = 'achievements'
      sfxClick()
      return
    }
    if (key === 'c' || key === 'C') {
      this.meta.galleryOpen = true
      this.meta.rewardsTab = 'cosmetics'
      sfxClick()
      return
    }
    if (key === 'e' || key === 'E') {
      this.setDifficulty('easy')
      return
    }
    if (key === 'n' || key === 'N') {
      this.setDifficulty('normal')
      return
    }
    if (key === 'h' || key === 'H') {
      this.setDifficulty('hard')
      return
    }
    if (key === '[' || key === ']') {
      this.cycleClassicMap(key === '[' ? -1 : 1)
      return
    }
    const num = parseInt(key, 10)
    if (num >= 1 && num <= MODE_ORDER.length) {
      const mode = MODE_ORDER[num - 1]
      if (mode) this.start(mode)
    }
  }

  private cycleClassicMap(dir: -1 | 1): void {
    const n = CLASSIC_MAP_IDS.length
    this.classicMapIdx = (this.classicMapIdx + dir + n) % n
    saveClassicMapIndex(this.classicMapIdx)
    sfxClick()
  }

  private start(mode: ModeId): void {
    const mapId = mode === 'classic' ? CLASSIC_MAP_IDS[this.classicMapIdx] : undefined
    sfxConfirm()
    this.ctx.goto('game', { mode, difficulty: this.difficulty, mapId })
  }

  bind(context: SceneContext): void {
    this.ctx = context
  }
}
