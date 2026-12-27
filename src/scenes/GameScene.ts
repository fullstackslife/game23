import { canBuild, MAPS, resolveRunMapId } from '../content/maps'
import { MODES } from '../content/modes'
import { advanceTutorial, markTutorialDone } from '../content/tutorial'
import { isBriefingMode, markBriefingSeen } from '../content/briefings'
import { castAbility, updateAbilities } from '../systems/abilities'
import { cycleTowerPriority, TARGET_PRIORITY_LABELS } from '../systems/targeting'
import { hitTestAbilityBar } from '../ui/abilityBar'
import { TOWER_ORDER, TOWERS, towerStats } from '../content/towers'
import type { Scene, SceneContext, SceneData } from '../core/types'
import {
  isAudioMuted,
  primeAudio,
  sfxAchievement,
  sfxBack,
  sfxClick,
  sfxConfirm,
  sfxLowLives,
  sfxLose,
  sfxWin,
  toggleAudioMuted,
} from '../systems/audio'
import { updateCombat } from '../systems/combat'
import {
  applyUpgradePath,
  beginUpgrade,
  cancelUpgradeChoice,
  occupiedSet,
  selectBuildTower,
  tryPlaceTower,
  tryRepairTower,
  trySellTower,
  undoLastPlacement,
} from '../systems/economy'
import { updateJuice } from '../systems/juice'
import { chokePressure, isBuildPhase } from '../systems/mazing'
import { updateParticles } from '../systems/particles'
import { updatePathing } from '../systems/pathing'
import { updateAiOpponent } from '../systems/aiOpponent'
import {
  isVersus,
  selectTroop,
  setHudPanel,
  tryDispatchTroop,
  updateDuelEconomy,
  updateDuelPrep,
} from '../systems/duel'
import { updateCtf } from '../systems/ctf'
import {
  applySettingsHit,
  drawGame,
  settingsHitTest,
  TILE_FLASH_SECONDS,
  tutorialBannerHitTest,
} from '../systems/render'
import { createInitialState, skipPrep, updateBetweenWaves, updateWaves } from '../systems/waves'
import {
  achievementName,
  evaluateEndRunAchievements,
} from '../ui/achievements'
import { hitTestHud, hitTestPauseMenu, hudInfoCardHitTest, isInHud, screenToTile } from '../ui/hud'
import { isCompactLayout, maxHudScroll } from '../ui/layout'
import { loadSettings } from '../ui/settings'
import { showToast } from '../systems/juice'
import { portalAdBreak } from '../portal/portal'
import { troopOrderForMode } from '../content/troops'
import { clearSavedRun, loadAndRestoreRun, saveRun } from '../ui/runSave'

export class GameScene implements Scene {
  id = 'game' as const
  private ctx!: SceneContext
  private map = MAPS.openYard!
  private state = createInitialState('classic', undefined, MAPS.openYard!)
  private paintDragging = false
  private lastPaintKey = ''
  private warnedLowLives = false
  private finished = false
  private hudSwipeActive = false
  private hudSwipeStartX = 0
  private hudSwipeScrollAtStart = 0
  private hudSwipeMoved = false
  private pendingHudHit: ReturnType<typeof hitTestHud> = null
  private lastSavedKey = ''
  private breakPending = false

  enter(data?: SceneData): void {
    loadSettings()
    this.finished = false
    this.paintDragging = false
    this.lastPaintKey = ''
    this.warnedLowLives = false
    this.hudSwipeActive = false
    this.hudSwipeMoved = false
    this.pendingHudHit = null
    this.lastSavedKey = ''
    this.breakPending = false

    // Continue card: restore the saved run. Invalid or old saves fall back to a fresh Classic run.
    if (data?.resume) {
      const restored = loadAndRestoreRun()
      if (restored) {
        this.map = restored.map
        this.state = restored.state
        this.state.audioMuted = isAudioMuted()
        return
      }
    }

    const mode = data?.mode ?? 'classic'
    const difficulty = data?.difficulty ?? 'normal'
    const mapId = resolveRunMapId(mode, data?.mapId)
    const daily = data?.daily ? { date: data.daily.date, seed: data.daily.seed >>> 0 } : undefined
    this.map = MAPS[mapId] ?? MAPS.openYard!
    this.state = createInitialState(mode, mapId, this.map, difficulty, daily)
    this.state.audioMuted = isAudioMuted()
    clearSavedRun()
    this.autoSaveBuild()
  }

