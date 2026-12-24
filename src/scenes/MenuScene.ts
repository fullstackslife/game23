import { DIFFICULTY_ORDER } from '../content/difficulty'
import { CLASSIC_MAP_IDS } from '../content/maps'
import { MODE_ORDER } from '../content/modes'
import type { DifficultyId, ModeId, Scene, SceneContext, SceneData } from '../core/types'
import {
  drawMenu,
  menuAchievementStripHit,
  menuDifficultyHitTest,
  menuHitTest,
  menuMapPickerHitTest,
  type MenuMeta,
} from '../systems/render'
import { loadUnlockedAchievements } from '../ui/achievements'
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
  private meta: MenuMeta = { bests: {}, unlocked: new Set(), galleryOpen: false, hoverStrip: false }
  private classicMapIdx = loadClassicMapIndex()
  private hoverMapPicker = false

  enter(_data?: SceneData): void {
    void _data
    this.meta.galleryOpen = false
    this.meta.unlocked = loadUnlockedAchievements()
    this.refreshBests()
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

  private setDifficulty(d: DifficultyId): void {
    this.difficulty = d
    this.refreshBests()
  }

  onPointerMove(x: number, y: number): void {
    if (this.meta.galleryOpen) return
    const { width, height } = this.ctx
    this.hover = menuHitTest(x, y, width, height) ?? -1
    this.hoverDiff = menuDifficultyHitTest(x, y, width, height) ?? -1
    this.meta.hoverStrip = menuAchievementStripHit(x, y, width, height)
    this.hoverMapPicker = menuMapPickerHitTest(x, y, width, height) != null
  }

  onPointerDown(x: number, y: number, _button: number): void {
    void _button
    if (this.meta.galleryOpen) {
      this.meta.galleryOpen = false
      return
    }
    const { width, height } = this.ctx
    if (menuAchievementStripHit(x, y, width, height)) {
      this.meta.galleryOpen = true
      this.meta.hoverStrip = false
      this.hover = -1
      this.hoverDiff = -1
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
      }
      return
    }
    if (key === 'a' || key === 'A') {
      this.meta.galleryOpen = true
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
  }

  private start(mode: ModeId): void {
    const mapId = mode === 'classic' ? CLASSIC_MAP_IDS[this.classicMapIdx] : undefined
    this.ctx.goto('game', { mode, difficulty: this.difficulty, mapId })
  }

  bind(context: SceneContext): void {
    this.ctx = context
  }
}
