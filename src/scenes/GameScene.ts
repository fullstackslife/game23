import { MAPS, MAP_FOR_MODE } from '../content/maps'
import { MODES } from '../content/modes'
import { advanceTutorial, markTutorialDone } from '../content/tutorial'
import type { Scene, SceneContext, SceneData } from '../core/types'
import { chokePressure } from '../systems/mazing'
import { TOWERS, towerStats } from '../content/towers'
import { updateCombat } from '../systems/combat'
import {
  applyUpgradePath,
  beginUpgrade,
  cancelUpgradeChoice,
  occupiedSet,
  selectBuildTower,
  tryPlaceTower,
  trySellTower,
} from '../systems/economy'
import { updateParticles } from '../systems/particles'
import { updateJuice } from '../systems/juice'
import {
  isAudioMuted,
  primeAudio,
  sfxLose,
  sfxWin,
  toggleAudioMuted,
} from '../systems/audio'
import { updatePathing } from '../systems/pathing'
import { createInitialState, updateBetweenWaves, updateWaves } from '../systems/waves'
import { drawGame } from '../systems/render'
import {
  hitTestHud,
  isInHud,
  screenToTile,
} from '../ui/hud'
import { canBuild } from '../content/maps'
import { TOWER_ORDER } from '../content/towers'

export class GameScene implements Scene {
  id = 'game' as const
  private ctx!: SceneContext
  private map = MAPS.openYard!
  private state = createInitialState('classic', undefined, MAPS.openYard!)

  enter(data?: SceneData): void {
    const mode = data?.mode ?? 'classic'
    const difficulty = data?.difficulty ?? 'normal'
    const mapId = MAP_FOR_MODE[mode]
    this.map = MAPS[mapId] ?? MAPS.openYard!
    this.state = createInitialState(mode, mapId, this.map, difficulty)
    this.state.audioMuted = isAudioMuted()
    this.finished = false
    primeAudio()
  }

  exit(): void {}

  update(dt: number): void {
    if (this.state.phase !== 'won' && this.state.phase !== 'lost' && !this.state.paused) {
      const speed = this.state.speed
      const step = dt * speed
      this.state.elapsed += step

      updateBetweenWaves(this.state, MODES[this.state.mode], step)
      updateWaves(this.state, this.map, MODES[this.state.mode], step)
      updatePathing(this.state, this.map, step)
      updateCombat(this.state, this.map, step)
      updateParticles(this.state, step)
      updateJuice(this.state, step)
      this.tickTutorialHints()
    }

    if (this.state.phase === 'won' || this.state.phase === 'lost') {
      this.finishRun()
    }
  }

  private finished = false
  private finishRun(): void {
    if (this.finished) return
    this.finished = true
    const result = this.state.phase === 'won' ? 'won' : 'lost'
    if (!this.state.audioMuted) {
      if (result === 'won') sfxWin()
      else sfxLose()
    }
    this.ctx.goto('results', {
      mode: this.state.mode,
      result,
      score: this.state.score,
      wave: this.state.wavesCompleted,
    })
  }

  draw(): void {
    drawGame(this.ctx.ctx, this.map, this.state)
  }

  onPointerMove(x: number, y: number): void {
    if (isInHud(y, this.map)) {
      this.state.hoverCol = -1
      this.state.hoverRow = -1
      return
    }
    const { col, row } = screenToTile(this.map, x, y)
    this.state.hoverCol = col
    this.state.hoverRow = row
  }

