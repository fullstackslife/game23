import { DIFFICULTY_ORDER } from '../content/difficulty'
import { MODE_ORDER } from '../content/modes'
import type { DifficultyId, ModeId, Scene, SceneContext, SceneData } from '../core/types'
import {
  drawMenu,
  menuAchievementStripHit,
  menuDifficultyHitTest,
  menuHitTest,
  type MenuMeta,
} from '../systems/render'
import { loadUnlockedAchievements } from '../ui/achievements'
import { getHighScore } from '../ui/scores'

export class MenuScene implements Scene {
  id = 'menu' as const
  private ctx!: SceneContext
  private hover = -1
  private difficulty: DifficultyId = 'normal'
  private hoverDiff = -1
  private meta: MenuMeta = { bests: {}, unlocked: new Set(), galleryOpen: false, hoverStrip: false }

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
    drawMenu(ctx, width, height, this.hover, this.difficulty, this.hoverDiff, this.meta)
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
    this.hover = menuHitTest(x, y, width) ?? -1
    this.hoverDiff = menuDifficultyHitTest(x, y, width) ?? -1
    this.meta.hoverStrip = menuAchievementStripHit(x, y, width, height)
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
    const diffHit = menuDifficultyHitTest(x, y, width)
    if (diffHit != null) {
      this.setDifficulty(DIFFICULTY_ORDER[diffHit]!)
      return
    }
    const hit = menuHitTest(x, y, width)
    if (hit == null) return
    const mode = MODE_ORDER[hit]
    if (mode) this.ctx.goto('game', { mode, difficulty: this.difficulty })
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
    const num = parseInt(key, 10)
    if (num >= 1 && num <= MODE_ORDER.length) {
      const mode = MODE_ORDER[num - 1]
      if (mode) this.ctx.goto('game', { mode, difficulty: this.difficulty })
    }
  }

  bind(context: SceneContext): void {
    this.ctx = context
  }
}
