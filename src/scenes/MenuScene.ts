import { DIFFICULTY_ORDER } from '../content/difficulty'
import { MODE_ORDER } from '../content/modes'
import type { DifficultyId, Scene, SceneContext, SceneData } from '../core/types'
import { drawMenu, menuDifficultyHitTest, menuHitTest } from '../systems/render'

export class MenuScene implements Scene {
  id = 'menu' as const
  private ctx!: SceneContext
  private hover = -1
  private difficulty: DifficultyId = 'normal'
  private hoverDiff = -1

  enter(_data?: SceneData): void {
    void _data
  }

  exit(): void {}

  update(_dt: number): void {
    void _dt
  }

  draw(): void {
    const { ctx, width, height } = this.ctx
    drawMenu(ctx, width, height, this.hover, this.difficulty, this.hoverDiff)
  }

  onPointerMove(x: number, y: number): void {
    this.hover = menuHitTest(x, y, this.ctx.width) ?? -1
    this.hoverDiff = menuDifficultyHitTest(x, y, this.ctx.width) ?? -1
  }

  onPointerDown(x: number, y: number, _button: number): void {
    void _button
    const diffHit = menuDifficultyHitTest(x, y, this.ctx.width)
    if (diffHit != null) {
      this.difficulty = DIFFICULTY_ORDER[diffHit]!
      return
    }
    const hit = menuHitTest(x, y, this.ctx.width)
    if (hit == null) return
    const mode = MODE_ORDER[hit]
    if (mode) this.ctx.goto('game', { mode, difficulty: this.difficulty })
  }

  onKeyDown(key: string): void {
    if (key === 'e' || key === 'E') {
      this.difficulty = 'easy'
      return
    }
    if (key === 'n' || key === 'N') {
      this.difficulty = 'normal'
      return
    }
    if (key === 'h' || key === 'H') {
      this.difficulty = 'hard'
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