  onPointerDown(x: number, y: number, _button: number): void {
    void _button
    primeAudio()
    if (this.state.phase === 'won' || this.state.phase === 'lost') return

    const hudHit = hitTestHud(x, y, this.map, this.state)
    if (hudHit) {
      if (hudHit.kind === 'mute') {
        this.state.audioMuted = toggleAudioMuted()
        return
      }
      if (hudHit.kind === 'towerType' && hudHit.towerType) {
        selectBuildTower(this.state, hudHit.towerType)
      } else if (hudHit.kind === 'scrollLeft') {
        this.state.hudTowerScroll = Math.max(0, this.state.hudTowerScroll - 1)
      } else if (hudHit.kind === 'scrollRight') {
        this.state.hudTowerScroll = Math.min(
          Math.max(0, TOWER_ORDER.length - 5),
          this.state.hudTowerScroll + 1,
        )
      } else if (hudHit.kind === 'pathA' && hudHit.path && this.state.upgradeChoiceTowerId != null) {
        applyUpgradePath(this.state, this.state.upgradeChoiceTowerId, hudHit.path)
      } else if (hudHit.kind === 'pathB' && hudHit.path && this.state.upgradeChoiceTowerId != null) {
        applyUpgradePath(this.state, this.state.upgradeChoiceTowerId, hudHit.path)
      } else if (hudHit.kind === 'cancelChoice') {
        cancelUpgradeChoice(this.state)
      } else if (hudHit.kind === 'upgrade' && this.state.selectedTowerId != null) {
        beginUpgrade(this.state, this.state.selectedTowerId)
      } else if (hudHit.kind === 'sell' && this.state.selectedTowerId != null) {
        trySellTower(this.state, this.map, this.state.selectedTowerId)
      }
      return
    }

    if (this.state.upgradeChoiceTowerId != null) return

    const { col, row } = screenToTile(this.map, x, y)
    const tower = this.state.towers.find((t) => t.col === col && t.row === row)
    if (tower) {
      this.state.selectedTowerId = tower.id
      this.state.selectedTower = null
      return
    }

    if (this.state.selectedTower && canBuild(this.map, col, row, occupiedSet(this.state))) {
      tryPlaceTower(this.state, this.map, col, row)
    }
  }

  onWheel(deltaY: number, _x: number, y: number): void {
    if (!isInHud(y, this.map)) return
    if (deltaY > 0) {
      this.state.hudTowerScroll = Math.min(
        Math.max(0, TOWER_ORDER.length - 5),
        this.state.hudTowerScroll + 1,
      )
    } else if (deltaY < 0) {
      this.state.hudTowerScroll = Math.max(0, this.state.hudTowerScroll - 1)
    }
  }

  private tickTutorialHints(): void {
    if (this.state.tutorialDismissed || this.state.tutorialStep >= 3) return
    for (const tower of this.state.towers) {
      const def = TOWERS[tower.type]
      if (def.kind === 'support') continue
      const stats = towerStats(def, tower.level, tower.upgradePath)
      if (chokePressure(this.state, this.map, tower, stats.range).active) {
        advanceTutorial(this.state, 3)
        break
      }
    }
  }

  onKeyDown(key: string): void {
    if (key === 'Escape') {
      if (this.state.upgradeChoiceTowerId != null) {
        cancelUpgradeChoice(this.state)
        return
      }
      if (!this.state.tutorialDismissed && this.state.tutorialStep < 4) {
        this.state.tutorialDismissed = true
        this.state.tutorialStep = 4
        markTutorialDone()
        return
      }
      if (this.state.phase !== 'won' && this.state.phase !== 'lost') {
        this.state.paused = !this.state.paused
      }
      return
    }
    if (key === ' ' || key === 'Spacebar') {
      this.state.speed = this.state.speed === 1 ? 2 : 1
      return
    }
    if (key === 'm' || key === 'M') {
      this.state.audioMuted = toggleAudioMuted()
      return
    }
    if (key === 'u' || key === 'U') {
      if (this.state.selectedTowerId != null) beginUpgrade(this.state, this.state.selectedTowerId)
      return
    }
    if (key === 's' || key === 'S') {
      if (this.state.selectedTowerId != null) trySellTower(this.state, this.map, this.state.selectedTowerId)
      return
    }
    const num = parseInt(key, 10)
    if (num >= 1 && num <= TOWER_ORDER.length) {
      selectBuildTower(this.state, TOWER_ORDER[num - 1])
      return
    }
    if (this.state.upgradeChoiceTowerId != null) {
      if (key === 'a' || key === 'A') applyUpgradePath(this.state, this.state.upgradeChoiceTowerId, 'a')
      if (key === 'b' || key === 'B') applyUpgradePath(this.state, this.state.upgradeChoiceTowerId, 'b')
    }
  }

  bind(context: SceneContext): void {
    this.ctx = context
  }
}