  exit(): void {
    this.clearPointerGesture()
  }

  /** True while the player is in real gameplay, not in a pause or menu overlay. */
  isGameplayActive(): boolean {
    if (this.finished) return false
    const s = this.state
    if (s.phase === 'won' || s.phase === 'lost') return false
    return !s.paused && !s.settingsOpen && !s.briefingOpen
  }

  /** Save the live run when the page is hidden, closed or navigated away. Never throws. */
  persistForLeave(): void {
    if (this.finished) return
    if (this.state.phase !== 'betweenWaves' && this.state.phase !== 'playing') return
    saveRun(this.state)
  }

  /** Key of the build-phase state worth saving; skips redundant writes. */
  private buildSaveKey(): string {
    const s = this.state
    const towers = s.towers
      .map(
        (t) =>
          `${t.id}:${t.owner}:${t.col}:${t.row}:${t.level}:${t.upgradePath ?? '-'}:${Math.round(t.hp)}:${t.priority}`,
      )
      .join(',')
    const versus = s.mode === 'duel' || s.mode === 'ctf'
    const ai = versus ? `|${s.aiGold}|${s.aiLives}|${s.playerCaptures}|${s.aiCaptures}` : ''
    const build =
      `|${s.unlockedTowers.join('.')}|${s.selectedTower ?? '-'}|${s.selectedTroop ?? '-'}|${s.hudPanel}` +
      `|${s.placeUndoStack.join('.')}`
    return `${s.phase}|${s.wave}|${s.waveActive ? 1 : 0}|${s.gold}|${s.lives}|${s.score}|${s.wavesCompleted}|${s.tutorialStep}|${s.tutorialDismissed ? 1 : 0}|${towers}${ai}${build}`
  }

  /** Save at BUILD/PREP whenever the player changes the board, buys, sells or upgrades. */
  private autoSaveBuild(): void {
    if (this.finished || this.state.briefingOpen || this.state.upgradeChoiceTowerId != null) return
    if (this.state.phase !== 'betweenWaves' || this.state.waveActive) return
    const key = this.buildSaveKey()
    if (key === this.lastSavedKey) return
    saveRun(this.state)
    this.lastSavedKey = key
  }

  /** Abandon the run without recording results (pause menu); save it so Continue can resume. */
  private quitToMenu(): void {
    if (!this.finished) this.persistForLeave()
    this.finished = true
    this.breakPending = false
    this.state.paused = false
    this.state.settingsOpen = false
    this.state.briefingOpen = false
    sfxBack()
    this.ctx.goto('menu')
  }

  private dismissBriefing(): void {
    if (!this.state.briefingOpen) return
    this.state.briefingOpen = false
    if (isBriefingMode(this.state.mode)) markBriefingSeen(this.state.mode)
    sfxConfirm()
  }

  private togglePause(): void {
    if (this.state.phase === 'won' || this.state.phase === 'lost') return
    if (this.state.briefingOpen) return
    if (this.state.paused) {
      // Leaving pause and heading back into gameplay is a natural ad break.
      if (this.breakPending) return
      this.breakPending = true
      sfxClick()
      void portalAdBreak().then(() => {
        this.breakPending = false
        if (this.finished) return
        this.state.paused = false
        this.paintDragging = false
        this.lastPaintKey = ''
        this.state.hudPinnedInfo = null
        this.state.hudHover = null
      })
      return
    }
    this.state.paused = true
    this.paintDragging = false
    this.lastPaintKey = ''
    this.state.hudPinnedInfo = null
    this.state.hudHover = null
    sfxClick()
  }

  private flashTile(col: number, row: number, ok: boolean): void {
    this.state.tileFlash = { col, row, ok, life: TILE_FLASH_SECONDS }
  }

