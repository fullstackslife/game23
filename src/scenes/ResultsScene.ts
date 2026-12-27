import { DIFFICULTIES } from '../content/difficulty'
import { MAPS, resolveRunMapId } from '../content/maps'
import { MODES } from '../content/modes'
import type { Scene, SceneContext, SceneData } from '../core/types'
import { sfxBack, sfxConfirm } from '../systems/audio'
import { drawResults, resultsButtonHit } from '../systems/render'
import { getHighScore, saveHighScore } from '../ui/scores'
import { ACHIEVEMENTS, loadUnlockedAchievements } from '../ui/achievements'
import { getDailyChallenge, saveDailyResult } from '../ui/daily'
import { portalAdBreak } from '../portal/portal'

export class ResultsScene implements Scene {
  id = 'results' as const
  private ctx!: SceneContext
  private data: SceneData = {}
  private highScore = 0
  private isNewHigh = false
  private replayPending = false

  enter(data?: SceneData): void {
    this.replayPending = false
    this.data = data ?? {}
    const mode = data?.mode ?? 'classic'
    const difficulty = data?.difficulty ?? 'normal'
    const score = data?.score ?? 0
    if (data?.daily) {
      const saved = saveDailyResult(data.daily, {
        score,
        wave: data.wave ?? 0,
        won: data.result === 'won',
        mode,
        mapId: data.mapId ?? resolveRunMapId(mode),
      })
      this.isNewHigh = saved.isNewBest
      this.highScore = saved.best
      return
    }
    this.isNewHigh = saveHighScore(mode, difficulty, score)
    this.highScore = getHighScore(mode, difficulty)
  }

  exit(): void {}

  update(_dt: number): void {
    void _dt
  }

  draw(): void {
    const mode = this.data.mode ?? 'classic'
    const mapName = this.data.mapId ? MAPS[this.data.mapId]?.name : undefined
    const modeBase = mapName ? `${MODES[mode].name} (${mapName})` : MODES[mode].name
    const modeName = this.data.daily ? `Daily Challenge · ${modeBase}` : modeBase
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
      daily: !!this.data.daily,
    })
  }

  private replay(): void {
    if (this.replayPending) return
    this.replayPending = true
    sfxConfirm()
    // Replay is a natural break before heading back into gameplay.
    void portalAdBreak().then(() => {
      this.replayPending = false
      if (this.data.daily) {
        // Always replay the current UTC daily (today's seed and board).
        const daily = getDailyChallenge()
        this.ctx.goto('game', {
          mode: daily.mode,
          difficulty: daily.difficulty,
          mapId: daily.mapId,
          daily: daily.meta,
        })
        return
      }
      this.ctx.goto('game', {
        mode: this.data.mode,
        difficulty: this.data.difficulty,
        mapId: this.data.mapId,
      })
    })
  }

  onPointerDown(x: number, y: number, _button: number): void {
    void _button
    const hit = resultsButtonHit(x, y, this.ctx.width, this.ctx.height)
    if (hit === 'replay') this.replay()
    else if (hit === 'menu') {
      sfxBack()
      this.ctx.goto('menu')
    }
  }

  onKeyDown(key: string): void {
    if (key === 'r' || key === 'R' || key === 'Enter') this.replay()
    else if (key === 'Escape' || key === ' ' || key === 'm' || key === 'M') {
      sfxBack()
      this.ctx.goto('menu')
    }
  }

  bind(context: SceneContext): void {
    this.ctx = context
  }
}
