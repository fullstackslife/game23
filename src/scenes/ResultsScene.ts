import { DIFFICULTIES } from '../content/difficulty'
import { MODES } from '../content/modes'
import type { Scene, SceneContext, SceneData } from '../core/types'
import { drawResults, resultsMenuButtonHit } from '../systems/render'
import { getHighScore, saveHighScore } from '../ui/scores'
import { ACHIEVEMENTS, loadUnlockedAchievements } from '../ui/achievements'

export class ResultsScene implements Scene {
  id = 'results' as const
  private ctx!: SceneContext
  private data: SceneData = {}
  private highScore = 0
  private isNewHigh = false

  enter(data?: SceneData): void {
    this.data = data ?? {}
    const mode = data?.mode ?? 'classic'
    const difficulty = data?.difficulty ?? 'normal'
    const score = data?.score ?? 0
    this.isNewHigh = saveHighScore(mode, difficulty, score)
    this.highScore = getHighScore(mode, difficulty)
  }

  exit(): void {}

  update(_dt: number): void {
    void _dt
  }

  draw(): void {
    const mode = this.data.mode ?? 'classic'
    const modeName = MODES[mode].name
    const diff = this.data.difficulty ? DIFFICULTIES[this.data.difficulty].name : ''
    drawResults(this.ctx.ctx, this.ctx.width, this.ctx.height, {
      won: this.data.result === 'won',
      score: this.data.score ?? 0,
      wave: this.data.wave ?? 0,
      highScore: this.highScore,
      isNewHigh: this.isNewHigh,
      modeName: diff ? `${modeName} · ${diff}` : modeName,
      captures: this.data.captures,
      newAchievements: this.data.achievements ?? [],
      unlockedCount: loadUnlockedAchievements().size,
      totalAchievements: ACHIEVEMENTS.length,
    })
  }

  onPointerDown(x: number, y: number, _button: number): void {
    void _button
    if (resultsMenuButtonHit(x, y, this.ctx.width, this.ctx.height)) {
      this.ctx.goto('menu')
    }
  }

  onKeyDown(key: string): void {
    if (key === 'Enter' || key === 'Escape' || key === ' ') this.ctx.goto('menu')
  }

  bind(context: SceneContext): void {
    this.ctx = context
  }
}