  update(dt: number): void {
    this.state.audioMuted = isAudioMuted()
    const flash = this.state.tileFlash
    if (flash) {
      flash.life -= dt
      if (flash.life <= 0) this.state.tileFlash = null
    }
    if (this.state.settingsOpen || this.state.briefingOpen) return
    if (this.state.phase !== 'won' && this.state.phase !== 'lost' && !this.state.paused) {
      const step = dt * this.state.speed
      this.state.elapsed += step
      // Auto-start countdowns pause while the upgrade-path picker is open.
      const prepPaused = this.state.upgradeChoiceTowerId != null
      if (isVersus(this.state)) {
        if (!prepPaused) updateDuelPrep(this.state, step)
        updateDuelEconomy(this.state, step)
        updateAiOpponent(this.state, this.map, step)
        updateCtf(this.state, this.map, step)
      } else {
        if (!prepPaused) updateBetweenWaves(this.state, MODES[this.state.mode], step)
        updateWaves(this.state, this.map, MODES[this.state.mode], step)
      }
      updatePathing(this.state, this.map, step)
      updateCombat(this.state, this.map, step)
      updateAbilities(this.state, step)
      updateParticles(this.state, step)
      updateJuice(this.state, step)
      this.tickTutorialHints()
      if (!isVersus(this.state) && this.state.lives <= 5 && !this.warnedLowLives) {
        this.warnedLowLives = true
        if (!this.state.audioMuted) sfxLowLives()
        showToast(this.state, 'Lives critical!', 'error', 1.6)
      }
    }
    if (this.state.phase === 'won' || this.state.phase === 'lost') this.finishRun()
    else this.autoSaveBuild()
  }

  private finishRun(): void {
    if (this.finished) return
    this.finished = true
    clearSavedRun()
    const result = this.state.phase === 'won' ? 'won' : 'lost'
    if (!this.state.audioMuted) {
      if (result === 'won') sfxWin()
      else sfxLose()
    }
    const highestWave = this.state.waveActive
      ? this.state.wave + 1
      : this.state.wavesCompleted
    const unlocked = evaluateEndRunAchievements({
      won: result === 'won',
      mode: this.state.mode,
      mapId: this.state.mapId,
      difficulty: this.state.difficulty,
      wavesCompleted: this.state.wavesCompleted,
      highestWave,
      cleanWaves: this.state.cleanWaves,
      maxExtraRoute: this.state.maxExtraRoute,
      leaked: this.state.leakedThisRun,
      maxStreak: this.state.maxKillStreak,
      maxComboMul: this.state.maxComboMul,
      playerCaptures: this.state.playerCaptures,
      aiCaptures: this.state.aiCaptures,
    })
    if (unlocked.length && !this.state.audioMuted) sfxAchievement()
    this.ctx.goto('results', {
      mode: this.state.mode,
      difficulty: this.state.difficulty,
      mapId: this.state.mapId,
      result,
      score: this.state.score,
      wave: this.state.wavesCompleted,
      achievements: unlocked.map(achievementName),
      captures:
        this.state.mode === 'ctf'
          ? { player: this.state.playerCaptures, ai: this.state.aiCaptures }
          : undefined,
      daily: this.state.daily,
    })
  }

  draw(): void {
    drawGame(this.ctx.ctx, this.map, this.state)
  }

