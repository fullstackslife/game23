import { MODE_ORDER } from '../content/modes'
import type { Scene, SceneContext, SceneData } from '../core/types'
import { drawMenu, menuHitTest } from '../systems/render'

export class MenuScene implements Scene {
  id = 'menu' as const
  private ctx!: SceneContext
  private hover = -1

  enter(_data?: SceneData): void {
    void _data
  }

  exit(): void {}

  update(_dt: number): void {
    void _dt
  }

  draw(): void {
    const { ctx, width, height } = this.ctx
    drawMenu(ctx, width, height, this.hover)
  }

  onPointerMove(x: number, y: number): void {
    this.hover = menuHitTest(x, y, this.ctx.width) ?? -1
  }

  onPointerDown(x: number, y: number, _button: number): void {
    void _button
    const hit = menuHitTest(x, y, this.ctx.width)
    if (hit == null) return
    const mode = MODE_ORDER[hit]
    if (mode) this.ctx.goto('game', { mode })
  }

  onKeyDown(key: string): void {
    const num = parseInt(key, 10)
    if (num >= 1 && num <= MODE_ORDER.length) {
      const mode = MODE_ORDER[num - 1]
      if (mode) this.ctx.goto('game', { mode })
    }
  }

  bind(context: SceneContext): void {
    this.ctx = context
  }
}