  onPointerMove(x: number, y: number): void {
    if (this.hudSwipeActive) {
      const dx = x - this.hudSwipeStartX
      if (Math.abs(dx) > 24) this.hudSwipeMoved = true
      if (this.hudSwipeMoved) {
        const step = Math.round(-dx / 72)
        const troops = isVersus(this.state) && this.state.hudPanel === 'troops'
        const orderLen = troops
          ? troopOrderForMode(this.state.mode).length
          : TOWER_ORDER.length
        const next = Math.max(0, Math.min(maxHudScroll(orderLen), this.hudSwipeScrollAtStart + step))
        if (troops) this.state.hudTroopScroll = next
        else this.state.hudTowerScroll = next
      }
      this.state.hoverCol = -1
      this.state.hoverRow = -1
      return
    }
    if (this.state.settingsOpen || this.state.paused || this.state.briefingOpen) {
      this.state.hudHover = null
      this.state.hoverCol = -1
      this.state.hoverRow = -1
      return
    }
    if (isInHud(y, this.map)) {
      this.state.hoverCol = -1
      this.state.hoverRow = -1
      const hit = hitTestHud(x, y, this.map, this.state)
      if (hit?.kind === 'towerType' && hit.towerType) {
        this.state.hudHover = { kind: 'tower', id: hit.towerType }
      } else if (hit?.kind === 'troopType' && hit.troopType) {
        this.state.hudHover = { kind: 'troop', id: hit.troopType }
      } else {
        this.state.hudHover = null
      }
      return
    }
    this.state.hudHover = null
    const { col, row } = screenToTile(this.map, x, y)
    this.state.hoverCol = col
    this.state.hoverRow = row
    if (this.paintDragging && !this.state.settingsOpen && this.state.selectedTower) {
      const key = `${col},${row}`
      if (key !== this.lastPaintKey && canBuild(this.map, col, row, occupiedSet(this.state))) {
        this.lastPaintKey = key
        if (tryPlaceTower(this.state, this.map, col, row)) this.flashTile(col, row, true)
      }
    }
  }

  onPointerLeave(): void {
    this.state.hudHover = null
    if (!this.paintDragging) {
      this.state.hoverCol = -1
      this.state.hoverRow = -1
    }
  }

  onPointerDown(x: number, y: number, _button: number, pointerType?: string): void {
    void _button
    primeAudio()
    if (this.state.phase === 'won' || this.state.phase === 'lost') return

    // First-time Duel / CTF briefing is modal: any click, Enter, or Esc dismisses it.
    if (this.state.briefingOpen) {
      this.dismissBriefing()
      return
    }

    // Touch info card: tapping the card closes it instead of placing / selecting underneath.
    if (
      !this.state.settingsOpen &&
      this.state.upgradeChoiceTowerId == null &&
      this.state.hudPinnedInfo &&
      hudInfoCardHitTest(x, y, this.map, this.state)
    ) {
      this.state.hudPinnedInfo = null
      sfxBack()
      return
    }

    if (this.state.settingsOpen) {
      const hit = settingsHitTest(x, y, this.map)
      if (hit === 'close' || hit == null) {
        this.state.settingsOpen = false
        sfxBack()
      } else {
        applySettingsHit(hit)
      }
      return
    }

    if (this.state.paused && !isInHud(y, this.map)) {
      const hit = hitTestPauseMenu(x, y, this.map)
      if (hit === 'resume') this.togglePause()
      else if (hit === 'menu') this.quitToMenu()
      return
    }

    if (
      this.state.upgradeChoiceTowerId == null &&
      tutorialBannerHitTest(x, y, this.map, this.state)
    ) {
      this.state.tutorialDismissed = true
      this.state.tutorialStep = 4
      markTutorialDone()
      sfxClick()
      return
    }

    if (this.state.upgradeChoiceTowerId == null) {
      const ability = hitTestAbilityBar(x, y, this.map, this.state)
      if (ability) {
        castAbility(this.state, this.map, ability)
        return
      }
    }

    const hudHit = hitTestHud(x, y, this.map, this.state)
    if (hudHit) {
      // The upgrade picker is modal: HUD controls below the map must not react behind it.
      if (this.state.upgradeChoiceTowerId != null && isInHud(y, this.map)) return
      if (hudHit.kind === 'mute') {
        this.state.audioMuted = toggleAudioMuted()
        sfxClick()
        return
      }
      if (hudHit.kind === 'settings') {
        this.state.settingsOpen = true
        this.state.hudHover = null
        this.state.hudPinnedInfo = null
        this.paintDragging = false
        this.lastPaintKey = ''
        sfxClick()
        return
      }
      if (hudHit.kind === 'pause') {
        this.togglePause()
        return
      }
      if (hudHit.kind === 'speed') {
        this.state.speed = this.state.speed === 1 ? 2 : 1
        sfxClick()
        return
      }
      if (hudHit.kind === 'undo') {
        undoLastPlacement(this.state, this.map)
        return
      }
      if (hudHit.kind === 'startWave') {
        skipPrep(this.state)
        return
      }
      const deferrable =
        isCompactLayout() &&
        (hudHit.kind === 'towerType' ||
          hudHit.kind === 'troopType' ||
          hudHit.kind === 'scrollLeft' ||
          hudHit.kind === 'scrollRight')
      if (deferrable) {
        this.pendingHudHit = hudHit
        this.hudSwipeActive = true
        this.hudSwipeMoved = false
        this.hudSwipeStartX = x
        this.hudSwipeScrollAtStart =
          this.state.hudPanel === 'troops' ? this.state.hudTroopScroll : this.state.hudTowerScroll
        this.state.hudPinnedInfo = null
        this.state.hudHover = null
        return
      }

      this.applyHudHit(hudHit, pointerType)
      return
    }

    if (this.state.upgradeChoiceTowerId != null) return
    // A map tap dismisses a pinned info card and proceeds with normal map input.
    this.state.hudPinnedInfo = null
    this.state.hudHover = null

    const { col, row } = screenToTile(this.map, x, y)
    this.state.hoverCol = col
    this.state.hoverRow = row
    const tower = this.state.towers.find((t) => t.col === col && t.row === row)
    if (tower) {
      if (isVersus(this.state) && tower.owner !== 'player') return
      this.state.selectedTowerId = tower.id
      this.state.selectedTower = null
      this.state.selectedTroop = null
      this.state.hudPanel = 'towers'
      this.paintDragging = false
      sfxClick()
      return
    }

    if (this.state.hudPanel !== 'troops' && this.state.selectedTower) {
      const buildable = canBuild(this.map, col, row, occupiedSet(this.state))
      const placed = buildable && tryPlaceTower(this.state, this.map, col, row)
      this.flashTile(col, row, placed)
      if (buildable) {
        this.paintDragging = true
        this.lastPaintKey = `${col},${row}`
      }
    }
  }

  onPointerUp(_x: number, _y: number, _button: number, pointerType?: string): void {
    void _x
    void _y
    void _button
    if (this.pendingHudHit && !this.hudSwipeMoved) {
      this.applyHudHit(this.pendingHudHit, pointerType)
    }
    this.clearPointerGesture()
    // Touch has no hover: drop the ghost and hover state once the finger lifts.
    if (pointerType === 'touch' || pointerType === 'pen') {
      this.state.hudHover = null
      this.state.hoverCol = -1
      this.state.hoverRow = -1
    }
  }

  onPointerCancel(_x: number, _y: number, _button: number): void {
    void _x
    void _y
    void _button
    // Drop deferred HUD actions - do not apply on cancel.
    this.clearPointerGesture()
  }

  private clearPointerGesture(): void {
    this.pendingHudHit = null
    this.paintDragging = false
    this.lastPaintKey = ''
    this.hudSwipeActive = false
    this.hudSwipeMoved = false
  }

  private applyHudHit(hudHit: NonNullable<ReturnType<typeof hitTestHud>>, pointerType?: string): void {
    const itemHit = hudHit.kind === 'towerType' || hudHit.kind === 'troopType'
    const sheet = hudHit.kind === 'scrollLeft' || hudHit.kind === 'scrollRight'
    const switchPanel = hudHit.kind === 'panelTowers' || hudHit.kind === 'panelTroops'
    if (!itemHit || (pointerType !== 'touch' && pointerType !== 'pen')) {
      this.state.hudPinnedInfo = null
    }
    if (sheet || switchPanel) this.state.hudHover = null
    if (hudHit.kind === 'panelTowers') {
      setHudPanel(this.state, 'towers')
      sfxClick()
    } else if (hudHit.kind === 'panelTroops') {
      setHudPanel(this.state, 'troops')
      sfxClick()
    } else if (hudHit.kind === 'towerType' && hudHit.towerType) {
      selectBuildTower(this.state, hudHit.towerType)
      sfxClick()
    } else if (hudHit.kind === 'troopType' && hudHit.troopType) {
      selectTroop(this.state, hudHit.troopType)
      sfxClick()
    } else if (hudHit.kind === 'dispatch' && this.state.selectedTroop) {
      tryDispatchTroop(this.state, this.map, 'player', this.state.selectedTroop)
    } else if (hudHit.kind === 'scrollLeft') {
      sfxClick()
      if (this.state.hudPanel === 'troops') {
        this.state.hudTroopScroll = Math.max(0, this.state.hudTroopScroll - 1)
      } else {
        this.state.hudTowerScroll = Math.max(0, this.state.hudTowerScroll - 1)
      }
    } else if (hudHit.kind === 'scrollRight') {
      sfxClick()
      if (this.state.hudPanel === 'troops') {
        const troopLen = troopOrderForMode(this.state.mode).length
        this.state.hudTroopScroll = Math.min(maxHudScroll(troopLen), this.state.hudTroopScroll + 1)
      } else {
        this.state.hudTowerScroll = Math.min(
          maxHudScroll(TOWER_ORDER.length),
          this.state.hudTowerScroll + 1,
        )
      }
    } else if (hudHit.kind === 'pathA' && hudHit.path && this.state.upgradeChoiceTowerId != null) {
      applyUpgradePath(this.state, this.state.upgradeChoiceTowerId, hudHit.path)
    } else if (hudHit.kind === 'pathB' && hudHit.path && this.state.upgradeChoiceTowerId != null) {
      applyUpgradePath(this.state, this.state.upgradeChoiceTowerId, hudHit.path)
    } else if (hudHit.kind === 'cancelChoice') {
      cancelUpgradeChoice(this.state)
      sfxBack()
    } else if (hudHit.kind === 'upgrade' && this.state.selectedTowerId != null) {
      beginUpgrade(this.state, this.state.selectedTowerId)
    } else if (hudHit.kind === 'repair' && this.state.selectedTowerId != null) {
      if (tryRepairTower(this.state, this.state.selectedTowerId)) sfxConfirm()
    } else if (hudHit.kind === 'priority' && this.state.selectedTowerId != null) {
      const next = cycleTowerPriority(this.state, this.state.selectedTowerId)
      if (next) {
        showToast(this.state, `Target: ${TARGET_PRIORITY_LABELS[next]}`, 'info', 0.8)
        sfxClick()
      }
    } else if (hudHit.kind === 'sell' && this.state.selectedTowerId != null) {
      trySellTower(this.state, this.map, this.state.selectedTowerId)
    }
    if (itemHit && (pointerType === 'touch' || pointerType === 'pen')) {
      if (hudHit.kind === 'towerType' && hudHit.towerType) {
        this.state.hudPinnedInfo = { kind: 'tower', id: hudHit.towerType }
      } else if (hudHit.kind === 'troopType' && hudHit.troopType) {
        this.state.hudPinnedInfo = { kind: 'troop', id: hudHit.troopType }
      }
    }
  }

  onWheel(deltaY: number, _x: number, y: number): void {
    if (this.state.briefingOpen || this.state.settingsOpen || this.state.paused) return
    if (!isInHud(y, this.map)) return
    this.state.hudHover = null
    this.state.hudPinnedInfo = null
    const troops = isVersus(this.state) && this.state.hudPanel === 'troops'
    if (deltaY > 0) {
      if (troops) {
        const troopLen = troopOrderForMode(this.state.mode).length
        this.state.hudTroopScroll = Math.min(
          maxHudScroll(troopLen),
          this.state.hudTroopScroll + 1,
        )
      } else {
        this.state.hudTowerScroll = Math.min(
          maxHudScroll(TOWER_ORDER.length),
          this.state.hudTowerScroll + 1,
        )
      }
    } else if (deltaY < 0) {
      if (troops) this.state.hudTroopScroll = Math.max(0, this.state.hudTroopScroll - 1)
      else this.state.hudTowerScroll = Math.max(0, this.state.hudTowerScroll - 1)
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
    this.state.hudPinnedInfo = null
    if (this.state.briefingOpen) {
      if (key === 'Escape' || key === 'Enter' || key === 'Return' || key === ' ') {
        this.dismissBriefing()
      }
      return
    }
    if (key === 'Escape') {
      if (this.state.settingsOpen) {
        this.state.settingsOpen = false
        sfxBack()
        return
      }
      if (this.state.upgradeChoiceTowerId != null) {
        cancelUpgradeChoice(this.state)
        sfxBack()
        return
      }
      if (!this.state.tutorialDismissed && this.state.tutorialStep < 4) {
        this.state.tutorialDismissed = true
        this.state.tutorialStep = 4
        markTutorialDone()
      }
      this.togglePause()
      return
    }
    if (this.state.paused && (key === 'q' || key === 'Q')) {
      this.quitToMenu()
      return
    }
    if (key === ',' || key === '<' || key === 'O' || key === 'o') {
      this.state.settingsOpen = !this.state.settingsOpen
      this.paintDragging = false
      this.lastPaintKey = ''
      if (this.state.settingsOpen) sfxClick()
      else sfxBack()
      return
    }
    if (this.state.settingsOpen) return
    if (this.state.upgradeChoiceTowerId != null) {
      // Modal owns A / B; Enter and Start must not bypass the picker.
      if (key === 'a' || key === 'A') applyUpgradePath(this.state, this.state.upgradeChoiceTowerId, 'a')
      else if (key === 'b' || key === 'B') {
        applyUpgradePath(this.state, this.state.upgradeChoiceTowerId, 'b')
      }
      return
    }
    if (key === 'q' || key === 'Q') {
      castAbility(this.state, this.map, 'rally')
      return
    }
    if (key === 'w' || key === 'W') {
      castAbility(this.state, this.map, 'frost')
      return
    }
    if (key === 'e' || key === 'E') {
      castAbility(this.state, this.map, 'strike')
      return
    }
    if ((key === 'z' || key === 'Z') && (isBuildPhase(this.state) || this.state.phase === 'betweenWaves')) {
      undoLastPlacement(this.state, this.map)
      return
    }
    if ((key === 'Enter' || key === 'Return') && this.state.phase === 'betweenWaves') {
      // Always end PREP/BUILD on Enter - even with Troops panel + selected troop.
      skipPrep(this.state)
      return
    }
    if (key === ' ' || key === 'Spacebar') {
      this.state.speed = this.state.speed === 1 ? 2 : 1
      sfxClick()
      return
    }
    if (key === 'm' || key === 'M') {
      this.state.audioMuted = toggleAudioMuted()
      sfxClick()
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
    if (key === 'f' || key === 'F') {
      if (this.state.selectedTowerId != null) {
        const next = cycleTowerPriority(this.state, this.state.selectedTowerId)
        if (next) {
          showToast(this.state, `Target: ${TARGET_PRIORITY_LABELS[next]}`, 'info', 0.8)
          sfxClick()
        }
      }
      return
    }
    if (isVersus(this.state)) {
      if (key === 't' || key === 'T') {
        this.state.hudHover = null
        this.state.hudPinnedInfo = null
        setHudPanel(this.state, 'towers')
        sfxClick()
        return
      }
      if (key === 'r' || key === 'R') {
        this.state.hudHover = null
        this.state.hudPinnedInfo = null
        setHudPanel(this.state, 'troops')
        sfxClick()
        return
      }
      if ((key === 'Enter' || key === 'd' || key === 'D') && this.state.selectedTroop) {
        tryDispatchTroop(this.state, this.map, 'player', this.state.selectedTroop)
        return
      }
    }
    const num = parseInt(key, 10)
    if (num >= 1 && num <= 9) {
      if (isVersus(this.state) && this.state.hudPanel === 'troops') {
        const troop = troopOrderForMode(this.state.mode)[num - 1]
        if (troop) {
          selectTroop(this.state, troop)
          sfxClick()
        }
        return
      }
      if (num <= TOWER_ORDER.length) {
        selectBuildTower(this.state, TOWER_ORDER[num - 1])
        sfxClick()
        return
      }
    }
  }

  bind(context: SceneContext): void {
    this.ctx = context
  }
}
