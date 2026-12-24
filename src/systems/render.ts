import { ENEMIES, waveCountScale } from '../content/enemies'
import { canBuild, MAP_FOR_MODE, MAPS, tileAt } from '../content/maps'
import { isTowerUnlocked } from '../content/unlocks'
import { DIFFICULTIES, DIFFICULTY_ORDER } from '../content/difficulty'
import { getWave, MODE_ORDER, MODES } from '../content/modes'
import { tutorialTip } from '../content/tutorial'
import { TOWERS, towerStats } from '../content/towers'
import { ABILITY_BY_ID } from '../content/abilities'
import { briefingFor } from '../content/briefings'
import { CTF_DROP_RETURN_SECONDS } from '../content/ctf'
import { shakeOffset } from './juice'
import { occupiedSet } from './economy'
import {
  canPlaceWithoutBlocking,
  computeRoute,
  emptyBlockSet,
  findSpawnExit,
  tileCenter,
  towerBlockSetWithExtra,
  type GridCell,
} from './pathfind'
import {
  drawEnemyShape,
  drawLaserBeam,
  drawProjectileShape,
  drawSplashRing,
  drawTowerIcon,
  enemyVisualRadius,
} from './silhouettes'
import { canvasHeight, drawHud } from '../ui/hud'
import { abilityBarRects } from '../ui/abilityBar'
import {
  getMenuCardLayout,
  hudHeight,
  isCompactLayout,
  touchCanvasPx,
  type MenuCardLayout,
  type MenuRect,
} from '../ui/layout'
import { drawMapSceneArt } from './mapScene'
import { mapLook } from './mapLooks'
import { FONT_DISPLAY, FONT_UI, THEME } from '../ui/theme'
import { syncAudioSettings } from './audio'
import { getSettings, updateSettings, type GameSettings } from '../ui/settings'
import { chokePressure, isDefendPhase, isBuildPhase } from './mazing'
import { takeSuppressedSplash } from './juice'
import { effectiveComboMul } from '../content/duel'
import { canBuildOnSide, isCtf, isVersus } from './duel'
import {
  drawAirCorridor,
  drawPortal,
  drawRouteChevrons,
  drawStaticTerrain,
  hexA,
  pathPalette,
  type PathPalette,
} from './terrain'
import { ACHIEVEMENTS, achievementName, achievementProgress, type AchievementId } from '../ui/achievements'
import { BOARD_THEMES, getActiveBoardTheme, isThemeUnlocked, type BoardThemeId } from '../ui/cosmetics'
import { dailyDateLabel } from '../ui/daily'
import type { SavedRunSummary } from '../ui/runSave'
import { waveMatchupHints, type MatchupHintKind } from './damage'
import type { DifficultyId, EnemyId, FlagState, GameState, MapDef, ModeId } from '../core/types'

export type RewardsTab = 'achievements' | 'cosmetics'

export interface MenuDailyInfo {
  date: string
  mode: ModeId
  mapId: string
  difficulty: DifficultyId
  best: number
  /** True when today's Daily Challenge already has a saved run to resume. */
  resume?: boolean
}

export interface MenuMeta {
  /** Personal best per mode for the selected difficulty. */
  bests: Partial<Record<ModeId, number>>
  unlocked: ReadonlySet<AchievementId>
  galleryOpen: boolean
  rewardsTab?: RewardsTab
  cosmeticId?: BoardThemeId
  hoverStrip: boolean
  hoverUtility?: 'continue' | 'daily' | null
  savedRun?: SavedRunSummary | null
  daily?: MenuDailyInfo | null
  classicMapId?: string
  hoverMapPicker?: boolean
}

export function clearFrame(ctx: CanvasRenderingContext2D, width: number, height: number): void {
  ctx.fillStyle = '#0d0f14'
  ctx.fillRect(0, 0, width, height)
}

/** Path stroke on build tiles only — avoids thick bars through IN/OUT portal art. */
function routePolylineOnBuildTiles(map: MapDef, cells: GridCell[]): { x: number; y: number }[] {
  const buildCells = cells.filter((c) => tileAt(map, c.col, c.row) === 'build')
  if (buildCells.length >= 2) {
    return buildCells.map((c) => tileCenter(map, c.col, c.row))
  }
  if (cells.length >= 2) {
    return cells.map((c) => tileCenter(map, c.col, c.row))
  }
  return []
}

export function drawGame(ctx: CanvasRenderingContext2D, map: MapDef, state: GameState): void {
  const shake = shakeOffset(state)
  ctx.save()
  if (shake.x !== 0 || shake.y !== 0) {
    ctx.translate(shake.x, shake.y)
  }
  drawMap(ctx, map, state)
  drawTileFlash(ctx, map, state)
  drawPlacementGhost(ctx, map, state)
  drawSupportAuras(ctx, state)
  drawTowers(ctx, map, state)
  drawLaserBeams(ctx, state)
  drawEnemies(ctx, map, state)
  drawFlags(ctx, map, state)
  drawProjectiles(ctx, state, map)
  drawParticles(ctx, state)
  drawFloatTexts(ctx, state)
  drawWaveBanner(ctx, map, state)
  drawPlacementToast(ctx, map, state)
  drawCombatPhaseChip(ctx, map, state)
  drawTutorialBanner(ctx, map, state)
  drawWavePreview(ctx, map, state)
  drawComboChip(ctx, map, state)
  drawBossFlash(ctx, map, state)
  drawLowLivesFrame(ctx, map, state)
  ctx.restore()
  drawLeakVignette(ctx, map, state)
  drawBaseStatus(ctx, map, state)
  drawAbilityFx(ctx, state)
  drawAbilityBar(ctx, map, state)
  drawHud(ctx, map, state)
  if (state.settingsOpen) drawSettingsOverlay(ctx, map)
  if (state.briefingOpen) drawBriefingOverlay(ctx, map, state)
}

function drawWavePreview(ctx: CanvasRenderingContext2D, map: MapDef, state: GameState): void {
  if (!isBuildPhase(state) && state.phase !== 'betweenWaves') return
  const mode = MODES[state.mode]
  const wave = getWave(mode, state.wave)
  if (!wave) return
  const w = map.cols * map.tileSize
  const counts = new Map<string, number>()
  const waveNum = state.wave + 1
  for (const s of wave.spawns) {
    const n = waveCountScale(mode.id, waveNum, s.count)
    counts.set(s.enemy, (counts.get(s.enemy) ?? 0) + n)
  }
  const entries = [...counts.entries()].slice(0, 6)
  if (!entries.length) return
  const boxW = Math.min(w - 24, 28 + entries.length * 52)
  const bx = 12
  const by = map.rows * map.tileSize - 44
  drawMatchupChips(ctx, state, counts, bx, by - 6, w - 12)
  ctx.save()
  ctx.fillStyle = 'rgba(10, 14, 22, 0.82)'
  ctx.strokeStyle = 'rgba(93, 173, 226, 0.35)'
  roundRect(ctx, bx, by, boxW, 34, 8)
  ctx.fill()
  ctx.stroke()
  ctx.fillStyle = '#7a879c'
  ctx.font = '10px "IBM Plex Sans", system-ui, sans-serif'
  ctx.textAlign = 'left'
  ctx.fillText('NEXT', bx + 8, by + 12)
  let x = bx + 42
  for (const [id, n] of entries) {
    const def = ENEMIES[id as keyof typeof ENEMIES]
    if (!def) continue
    ctx.fillStyle = def.color
    ctx.beginPath()
    ctx.arc(x, by + 20, 7, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = '#a8b3c6'
    ctx.font = '11px "IBM Plex Sans", system-ui, sans-serif'
    ctx.fillText(`×${n}`, x + 10, by + 24)
    x += 52
  }
  ctx.restore()
}

const MATCHUP_CHIP_BG: Record<MatchupHintKind, string> = {
  use: 'rgba(39, 174, 96, 0.9)',
  air: 'rgba(52, 152, 219, 0.9)',
  resist: 'rgba(192, 57, 43, 0.88)',
}

/** Weak/resist teaching chips sitting on top of the NEXT strip; `bottom` is the chip row's baseline edge. */
function drawMatchupChips(
  ctx: CanvasRenderingContext2D,
  state: GameState,
  counts: Map<string, number>,
  left: number,
  bottom: number,
  right: number,
): void {
  const compact = isCompactLayout()
  const spawns = [...counts.entries()].map(([enemy, count]) => ({ enemy: enemy as EnemyId, count }))
  const hints = waveMatchupHints(spawns, state.unlockedTowers, compact ? 2 : 3)
  if (!hints.length) return
  ctx.save()
  const chipH = compact ? 26 : 18
  const padX = compact ? 10 : 7
  const gap = 6
  ctx.font = compact ? 'bold 15px "IBM Plex Sans", system-ui, sans-serif' : 'bold 11px "IBM Plex Sans", system-ui, sans-serif'
  ctx.textAlign = 'left'
  ctx.textBaseline = 'middle'
  const y = bottom - chipH
  let x = left
  for (const hint of hints) {
    const label = compact ? hint.short : hint.text
    const cw = ctx.measureText(label).width + padX * 2
    if (x + cw > right) break
    ctx.fillStyle = MATCHUP_CHIP_BG[hint.kind]
    roundRect(ctx, x, y, cw, chipH, chipH / 2)
    ctx.fill()
    ctx.strokeStyle = 'rgba(255,255,255,0.18)'
    ctx.lineWidth = 1
    ctx.stroke()
    ctx.fillStyle = '#fff'
    ctx.fillText(label, x + padX, y + chipH / 2 + 0.5)
    x += cw + gap
  }
  ctx.restore()
}

function drawComboChip(ctx: CanvasRenderingContext2D, map: MapDef, state: GameState): void {
  const shown = effectiveComboMul(state.comboMul, state.mode)
  if (shown <= 1 || state.killStreakTimer <= 0) return
  const w = map.cols * map.tileSize
  ctx.save()
  ctx.fillStyle = 'rgba(243, 156, 18, 0.9)'
  roundRect(ctx, w / 2 - 40, 8, 80, 22, 6)
  ctx.fill()
  ctx.fillStyle = '#1a1200'
  ctx.font = 'bold 12px "IBM Plex Sans", system-ui, sans-serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(`COMBO x${shown % 1 ? shown.toFixed(2) : shown}`, w / 2, 19)
  ctx.restore()
}

function drawBossFlash(ctx: CanvasRenderingContext2D, map: MapDef, state: GameState): void {
  if (state.bossFlash <= 0) return
  const w = map.cols * map.tileSize
  const h = map.rows * map.tileSize
  ctx.fillStyle = `rgba(255, 80, 40, ${Math.min(0.35, state.bossFlash * 0.4)})`
  ctx.fillRect(0, 0, w, h)
}

function drawLowLivesFrame(ctx: CanvasRenderingContext2D, map: MapDef, state: GameState): void {
  // CTF tracks captures, not base HP — ignore the difficulty lives floor.
  if (isCtf(state) || state.lives > 5) return
  const w = map.cols * map.tileSize
  const h = map.rows * map.tileSize
  const a = 0.15 + Math.sin(state.lowLivesPulse) * 0.1
  ctx.strokeStyle = `rgba(231, 76, 60, ${a})`
  ctx.lineWidth = 4
  ctx.strokeRect(2, 2, w - 4, h - 4)
}

const SETTINGS_ROW_COUNT = 6

type SettingsHit =
  | 'musicDown'
  | 'musicUp'
  | 'soundDown'
  | 'soundUp'
  | 'autoStart'
  | 'particles'
  | 'path'
  | 'heatmap'
  | 'close'

const SETTINGS_ROW_KINDS: SettingsHit[] = ['musicDown', 'soundDown', 'autoStart', 'particles', 'path', 'heatmap']

function settingsBox(map: MapDef): {
  boxW: number
  boxH: number
  bx: number
  by: number
  rowH: number
  gap: number
  titleH: number
  footerH: number
  compact: boolean
} {
  const w = map.cols * map.tileSize
  const h = map.rows * map.tileSize
  const compact = isCompactLayout()
  if (!compact) {
    const boxW = 380
    const rowH = 32
    const gap = 10
    const titleH = 58
    const footerH = 42
    const boxH = titleH + SETTINGS_ROW_COUNT * rowH + (SETTINGS_ROW_COUNT - 1) * gap + 16 + footerH
    return {
      boxW,
      boxH,
      bx: (w - boxW) / 2,
      by: Math.max(16, (h - boxH) / 2),
      rowH,
      gap,
      titleH,
      footerH,
      compact: false,
    }
  }

  const boxW = Math.min(w - 24, 520)
  const maxBoxH = Math.max(280, h - 24)
  const titleH = 56
  const footerH = Math.max(touchCanvasPx(48, w), 56)
  const gap = 8
  const chrome = titleH + footerH + 20 + gap * (SETTINGS_ROW_COUNT - 1)
  const idealRow = Math.max(touchCanvasPx(44, w), 64)
  const rowH = Math.max(38, Math.min(idealRow, Math.floor((maxBoxH - chrome) / SETTINGS_ROW_COUNT)))
  const boxH = Math.min(maxBoxH, chrome + rowH * SETTINGS_ROW_COUNT)
  return {
    boxW,
    boxH,
    bx: (w - boxW) / 2,
    by: Math.max(8, (h - boxH) / 2),
    rowH,
    gap,
    titleH,
    footerH,
    compact: true,
  }
}

export function settingsHitTest(x: number, y: number, map: MapDef): SettingsHit | null {
  const { boxW, boxH, bx, by, rowH, gap, titleH, footerH } = settingsBox(map)
  if (x < bx || x > bx + boxW || y < by || y > by + boxH) return 'close'
  const closeTop = by + boxH - footerH
  if (y >= closeTop && y <= by + boxH) return 'close'

  for (let i = 0; i < SETTINGS_ROW_KINDS.length; i++) {
    const top = by + titleH + i * (rowH + gap)
    const bottom = Math.min(top + rowH, closeTop - 2)
    if (y < top || y > bottom) continue
    const kind = SETTINGS_ROW_KINDS[i]!
    if (kind === 'musicDown' || kind === 'soundDown') {
      return (x < bx + boxW / 2 ? kind : kind.replace('Down', 'Up')) as SettingsHit
    }
    return kind
  }
  return null
}

function drawSettingsOverlay(ctx: CanvasRenderingContext2D, map: MapDef): void {
  const w = map.cols * map.tileSize
  const h = map.rows * map.tileSize
  const s = getSettings()
  const { boxW, boxH, bx, by, rowH, gap, titleH, footerH, compact } = settingsBox(map)
  ctx.fillStyle = 'rgba(4, 7, 12, 0.7)'
  ctx.fillRect(0, 0, w, h + hudHeight(h, w))
  ctx.save()
  ctx.shadowColor = 'rgba(0, 0, 0, 0.5)'
  ctx.shadowBlur = 24
  ctx.shadowOffsetY = 8
  const bg = ctx.createLinearGradient(0, by, 0, by + boxH)
  bg.addColorStop(0, THEME.slate800)
  bg.addColorStop(1, THEME.slate900)
  ctx.fillStyle = bg
  roundRect(ctx, bx, by, boxW, boxH, 14)
  ctx.fill()
  ctx.restore()
  ctx.strokeStyle = THEME.brassLine
  ctx.lineWidth = 1.5
  roundRect(ctx, bx, by, boxW, boxH, 14)
  ctx.stroke()
  ctx.fillStyle = THEME.brass
  roundRect(ctx, bx + 16, by + 1, boxW - 32, 3, 1.5)
  ctx.fill()
  ctx.fillStyle = THEME.brassHi
  ctx.font = compact ? `700 32px ${FONT_DISPLAY}` : `700 22px ${FONT_DISPLAY}`
  ctx.textAlign = 'left'
  ctx.textBaseline = 'alphabetic'
  ctx.fillText('SETTINGS', bx + 20, by + (compact ? 40 : 34))
  ctx.fillStyle = THEME.textMuted
  ctx.font = compact ? `600 13px ${FONT_UI}` : `600 11px ${FONT_UI}`
  ctx.textAlign = 'right'
  ctx.fillText('AUDIO · GAME', bx + boxW - 20, by + (compact ? 37 : 32))

  const labelFont = compact ? `600 22px ${FONT_UI}` : `600 13px ${FONT_UI}`
  const valueFont = compact ? `700 21px ${FONT_UI}` : `700 12px ${FONT_UI}`
  const rows: { label: string; value: string; volume?: number }[] = [
    { label: 'Music', value: `${Math.round(s.musicVolume * 100)}%  (− / +)`, volume: s.musicVolume },
    { label: 'Sound', value: `${Math.round(s.soundVolume * 100)}%  (− / +)`, volume: s.soundVolume },
    { label: 'Auto-start waves', value: s.autoStartWaves ? 'on' : 'off (manual)' },
    { label: 'Particles', value: s.particleDensity },
    { label: 'Path style', value: s.pathStyle },
    { label: 'Route heatmap', value: s.showHeatmap ? 'on' : 'off' },
  ]
  rows.forEach((row, i) => {
    const top = by + titleH + i * (rowH + gap)
    ctx.fillStyle = THEME.slate750
    ctx.strokeStyle = THEME.border
    ctx.lineWidth = 1
    roundRect(ctx, bx + 16, top, boxW - 32, rowH, 8)
    ctx.fill()
    ctx.stroke()
    const ty = top + rowH / 2 - (row.volume != null ? rowH * 0.1 : 0)
    ctx.textBaseline = 'middle'
    ctx.textAlign = 'left'
    ctx.fillStyle = THEME.text
    ctx.font = labelFont
    ctx.fillText(row.label, bx + 28, ty, boxW * 0.45)
    ctx.textAlign = 'right'
    ctx.fillStyle = row.volume != null ? THEME.brassHi : THEME.textSoft
    ctx.font = valueFont
    ctx.fillText(row.value, bx + boxW - 28, ty, boxW * 0.48)
    if (row.volume != null) {
      const barX = bx + 28
      const barW = boxW - 56
      const barY = top + rowH - (compact ? 13 : 8)
      const barH = compact ? 5 : 3
      ctx.fillStyle = THEME.slate600
      roundRect(ctx, barX, barY, barW, barH, barH / 2)
      ctx.fill()
      if (row.volume > 0) {
        ctx.fillStyle = THEME.brass
        roundRect(ctx, barX, barY, Math.max(barH, barW * row.volume), barH, barH / 2)
        ctx.fill()
      }
    }
  })

  const closeTop = by + boxH - footerH
  ctx.fillStyle = THEME.slate700
  ctx.strokeStyle = THEME.brassLine
  ctx.lineWidth = 1.2
  roundRect(ctx, bx + 16, closeTop + 6, boxW - 32, footerH - 12, 8)
  ctx.fill()
  ctx.stroke()
  ctx.textAlign = 'center'
  ctx.fillStyle = THEME.text
  ctx.font = compact ? `700 22px ${FONT_UI}` : `700 13px ${FONT_UI}`
  ctx.textBaseline = 'middle'
  ctx.fillText(compact ? 'Close' : 'Click rows to cycle · Close', bx + boxW / 2, closeTop + footerH / 2)
  ctx.textBaseline = 'alphabetic'
}

export function applySettingsHit(hit: ReturnType<typeof settingsHitTest>): void {
  const s = getSettings()
  if (hit === 'musicDown') updateSettings({ musicVolume: Math.max(0, s.musicVolume - 0.1) })
  if (hit === 'musicUp') updateSettings({ musicVolume: Math.min(1, s.musicVolume + 0.1) })
  if (hit === 'soundDown') updateSettings({ soundVolume: Math.max(0, s.soundVolume - 0.1) })
  if (hit === 'soundUp') updateSettings({ soundVolume: Math.min(1, s.soundVolume + 0.1) })
  if (hit === 'autoStart') updateSettings({ autoStartWaves: !s.autoStartWaves })
  if (hit === 'particles') {
    const order: GameSettings['particleDensity'][] = ['high', 'low', 'off']
    const i = order.indexOf(s.particleDensity)
    updateSettings({ particleDensity: order[(i + 1) % order.length]! })
  }
  if (hit === 'path') {
    updateSettings({ pathStyle: s.pathStyle === 'default' ? 'colorblind' : 'default' })
  }
  if (hit === 'heatmap') updateSettings({ showHeatmap: !s.showHeatmap })
  syncAudioSettings()
}

function drawLeakVignette(ctx: CanvasRenderingContext2D, map: MapDef, state: GameState): void {
  if (state.leakFlash <= 0) return
  const w = map.cols * map.tileSize
  const h = map.rows * map.tileSize
  const a = Math.min(0.32, state.leakFlash * 0.28)
  const g = ctx.createRadialGradient(w / 2, h / 2, h * 0.2, w / 2, h / 2, h * 0.75)
  g.addColorStop(0, 'rgba(0,0,0,0)')
  g.addColorStop(1, `rgba(180, 30, 30, ${a})`)
  ctx.fillStyle = g
  ctx.fillRect(0, 0, w, h)
}

function tutorialBannerRect(map: MapDef): { x: number; y: number; w: number; h: number } {
  const w = map.cols * map.tileSize
  const compact = isCompactLayout()
  return {
    x: 12,
    y: compact ? 28 : 40,
    w: w - 24,
    h: compact ? 56 : 36,
  }
}

export function tutorialBannerHitTest(
  x: number,
  y: number,
  map: MapDef,
  state: GameState,
): boolean {
  if (!tutorialTip(state)) return false
  const r = tutorialBannerRect(map)
  return x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h
}

function drawTutorialBanner(ctx: CanvasRenderingContext2D, map: MapDef, state: GameState): void {
  const tip = tutorialTip(state)
  if (!tip) return
  const r = tutorialBannerRect(map)
  const compact = isCompactLayout()
  ctx.save()
  ctx.fillStyle = 'rgba(10, 15, 23, 0.9)'
  ctx.strokeStyle = THEME.brassLine
  ctx.lineWidth = 1.5
  roundRect(ctx, r.x, r.y, r.w, r.h, 8)
  ctx.fill()
  ctx.stroke()
  ctx.fillStyle = THEME.text
  ctx.font = compact ? '14px "IBM Plex Sans", system-ui, sans-serif' : '13px "IBM Plex Sans", system-ui, sans-serif'
  ctx.textAlign = 'left'
  ctx.textBaseline = 'middle'
  const tipY = compact ? r.y + r.h / 2 - 8 : r.y + r.h / 2
  ctx.fillText(tip, r.x + 12, tipY, r.w - 24)
  ctx.fillStyle = '#7a879c'
  ctx.font = compact ? '12px "IBM Plex Sans", system-ui, sans-serif' : '11px "IBM Plex Sans", system-ui, sans-serif'
  if (compact) {
    ctx.textAlign = 'left'
    ctx.fillText('Tap tip to dismiss', r.x + 12, r.y + r.h - 14)
  } else {
    ctx.textAlign = 'right'
    ctx.fillText('Tip · Esc pauses', r.x + r.w - 12, tipY)
  }
  ctx.restore()
}

function drawCombatPhaseChip(ctx: CanvasRenderingContext2D, map: MapDef, state: GameState): void {
  if (state.paused || !isDefendPhase(state)) return
  const w = map.cols * map.tileSize
  ctx.save()
  ctx.fillStyle = 'rgba(192, 57, 43, 0.82)'
  ctx.strokeStyle = 'rgba(255,255,255,0.2)'
  const pw = 88
  const ph = 24
  const px = w - pw - 10
  const py = 8
  roundRect(ctx, px, py, pw, ph, 6)
  ctx.fill()
  ctx.stroke()
  ctx.fillStyle = '#fff'
  ctx.font = 'bold 12px "IBM Plex Sans", system-ui, sans-serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText('DEFEND', px + pw / 2, py + ph / 2)
  if (state.daily) {
    // Keep the Daily Challenge visible during waves too, beside the DEFEND chip.
    const dw = 64
    const dx = px - dw - 6
    ctx.fillStyle = 'rgba(52, 116, 138, 0.86)'
    ctx.strokeStyle = 'rgba(180, 232, 246, 0.35)'
    roundRect(ctx, dx, py, dw, ph, 6)
    ctx.fill()
    ctx.stroke()
    ctx.fillStyle = '#dff4fb'
    ctx.fillText('DAILY', dx + dw / 2, py + ph / 2)
  }
  ctx.restore()
}

function drawFloatTexts(ctx: CanvasRenderingContext2D, state: GameState): void {
  for (const f of state.floatTexts) {
    const a = Math.max(0, f.life / f.maxLife)
    ctx.save()
    ctx.globalAlpha = a
    ctx.fillStyle = f.color
    ctx.font = `bold ${Math.round(13 * f.scale)}px "IBM Plex Sans", system-ui, sans-serif`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.shadowColor = 'rgba(0,0,0,0.85)'
    ctx.shadowBlur = 4
    ctx.fillText(f.text, f.x, f.y)
    ctx.restore()
  }
}

function drawWaveBanner(ctx: CanvasRenderingContext2D, map: MapDef, state: GameState): void {
  if (state.elapsed >= state.waveBannerUntil || state.waveBannerNum <= 0) return
  const w = map.cols * map.tileSize
  const mapH = map.rows * map.tileSize
  const t = state.waveBannerUntil - state.elapsed
  const fadeIn = Math.min(1, (2.1 - t) / 0.25)
  const fadeOut = Math.min(1, t / 0.45)
  const alpha = fadeIn * fadeOut
  const scale = 0.85 + fadeIn * 0.15
  ctx.save()
  ctx.globalAlpha = alpha * 0.95
  ctx.fillStyle = 'rgba(0,0,0,0.35)'
  ctx.fillRect(0, mapH * 0.22, w, mapH * 0.18)
  ctx.fillStyle = '#e9edf5'
  ctx.font = `700 ${Math.round(44 * scale)}px "Barlow Condensed", "IBM Plex Sans", system-ui, sans-serif`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.shadowColor = 'rgba(0,0,0,0.7)'
  ctx.shadowBlur = 10
  ctx.fillText(`Wave ${state.waveBannerNum}`, w / 2, mapH * 0.31)
  ctx.fillStyle = '#d9c27a'
  ctx.font = '14px "IBM Plex Sans", system-ui, sans-serif'
  ctx.shadowBlur = 0
  ctx.fillText('Enemies incoming', w / 2, mapH * 0.36)
  ctx.restore()
}

function drawMap(ctx: CanvasRenderingContext2D, map: MapDef, state: GameState): void {
  const { tileSize } = map
  const versus = isVersus(state)
  const pal = pathPalette(getSettings().pathStyle)

  drawStaticTerrain(ctx, map, versus)
  drawBoardFinish(ctx, map)
  drawPathHeatmap(ctx, map, state, pal)

  const ends = findSpawnExit(map)
  if (ends && state.enemies.some((e) => e.hp > 0 && ENEMIES[e.type].traits?.flying)) {
    // Flyers ignore towers but still path around rocks — follow the terrain-only route.
    const air = computeRoute(map, emptyBlockSet())
    if (air && air.path.length >= 2) {
      drawAirCorridor(ctx, air.path, state.elapsed)
    }
  }

  const routeStroke = routePolylineOnBuildTiles(map, state.routeCells)
  drawRouteRoad(ctx, routeStroke, pal, tileSize, state.elapsed)

  if (ends) {
    drawPortal(ctx, map, ends.spawn.col, ends.spawn.row, 'spawn', state.elapsed, pal, versus)
    drawPortal(ctx, map, ends.exit.col, ends.exit.row, 'exit', state.elapsed, pal, versus)
  }
}

/** Cheap cosmetic board finish: one colour wash, one light sheen and a thin themed rim. */
function drawBoardFinish(ctx: CanvasRenderingContext2D, map: MapDef): void {
  const theme = getActiveBoardTheme()
  if (!theme.wash) return
  const w = map.cols * map.tileSize
  const h = map.rows * map.tileSize
  ctx.save()
  ctx.fillStyle = theme.wash
  ctx.fillRect(0, 0, w, h)
  if (theme.sheen) {
    const sheen = ctx.createLinearGradient(0, 0, w, h)
    sheen.addColorStop(0, theme.sheen)
    sheen.addColorStop(0.48, 'rgba(0, 0, 0, 0)')
    sheen.addColorStop(1, 'rgba(0, 0, 0, 0)')
    ctx.fillStyle = sheen
    ctx.fillRect(0, 0, w, h)
  }
  ctx.strokeStyle = theme.accent + '66'
  ctx.lineWidth = 2
  ctx.strokeRect(1, 1, w - 2, h - 2)
  ctx.strokeStyle = theme.accent + 'cc'
  ctx.lineWidth = 2.5
  const k = 14
  for (const [cx, cy, dx, dy] of [
    [5, 5, 1, 1],
    [w - 5, 5, -1, 1],
    [5, h - 5, 1, -1],
    [w - 5, h - 5, -1, -1],
  ] as const) {
    ctx.beginPath()
    ctx.moveTo(cx + dx * k, cy)
    ctx.lineTo(cx, cy)
    ctx.lineTo(cx, cy + dy * k)
    ctx.stroke()
  }
  ctx.restore()
}

/**
 * Main route: a warm dirt road with a dark curb and marching chevrons.
 * Orthogonal segments stay round-joined so corners read as one continuous path.
 */
function drawRouteRoad(
  ctx: CanvasRenderingContext2D,
  path: { x: number; y: number }[],
  pal: PathPalette,
  ts: number,
  elapsed: number,
): void {
  if (path.length < 2) return
  const stroke = (width: number, color: string, dash: number[] = []) => {
    ctx.save()
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    ctx.beginPath()
    ctx.moveTo(path[0]!.x, path[0]!.y)
    for (let i = 1; i < path.length; i++) ctx.lineTo(path[i]!.x, path[i]!.y)
    if (dash.length) ctx.setLineDash(dash)
    ctx.strokeStyle = color
    ctx.lineWidth = width
    ctx.stroke()
    ctx.restore()
  }

  // Drop shadow, dark curb, shaded edge, sunlit dirt, soft center highlight.
  stroke(ts * 0.58, 'rgba(0, 0, 0, 0.42)')
  stroke(ts * 0.5, '#211b12')
  stroke(ts * 0.43, pal.dashed ? '#6f5c3c' : '#806a47')
  stroke(ts * 0.37, pal.dashed ? '#7b6644' : '#a0885d')
  stroke(ts * 0.22, pal.dashed ? 'rgba(230, 159, 0, 0.16)' : 'rgba(255, 238, 196, 0.12)')

  if (pal.dashed) {
    // Colorblind cue: bold dashed centerline in the route accent.
    stroke(ts * 0.085, pal.routeSolid, [ts * 0.2, ts * 0.17])
  }

  // Dark under-chevrons keep direction readable on light dirt.
  drawRouteChevrons(ctx, path, elapsed, 4.9, 'rgba(22, 15, 7, 0.6)', 27, 3.6)
  drawRouteChevrons(ctx, path, elapsed, 4.6, pal.dashed ? '#fff4dc' : 'rgba(255, 247, 220, 0.96)', 27, 1.9)
}

/** Coverage-aware route tint: warm gaps where no tower reaches, faint cool wash where covered. */
function drawPathHeatmap(
  ctx: CanvasRenderingContext2D,
  map: MapDef,
  state: GameState,
  pal: PathPalette,
): void {
  if (!getSettings().showHeatmap) return
  const cells = state.routeCells
  if (cells.length < 2) return
  const ts = map.tileSize
  const guns: { x: number; y: number; r2: number }[] = []
  for (const t of state.towers) {
    const def = TOWERS[t.type]
    if (def.kind === 'support' || t.hp <= 0) continue
    // Heatmap is ground-route coverage — air-only guns (Flak) do not cover it.
    if (def.targeting === 'air') continue
    const r = towerStats(def, t.level, t.upgradePath).range
    guns.push({ x: t.x, y: t.y, r2: r * r })
  }
  ctx.save()
  for (const c of cells) {
    if (tileAt(map, c.col, c.row) !== 'build') continue
    const cx = c.col * ts + ts / 2
    const cy = c.row * ts + ts / 2
    let cover = 0
    for (const g of guns) {
      if ((g.x - cx) ** 2 + (g.y - cy) ** 2 <= g.r2) cover++
    }
    if (cover === 0) {
      ctx.fillStyle = `rgba(${pal.heat}, 0.11)`
      ctx.fillRect(c.col * ts + 4, c.row * ts + 4, ts - 8, ts - 8)
      if (guns.length > 0) {
        ctx.fillStyle = `rgba(${pal.heat}, 0.55)`
        ctx.beginPath()
        ctx.arc(cx, cy, 2, 0, Math.PI * 2)
        ctx.fill()
      }
    } else {
      ctx.fillStyle = `rgba(132, 196, 224, ${Math.min(0.11, 0.035 + cover * 0.018)})`
      ctx.fillRect(c.col * ts + 4, c.row * ts + 4, ts - 8, ts - 8)
    }
  }
  ctx.restore()
}

function drawPlacementToast(ctx: CanvasRenderingContext2D, map: MapDef, state: GameState): void {
  if (!state.placementToast || state.elapsed > state.placementToastUntil) return
  const w = map.cols * map.tileSize
  const remain = state.placementToastUntil - state.elapsed
  const alpha = Math.min(1, remain / 0.35, (state.placementToastUntil - state.elapsed + 0.5) / 0.5)
  const kind = state.placementToastKind
  const bg =
    kind === 'error' ? 'rgba(192, 57, 43, 0.92)' : kind === 'success' ? 'rgba(39, 174, 96, 0.9)' : 'rgba(52, 73, 94, 0.9)'
  const text = state.placementToast
  ctx.save()
  ctx.globalAlpha = alpha
  ctx.font = 'bold 13px "IBM Plex Sans", system-ui, sans-serif'
  const tw = ctx.measureText(text).width + 28
  const th = 30
  const tx = (w - tw) / 2
  const tipOpen = !!tutorialTip(state)
  const compact = isCompactLayout()
  let ty = tipOpen ? (compact ? 92 : 86) : map.rows * map.tileSize * 0.12
  if (state.phase === 'betweenWaves') {
    const chipTop = tipOpen ? (compact ? 128 : 122) : 10
    const chipH = compact ? 78 : 64
    ty = chipTop + chipH + 8
  }
  ctx.fillStyle = bg
  roundRect(ctx, tx, ty, tw, th, 8)
  ctx.fill()
  ctx.strokeStyle = 'rgba(255,255,255,0.15)'
  ctx.stroke()
  ctx.fillStyle = '#fff'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(text, w / 2, ty + th / 2)
  ctx.restore()
}

export const TILE_FLASH_SECONDS = 0.35

function drawTileFlash(ctx: CanvasRenderingContext2D, map: MapDef, state: GameState): void {
  const f = state.tileFlash
  if (!f || f.life <= 0) return
  const ts = map.tileSize
  const t = f.life / TILE_FLASH_SECONDS
  const grow = (1 - t) * ts * 0.18
  ctx.save()
  ctx.globalAlpha = Math.min(1, t * 1.4)
  const pal = pathPalette(getSettings().pathStyle)
  const tone = f.ok ? pal.ok : pal.bad
  ctx.fillStyle = hexA(tone, 0.3)
  ctx.fillRect(f.col * ts, f.row * ts, ts, ts)
  ctx.strokeStyle = tone
  ctx.lineWidth = 3
  ctx.strokeRect(f.col * ts - grow, f.row * ts - grow, ts + grow * 2, ts + grow * 2)
  ctx.restore()
}

function drawPlacementGhost(ctx: CanvasRenderingContext2D, map: MapDef, state: GameState): void {
  if (state.selectedTowerId != null || !state.selectedTower) return
  if (state.hoverCol < 0 || state.hoverRow < 0) return
  const def = TOWERS[state.selectedTower]
  const stats = towerStats(def, 1, null)
  const ts = map.tileSize
  const col = state.hoverCol
  const row = state.hoverRow
  // Never draw the ghost over an existing tower or non-build terrain (e.g. right after placing).
  if (tileAt(map, col, row) !== 'build') return
  if (occupiedSet(state).has(`${col},${row}`)) return
  const x = col * ts + ts / 2
  const y = row * ts + ts / 2
  const pal = pathPalette(getSettings().pathStyle)
  const unlocked = isTowerUnlocked(state.unlockedTowers, state.selectedTower)
  const sideOk = !isVersus(state) || canBuildOnSide('player', col)
  const onBuild = canBuild(map, col, row, new Set())
  const routeOk = onBuild && sideOk && canPlaceWithoutBlocking(map, state, col, row)
  const ok = unlocked && state.gold >= def.cost && routeOk
  const tone = ok ? pal.ok : pal.bad

  ctx.save()
  ctx.fillStyle = hexA(tone, ok ? 0.16 : 0.17)
  ctx.fillRect(col * ts, row * ts, ts, ts)
  if (onBuild && sideOk && !routeOk) {
    ctx.fillStyle = hexA(pal.bad, 0.26)
    ctx.fillRect(col * ts, row * ts, ts, ts)
  }
  ctx.strokeStyle = hexA(tone, 0.9)
  ctx.lineWidth = 1.5
  if (pal.dashed && !ok) ctx.setLineDash([5, 3])
  ctx.strokeRect(col * ts + 1.5, row * ts + 1.5, ts - 3, ts - 3)
  ctx.setLineDash([])
  const k = 8
  const x0 = col * ts + 2
  const y0 = row * ts + 2
  const x1 = col * ts + ts - 2
  const y1 = row * ts + ts - 2
  ctx.lineWidth = 2.5
  ctx.beginPath()
  if (ok) {
    ctx.moveTo(x0, y0 + k)
    ctx.lineTo(x0, y0)
    ctx.lineTo(x0 + k, y0)
    ctx.moveTo(x1 - k, y0)
    ctx.lineTo(x1, y0)
    ctx.lineTo(x1, y0 + k)
    ctx.moveTo(x0, y1 - k)
    ctx.lineTo(x0, y1)
    ctx.lineTo(x0 + k, y1)
    ctx.moveTo(x1 - k, y1)
    ctx.lineTo(x1, y1)
    ctx.lineTo(x1, y1 - k)
  } else {
    ctx.moveTo(x0 + 6, y0 + 6)
    ctx.lineTo(x1 - 6, y1 - 6)
    ctx.moveTo(x1 - 6, y0 + 6)
    ctx.lineTo(x0 + 6, y1 - 6)
  }
  ctx.stroke()
  ctx.restore()

  drawTowerIcon(ctx, state.selectedTower, x, y, 28, def.color, def.accentColor, ok ? 0.85 : 0.42, {
    level: 1,
  })

  ctx.save()
  ctx.strokeStyle = hexA(ok ? '#9bb8ff' : pal.bad, 0.5)
  ctx.lineWidth = 1
  if (pal.dashed) ctx.setLineDash([6, 4])
  ctx.beginPath()
  ctx.arc(x, y, stats.range, 0, Math.PI * 2)
  ctx.stroke()
  ctx.restore()

  if (ok) {
    const preview = computeRoute(map, towerBlockSetWithExtra(state, { col, row }))
    if (preview) {
      const previewStroke = routePolylineOnBuildTiles(map, preview.cells)
      drawRoutePolyline(ctx, previewStroke, pal.preview, ts * 0.1, { dashed: pal.dashed })
    }
  }
}

interface RouteStrokeOpts {
  dashed?: boolean
  /** When set, chevrons march along the path (state.elapsed). */
  elapsed?: number
  chevron?: string
}

/** Orthogonal maze path stroke — matches grid waypoints enemies follow. */
function drawRoutePolyline(
  ctx: CanvasRenderingContext2D,
  path: { x: number; y: number }[],
  color: string,
  width: number,
  opts: RouteStrokeOpts = {},
): void {
  if (path.length < 2) return
  ctx.save()
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  ctx.beginPath()
  ctx.moveTo(path[0]!.x, path[0]!.y)
  for (let i = 1; i < path.length; i++) ctx.lineTo(path[i]!.x, path[i]!.y)

  ctx.strokeStyle = 'rgba(0,0,0,0.38)'
  ctx.lineWidth = width + 4
  ctx.stroke()

  ctx.strokeStyle = color
  ctx.lineWidth = width
  if (opts.dashed) ctx.setLineDash([width * 2.2, width * 1.4])
  ctx.stroke()
  ctx.setLineDash([])
  ctx.restore()

  if (opts.elapsed != null) {
    drawRouteChevrons(ctx, path, opts.elapsed, Math.max(3.4, width * 0.78), opts.chevron ?? 'rgba(255,255,255,0.6)')
  }
}

function drawSupportAuras(ctx: CanvasRenderingContext2D, state: GameState): void {
  for (const tower of state.towers) {
    const def = TOWERS[tower.type]
    if (def.kind !== 'support' || tower.level < 2) continue
    const stats = towerStats(def, tower.level, tower.upgradePath)
    ctx.strokeStyle = def.color + '44'
    ctx.fillStyle = def.color + '0c'
    ctx.lineWidth = 1.5
    ctx.beginPath()
    ctx.arc(tower.x, tower.y, stats.buffRadius, 0, Math.PI * 2)
    ctx.fill()
    ctx.stroke()
  }
}

function drawLaserBeams(ctx: CanvasRenderingContext2D, state: GameState): void {
  for (const tower of state.towers) {
    if (TOWERS[tower.type].kind !== 'laser') continue
    let tx: number | null = null
    let ty: number | null = null
    if (tower.laserTargetId != null) {
      const target = state.enemies.find((e) => e.id === tower.laserTargetId && e.hp > 0)
      if (target) {
        tx = target.x
        ty = target.y
      }
    } else if (tower.laserTargetTowerId != null) {
      const target = state.towers.find((t) => t.id === tower.laserTargetTowerId && t.hp > 0)
      if (target) {
        tx = target.x
        ty = target.y
      }
    }
    if (tx == null || ty == null) continue
    const def = TOWERS[tower.type]
    const stats = towerStats(def, tower.level, tower.upgradePath)
    drawLaserBeam(ctx, tower.x, tower.y, tx, ty, def.color, def.accentColor, stats.beamWidth)
  }
}

function drawTowers(ctx: CanvasRenderingContext2D, _map: MapDef, state: GameState): void {
  void _map
  for (const tower of state.towers) {
    const def = TOWERS[tower.type]
    const stats = towerStats(def, tower.level, tower.upgradePath)
    const selected = state.selectedTowerId === tower.id
    const size = 30 + tower.level * 2

    if (tower.owner === 'player' && state.elapsed < state.rallyUntil) {
      const pulse = 0.65 + 0.35 * Math.sin(state.elapsed * 9 + tower.id)
      ctx.strokeStyle = `rgba(241, 196, 15, ${0.5 + pulse * 0.4})`
      ctx.lineWidth = 2
      ctx.beginPath()
      ctx.arc(tower.x, tower.y, size * 0.68, 0, Math.PI * 2)
      ctx.stroke()
    }

    if (selected) {
      ctx.fillStyle = 'rgba(255,255,255,0.06)'
      ctx.beginPath()
      ctx.arc(tower.x, tower.y, stats.range, 0, Math.PI * 2)
      ctx.fill()
      ctx.strokeStyle = def.color + '88'
      ctx.lineWidth = 2
      ctx.stroke()
    }

    const aim = towerAimAngle(tower, state, stats.range)
    const idleBob = Math.sin(state.elapsed * 2.1 + tower.id * 0.7) * (tower.cooldown > 0 ? 0.4 : 1.1)
    const muzzleFlash = tower.muzzleFlash > 0 ? Math.min(1, tower.muzzleFlash / 0.1) : 0
    if (def.kind !== 'support') {
      const choke = chokePressure(state, _map, tower, stats.range)
      if (choke.active) {
        ctx.strokeStyle = def.color + 'aa'
        ctx.lineWidth = 1.25
        ctx.beginPath()
        ctx.arc(tower.x, tower.y, size + 7, 0, Math.PI * 2)
        ctx.stroke()
      }
    }

    drawTowerIcon(ctx, tower.type, tower.x, tower.y, size, def.color, def.accentColor, 1, {
      aim,
      level: tower.level,
      upgradePath: tower.upgradePath,
      idleBob,
      muzzleFlash,
    })
    if (tower.hitFlash > 0) {
      ctx.fillStyle = 'rgba(255,255,255,0.22)'
      ctx.beginPath()
      ctx.arc(tower.x, tower.y, size * 0.42, 0, Math.PI * 2)
      ctx.fill()
    }

    if (tower.level > 1 && tower.upgradePath == null) {
      ctx.fillStyle = '#0d0f14'
      ctx.strokeStyle = 'rgba(255,255,255,0.35)'
      ctx.lineWidth = 1
      ctx.font = 'bold 9px "IBM Plex Sans", system-ui, sans-serif'
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      const ly = tower.y + size * 0.42
      ctx.beginPath()
      ctx.arc(tower.x, ly, 7, 0, Math.PI * 2)
      ctx.fill()
      ctx.stroke()
      ctx.fillStyle = '#e9edf5'
      ctx.fillText(String(tower.level), tower.x, ly + 0.5)
    }

    // Versus: show structure HP once chipped (or always when selected).
    if (isVersus(state) && tower.maxHp > 0 && (tower.hp < tower.maxHp || selected)) {
      const barW = size * 1.15
      const barH = 3.5
      const bx = tower.x - barW / 2
      const by = tower.y - size * 0.62
      const frac = Math.max(0, tower.hp / tower.maxHp)
      const fill = tower.owner === 'player' ? '#5dade2' : '#e67e22'
      drawHealthBar(ctx, bx, by, barW, barH, frac, fill, '#1a1a1a')
    }

    if (selected) {
      ctx.strokeStyle = '#fff'
      ctx.lineWidth = 2
      ctx.beginPath()
      ctx.arc(tower.x, tower.y, size * 0.55, 0, Math.PI * 2)
      ctx.stroke()
    }
  }
}

const enemyAim = new WeakMap<object, number>()

/** Heading from the same waypoint the pathing step is walking toward, eased frame-to-frame. */
function enemyAimAngle(e: GameState['enemies'][number]): number {
  const path = e.waypoints
  let target: { x: number; y: number } | null = null
  if (path.length > 0) {
    const at = path[Math.min(e.pathIndex, path.length - 1)]!
    const onCorner = Math.abs(e.x - at.x) < 0.5 && Math.abs(e.y - at.y) < 0.5
    const start = onCorner ? e.pathIndex + 1 : e.pathIndex
    for (let i = start; i < Math.min(path.length, start + 3); i++) {
      const w = path[i]!
      if (Math.hypot(w.x - e.x, w.y - e.y) > 1.5) {
        target = w
        break
      }
    }
  }
  const prev = enemyAim.get(e)
  if (!target) return prev ?? 0
  const goal = Math.atan2(target.y - e.y, target.x - e.x)
  if (prev == null) {
    enemyAim.set(e, goal)
    return goal
  }
  let d = goal - prev
  while (d > Math.PI) d -= Math.PI * 2
  while (d < -Math.PI) d += Math.PI * 2
  const next = prev + d * 0.3
  enemyAim.set(e, next)
  return next
}

function hpBarColor(frac: number): string {
  if (frac > 0.6) return '#79c85a'
  if (frac > 0.3) return '#e0b13c'
  return '#d9573f'
}

function drawEnemies(ctx: CanvasRenderingContext2D, map: MapDef, state: GameState): void {
  const versus = isVersus(state)
  const mapW = map.cols * map.tileSize
  const mapH = map.rows * map.tileSize
  for (const e of state.enemies) {
    if (e.hp <= 0) continue
    const def = ENEMIES[e.type]
    const flying = !!def.traits?.flying
    const flash = e.hitFlash > 0
    const slowed = state.elapsed < e.slowUntil && e.slowFactor < 0.95
    const poisoned = e.poisonUntil > state.elapsed && e.poisonDps > 0
    const burning = e.burnUntil > state.elapsed && e.burnDps > 0
    const aim = enemyAimAngle(e)
    const sideColor = e.owner === 'player' ? '#5dade2' : '#e67e22'
    const vr = enemyVisualRadius(e.type, e.radius)
    const lift = flying ? vr * 0.85 : 0
    drawEnemyShape(ctx, e.type, e.x, e.y, e.radius, def.color, flash, e.armor, e.maxArmor, {
      slowed,
      poisoned,
      burning,
      flying,
      aim,
      time: state.elapsed + e.id * 0.37,
      bossPhase: e.bossPhase,
      pennant: versus ? sideColor : undefined,
    })
    if (state.elapsed < e.shieldUntil) {
      const left = e.shieldUntil - state.elapsed
      const pulse = 0.55 + 0.25 * Math.sin(state.elapsed * 10)
      ctx.save()
      ctx.globalAlpha = Math.min(1, left * 2) * pulse
      ctx.strokeStyle = '#85c1e9'
      ctx.fillStyle = 'rgba(133, 193, 233, 0.16)'
      ctx.lineWidth = 3
      ctx.beginPath()
      ctx.arc(e.x, e.y - lift, vr + 7, 0, Math.PI * 2)
      ctx.fill()
      ctx.stroke()
      ctx.restore()
    }
    if (e.carryingFlag) {
      const flagColor = e.owner === 'player' ? '#e67e22' : '#5dade2'
      drawCarriedFlagBanner(ctx, e.x, e.y - lift - vr - 10, flagColor)
      const arrowX = Math.max(12, Math.min(mapW - 12, e.x))
      const arrowY = Math.max(12, Math.min(mapH - 12, e.y - lift - vr - 30))
      drawCarrierArrow(ctx, arrowX, arrowY, aim, flagColor)
    }

    const hpFrac = Math.max(0, e.hp / e.maxHp)
    const damaged = hpFrac < 0.999
    const armorDamaged = e.maxArmor > 0 && e.armor < e.maxArmor
    const showBars = !!def.isBoss || damaged || armorDamaged || poisoned || burning
    if (!showBars) continue

    const barW = vr * 2.5
    const barH = def.isBoss ? 5 : 4
    const bx = e.x - barW / 2
    const by = e.y - lift - vr - (def.isBoss ? 16 : 12) - (versus ? 6 : 0) - (flying ? 2 : 0)
    drawHealthBar(ctx, bx, by, barW, barH, hpFrac, hpBarColor(hpFrac), '#14170f')

    if (e.maxArmor > 0) {
      drawHealthBar(ctx, bx, by - 6, barW, 3, Math.max(0, e.armor / e.maxArmor), '#7fb8dd', '#16212a')
    }
    let statusY = by - (e.maxArmor > 0 ? 11 : 6)
    if (poisoned) {
      const pFrac = Math.min(1, (e.poisonUntil - state.elapsed) / 3)
      drawHealthBar(ctx, bx, statusY, barW, 2, pFrac, '#8fc24a', '#1c2a12')
      statusY -= 5
    }
    if (burning) {
      const bFrac = Math.min(1, (e.burnUntil - state.elapsed) / 3)
      drawHealthBar(ctx, bx, statusY, barW, 2, bFrac, '#e5683a', '#2a1510')
    }
  }
}

function drawHealthBar(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  frac: number,
  fill: string,
  bg: string,
): void {
  ctx.fillStyle = bg
  ctx.strokeStyle = 'rgba(0,0,0,0.5)'
  ctx.lineWidth = 1
  roundRect(ctx, x - 0.5, y - 0.5, w + 1, h + 1, 2)
  ctx.fill()
  ctx.stroke()
  if (frac <= 0) return
  ctx.fillStyle = fill
  roundRect(ctx, x, y, Math.max(0, w * frac), h, 1.5)
  ctx.fill()
}

function towerAimAngle(
  tower: GameState['towers'][number],
  state: GameState,
  range: number,
): number {
  if (TOWERS[tower.type].kind === 'support') return 0
  let targetX: number | null = null
  let targetY: number | null = null
  if (tower.laserTargetId != null) {
    const laserT = state.enemies.find((e) => e.id === tower.laserTargetId && e.hp > 0)
    if (laserT) {
      targetX = laserT.x
      targetY = laserT.y
    }
  } else if (tower.laserTargetTowerId != null) {
    const laserTower = state.towers.find((t) => t.id === tower.laserTargetTowerId && t.hp > 0)
    if (laserTower) {
      targetX = laserTower.x
      targetY = laserTower.y
    }
  }
  if (targetX == null) {
    let best = range * range
    for (const e of state.enemies) {
      if (e.hp <= 0 || e.owner === tower.owner) continue
      const d2 = (e.x - tower.x) ** 2 + (e.y - tower.y) ** 2
      if (d2 <= best) {
        best = d2
        targetX = e.x
        targetY = e.y
      }
    }
  }
  if (targetX == null && isVersus(state)) {
    let best = range * range
    for (const t of state.towers) {
      if (t.hp <= 0 || t.owner === tower.owner) continue
      const d2 = (t.x - tower.x) ** 2 + (t.y - tower.y) ** 2
      if (d2 <= best) {
        best = d2
        targetX = t.x
        targetY = t.y
      }
    }
  }
  if (targetX == null || targetY == null) return 0
  return Math.atan2(targetY - tower.y, targetX - tower.x)
}

interface SplashSeen {
  x: number
  y: number
  r: number
  color: string
}

interface SplashRingFx extends SplashSeen {
  t0: number
}

const SPLASH_RING_SECONDS = 0.38
const splashSeen = new Map<number, SplashSeen>()
let splashRings: SplashRingFx[] = []
let splashClock = 0

/** Trail length (px) behind a projectile, by weapon feel. */
function trailLength(type: GameState['projectiles'][number]['sourceTower'], speed: number): number {
  const base = Math.min(24, Math.max(6, speed * 0.045))
  switch (type) {
    case 'flame':
      return base * 0.6
    case 'sniper':
      return base * 1.5
    case 'laser':
      return 0
    default:
      return base
  }
}

/**
 * Splash detonations are inferred from splash projectiles vanishing inside the map, so the
 * ring needs no extra simulation state.
 */
function trackSplashRings(state: GameState, w: number, h: number): void {
  if (state.elapsed < splashClock - 0.5) {
    splashSeen.clear()
    splashRings = []
  }
  splashClock = state.elapsed
  const live = new Set<number>()
  for (const p of state.projectiles) {
    if (!p.alive || p.splashRadius <= 0) continue
    live.add(p.id)
    splashSeen.set(p.id, { x: p.x, y: p.y, r: p.splashRadius, color: p.color })
  }
  for (const [id, seen] of splashSeen) {
    if (live.has(id)) continue
    splashSeen.delete(id)
    // Cancelled shots (sell/undo) must not spawn a phantom detonation ring.
    if (takeSuppressedSplash(id) || seen.r <= 0) continue
    if (seen.x < 0 || seen.y < 0 || seen.x > w || seen.y > h) continue
    splashRings.push({ ...seen, t0: state.elapsed })
  }
  if (splashRings.length > 24) splashRings.splice(0, splashRings.length - 24)
}

function drawSplashRings(ctx: CanvasRenderingContext2D, state: GameState): void {
  if (!splashRings.length) return
  splashRings = splashRings.filter((r) => state.elapsed - r.t0 < SPLASH_RING_SECONDS)
  for (const r of splashRings) {
    const t = (state.elapsed - r.t0) / SPLASH_RING_SECONDS
    const ease = 1 - (1 - t) * (1 - t)
    ctx.save()
    ctx.globalAlpha = Math.max(0, 0.9 * (1 - t))
    drawSplashRing(ctx, r.x, r.y, r.r * (0.3 + 0.7 * ease), r.color)
    ctx.restore()
  }
}

function drawProjectiles(ctx: CanvasRenderingContext2D, state: GameState, map: MapDef): void {
  ctx.save()
  ctx.lineCap = 'round'
  for (const p of state.projectiles) {
    if (!p.alive) continue
    const speed = Math.hypot(p.vx, p.vy)
    const len = trailLength(p.sourceTower, speed)
    if (len > 0 && speed > 1) {
      const ux = p.vx / speed
      const uy = p.vy / speed
      const heavy = p.sourceTower === 'splash' || p.sourceTower === 'bomb'
      ctx.strokeStyle = heavy ? 'rgba(170, 160, 140, 0.35)' : p.color
      ctx.globalAlpha = heavy ? 1 : 0.28
      ctx.lineWidth = heavy ? 4 : 3
      ctx.beginPath()
      ctx.moveTo(p.x - ux * len * 1.7, p.y - uy * len * 1.7)
      ctx.lineTo(p.x, p.y)
      ctx.stroke()
      ctx.globalAlpha = heavy ? 0.5 : 0.7
      ctx.strokeStyle = heavy ? '#f0d9a8' : '#ffffff'
      ctx.lineWidth = 1.2
      ctx.beginPath()
      ctx.moveTo(p.x - ux * len, p.y - uy * len)
      ctx.lineTo(p.x, p.y)
      ctx.stroke()
    }
  }
  ctx.restore()
  for (const p of state.projectiles) {
    if (!p.alive) continue
    const accent = TOWERS[p.sourceTower]?.accentColor ?? 'rgba(255,255,255,0.5)'
    drawProjectileShape(ctx, p.sourceTower, p.x, p.y, p.vx, p.vy, p.color, accent)
  }
  const w = map.cols * map.tileSize
  const h = map.rows * map.tileSize
  trackSplashRings(state, w, h)
  drawSplashRings(ctx, state)
}

function drawParticles(ctx: CanvasRenderingContext2D, state: GameState): void {
  for (const p of state.particles) {
    const a = Math.max(0, p.life / p.maxLife)
    ctx.globalAlpha = p.kind === 'smoke' ? a * 0.55 : a
    ctx.fillStyle = p.color
    if (p.kind === 'smoke') {
      ctx.beginPath()
      ctx.arc(p.x, p.y, p.size * (0.6 + a * 0.8), 0, Math.PI * 2)
      ctx.fill()
    } else {
      ctx.beginPath()
      ctx.arc(p.x, p.y, p.size * a, 0, Math.PI * 2)
      ctx.fill()
    }
  }
  ctx.globalAlpha = 1
}

const MODE_ACCENTS: Record<string, string> = {
  classic: '#6fa8d6',
  survival: '#6cc3a0',
  bossRush: '#d9803a',
  duel: '#c9a24a',
  ctf: '#7cc26a',
}

function drawCarriedFlagBanner(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  color: string,
): void {
  ctx.save()
  ctx.strokeStyle = '#ecf0f1'
  ctx.lineWidth = 1.5
  ctx.beginPath()
  ctx.moveTo(x, y + 10)
  ctx.lineTo(x, y - 6)
  ctx.stroke()
  ctx.fillStyle = color
  ctx.beginPath()
  ctx.moveTo(x, y - 6)
  ctx.lineTo(x + 10, y - 2)
  ctx.lineTo(x, y + 2)
  ctx.closePath()
  ctx.fill()
  ctx.restore()
}

function drawCarrierArrow(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  angle: number,
  color: string,
): void {
  ctx.save()
  ctx.translate(x, y)
  ctx.fillStyle = 'rgba(8, 12, 18, 0.85)'
  ctx.strokeStyle = color
  ctx.lineWidth = 1.5
  ctx.beginPath()
  ctx.arc(0, 0, 9, 0, Math.PI * 2)
  ctx.fill()
  ctx.stroke()
  ctx.rotate(angle)
  ctx.fillStyle = color
  ctx.beginPath()
  ctx.moveTo(5.5, 0)
  ctx.lineTo(-3.5, -4.2)
  ctx.lineTo(-1.5, 0)
  ctx.lineTo(-3.5, 4.2)
  ctx.closePath()
  ctx.fill()
  ctx.restore()
}

function drawFlags(ctx: CanvasRenderingContext2D, map: MapDef, state: GameState): void {
  if (!isCtf(state)) return
  for (const flag of state.flags) {
    if (flag.status === 'carried') continue
    drawFlagStand(ctx, map, flag)
  }
}

function drawFlagStand(ctx: CanvasRenderingContext2D, map: MapDef, flag: FlagState): void {
  const color = flag.home === 'player' ? '#5dade2' : '#e67e22'
  const pulse = flag.status === 'dropped' ? 0.55 + 0.45 * Math.sin(performance.now() / 180) : 1
  ctx.save()
  ctx.globalAlpha = pulse
  ctx.strokeStyle = '#ecf0f1'
  ctx.lineWidth = 2
  ctx.beginPath()
  ctx.moveTo(flag.x, flag.y + 14)
  ctx.lineTo(flag.x, flag.y - 16)
  ctx.stroke()
  ctx.fillStyle = color
  ctx.beginPath()
  ctx.moveTo(flag.x, flag.y - 16)
  ctx.lineTo(flag.x + 14, flag.y - 10)
  ctx.lineTo(flag.x, flag.y - 4)
  ctx.closePath()
  ctx.fill()
  ctx.fillStyle = 'rgba(0,0,0,0.35)'
  ctx.beginPath()
  ctx.ellipse(flag.x, flag.y + 14, 7, 3, 0, 0, Math.PI * 2)
  ctx.fill()
  ctx.restore()

  if (flag.status === 'dropped') {
    const left = Math.max(0, flag.returnTimer)
    const label = `Return ${left.toFixed(1)}s`
    const mapW = map.cols * map.tileSize
    const mapH = map.rows * map.tileSize
    ctx.save()
    ctx.font = 'bold 10px "IBM Plex Sans", system-ui, sans-serif'
    const tw = Math.max(72, ctx.measureText(label).width + 14)
    const px = Math.max(tw / 2 + 4, Math.min(mapW - tw / 2 - 4, flag.x))
    const ty = Math.max(4, Math.min(mapH - 28, flag.y - 42))
    ctx.fillStyle = 'rgba(10, 14, 22, 0.9)'
    ctx.strokeStyle = color
    ctx.lineWidth = 1.2
    roundRect(ctx, px - tw / 2, ty, tw, 18, 5)
    ctx.fill()
    ctx.stroke()
    ctx.fillStyle = '#eef2f7'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(label, px, ty + 9)
    const frac = Math.max(0, Math.min(1, left / CTF_DROP_RETURN_SECONDS))
    ctx.fillStyle = 'rgba(255,255,255,0.18)'
    ctx.fillRect(px - tw / 2 + 4, ty + 20, tw - 8, 3)
    ctx.fillStyle = color
    ctx.fillRect(px - tw / 2 + 4, ty + 20, (tw - 8) * frac, 3)
    ctx.restore()
  }
}

function drawBaseStatus(ctx: CanvasRenderingContext2D, map: MapDef, state: GameState): void {
  if (!isVersus(state)) return
  const ends = findSpawnExit(map)
  if (!ends) return
  drawPortalBadge(ctx, map, state, ends.spawn.col, ends.spawn.row, 'player')
  drawPortalBadge(ctx, map, state, ends.exit.col, ends.exit.row, 'ai')
}

function drawPortalBadge(
  ctx: CanvasRenderingContext2D,
  map: MapDef,
  state: GameState,
  col: number,
  row: number,
  side: 'player' | 'ai',
): void {
  const ts = map.tileSize
  const w = map.cols * ts
  const ctf = isCtf(state)
  const accent = side === 'player' ? '#5dade2' : '#e67e22'
  const name = side === 'player' ? 'YOU' : 'AI'
  const label = ctf
    ? `${name} · CAPS ${side === 'player' ? state.playerCaptures : state.aiCaptures}/${state.capturesToWin}`
    : `${name} · HP ${Math.max(0, side === 'player' ? state.lives : state.aiLives)}/${state.baseMaxLives}`
  const frac = ctf
    ? Math.min(1, (side === 'player' ? state.playerCaptures : state.aiCaptures) / Math.max(1, state.capturesToWin))
    : Math.min(1, Math.max(0, (side === 'player' ? state.lives : state.aiLives) / Math.max(1, state.baseMaxLives)))
  ctx.save()
  ctx.font = 'bold 10px "IBM Plex Sans", system-ui, sans-serif'
  const bw = Math.max(92, ctx.measureText(label).width + 16)
  const bh = 26
  const cx = col * ts + ts / 2
  const x = Math.max(4, Math.min(w - bw - 4, cx - bw / 2))
  const y = row * ts - bh - 6
  const by = y < 4 ? row * ts + ts + 4 : y
  ctx.fillStyle = 'rgba(10, 14, 22, 0.9)'
  ctx.strokeStyle = accent
  ctx.lineWidth = 1.3
  roundRect(ctx, x, by, bw, bh, 6)
  ctx.fill()
  ctx.stroke()
  ctx.fillStyle = accent
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(label, x + bw / 2, by + 9)
  ctx.fillStyle = 'rgba(255,255,255,0.16)'
  ctx.fillRect(x + 6, by + 18, bw - 12, 4)
  ctx.fillStyle = accent
  ctx.fillRect(x + 6, by + 18, (bw - 12) * frac, 4)
  ctx.restore()
}

function drawAbilityFx(ctx: CanvasRenderingContext2D, state: GameState): void {
  for (const fx of state.abilityFx) {
    const a = Math.max(0, Math.min(1, fx.life / fx.maxLife))
    const progress = 1 - a
    const color = ABILITY_BY_ID[fx.kind].color
    const radius = fx.radius * (0.3 + progress * 0.7)
    ctx.save()
    ctx.globalAlpha = a * 0.8
    ctx.strokeStyle = color
    ctx.lineWidth = fx.kind === 'strike' ? 3 : 2.5
    if (fx.kind !== 'rally') {
      ctx.fillStyle = color
      ctx.globalAlpha = a * 0.12
      ctx.beginPath()
      ctx.arc(fx.x, fx.y, radius, 0, Math.PI * 2)
      ctx.fill()
      ctx.globalAlpha = a * 0.8
    }
    ctx.beginPath()
    ctx.arc(fx.x, fx.y, radius, 0, Math.PI * 2)
    ctx.stroke()
    if (fx.kind === 'frost') {
      ctx.globalAlpha = a * 0.45
      ctx.beginPath()
      ctx.arc(fx.x, fx.y, radius * 0.62, 0, Math.PI * 2)
      ctx.stroke()
    }
    ctx.restore()
  }
}

function drawAbilityBar(ctx: CanvasRenderingContext2D, map: MapDef, state: GameState): void {
  if (state.phase !== 'playing') return
  const compact = isCompactLayout()
  for (const rect of abilityBarRects(map)) {
    const def = ABILITY_BY_ID[rect.id]
    const cd = state.abilityCooldowns[rect.id] ?? 0
    const rallyOn = rect.id === 'rally' && state.elapsed < state.rallyUntil
    const ready = cd <= 0 && !state.paused && !state.briefingOpen
    ctx.save()
    ctx.fillStyle = ready || rallyOn ? 'rgba(18, 24, 34, 0.94)' : 'rgba(10, 14, 22, 0.78)'
    ctx.strokeStyle = ready || rallyOn ? def.color : 'rgba(120, 130, 150, 0.4)'
    ctx.lineWidth = ready || rallyOn ? 1.6 : 1
    roundRect(ctx, rect.x, rect.y, rect.w, rect.h, 7)
    ctx.fill()
    ctx.stroke()
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillStyle = ready || rallyOn ? '#eef2f7' : '#8a93a8'
    const titlePx = compact ? Math.max(16, Math.round(rect.h * 0.27)) : 11
    ctx.font = `bold ${titlePx}px "IBM Plex Sans", system-ui, sans-serif`
    const title = compact ? def.short : `${def.short} ${def.key}`
    ctx.fillText(title, rect.x + rect.w / 2, rect.y + rect.h * (compact ? 0.34 : 0.33))
    let status = 'Ready'
    if (rallyOn) status = `ON ${Math.ceil(state.rallyUntil - state.elapsed)}s`
    else if (cd > 0) status = `${Math.ceil(cd)}s`
    else if (state.paused) status = 'PAUSED'
    ctx.fillStyle = rallyOn ? def.color : cd > 0 ? '#7c869c' : def.color
    const statusPx = compact ? Math.max(12, Math.round(rect.h * 0.19)) : 9
    ctx.font = `${statusPx}px "IBM Plex Sans", system-ui, sans-serif`
    ctx.fillText(status, rect.x + rect.w / 2, rect.y + rect.h * (compact ? 0.68 : 0.72))
    ctx.restore()
  }
}

function wrapBriefingLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxW: number,
): string[] {
  const words = text.split(' ')
  const out: string[] = []
  let line = ''
  for (const word of words) {
    const next = line ? `${line} ${word}` : word
    if (line && ctx.measureText(next).width > maxW) {
      out.push(line)
      line = word
    } else {
      line = next
    }
  }
  if (line) out.push(line)
  return out
}

function drawBriefingOverlay(ctx: CanvasRenderingContext2D, map: MapDef, state: GameState): void {
  const brief = briefingFor(state.mode)
  if (!brief) return
  const w = map.cols * map.tileSize
  const totalH = canvasHeight(map)
  const compact = isCompactLayout()
  const boxW = Math.min(w - 28, compact ? 600 : 520)
  const bx = (w - boxW) / 2
  const pad = compact ? 22 : 20
  const textW = boxW - pad * 2 - 18
  ctx.save()
  ctx.fillStyle = 'rgba(5, 8, 13, 0.78)'
  ctx.fillRect(0, 0, w, totalH)

  const lineFont = compact ? '15px' : '13px'
  const lineH = compact ? 21 : 18
  ctx.font = `${lineFont} "IBM Plex Sans", system-ui, sans-serif`
  const wrapped = brief.lines.map((line) => wrapBriefingLines(ctx, line, textW))
  const linesH = wrapped.reduce((sum, ls) => sum + ls.length * lineH + 7, 0)
  const btnH = compact ? 48 : 40
  const headH = compact ? 88 : 74
  const boxH = Math.min(totalH - 24, headH + linesH + btnH + pad * 2 + 16)
  const by = Math.max(12, (totalH - boxH) / 2)
  const accent = state.mode === 'ctf' ? '#7cc26a' : '#c9a24a'

  ctx.fillStyle = 'rgba(11, 16, 25, 0.98)'
  ctx.strokeStyle = accent
  ctx.lineWidth = 2
  roundRect(ctx, bx, by, boxW, boxH, 14)
  ctx.fill()
  ctx.stroke()
  ctx.fillStyle = accent + '22'
  roundRect(ctx, bx + 2, by + 2, boxW - 4, compact ? 44 : 34, 12)
  ctx.fill()

  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillStyle = '#eef2f7'
  ctx.font = `700 ${compact ? 27 : 22}px "Barlow Condensed", "IBM Plex Sans", system-ui, sans-serif`
  ctx.fillText(brief.title, w / 2, by + pad + (compact ? 12 : 8))
  ctx.fillStyle = accent
  ctx.font = `bold ${compact ? 14 : 12}px "IBM Plex Sans", system-ui, sans-serif`
  ctx.fillText(brief.subtitle, w / 2, by + pad + (compact ? 38 : 30))

  let y = by + headH + pad * 0.5
  ctx.textAlign = 'left'
  for (let i = 0; i < wrapped.length; i++) {
    ctx.fillStyle = accent
    ctx.beginPath()
    ctx.arc(bx + pad + 4, y + lineH / 2 - 1, 3, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = THEME.textSoft
    ctx.font = `${lineFont} "IBM Plex Sans", system-ui, sans-serif`
    for (const line of wrapped[i]!) {
      ctx.fillText(line, bx + pad + 16, y + lineH / 2 - 1)
      y += lineH
    }
    y += 7
  }

  const btnW = compact ? 240 : 200
  const btnX = w / 2 - btnW / 2
  const btnY = by + boxH - pad - btnH
  ctx.fillStyle = accent + '33'
  ctx.strokeStyle = accent
  ctx.lineWidth = 1.5
  roundRect(ctx, btnX, btnY, btnW, btnH, 10)
  ctx.fill()
  ctx.stroke()
  ctx.fillStyle = '#e9edf5'
  ctx.textAlign = 'center'
  ctx.font = `bold ${compact ? 17 : 14}px "IBM Plex Sans", system-ui, sans-serif`
  ctx.fillText('Got it', w / 2, btnY + btnH / 2)
  ctx.fillStyle = '#7c869c'
  ctx.font = `${compact ? 12 : 10}px "IBM Plex Sans", system-ui, sans-serif`
  ctx.fillText('Click anywhere / Enter / Esc', w / 2, btnY - 10)
  ctx.restore()
}

function drawMenuBackdrop(ctx: CanvasRenderingContext2D, width: number, height: number): void {
  const g = ctx.createLinearGradient(0, 0, 0, height)
  g.addColorStop(0, THEME.slate900)
  g.addColorStop(0.55, THEME.slate950)
  g.addColorStop(1, '#04070c')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, width, height)

  // Warm brass lamp from upper-left, matching the board light direction.
  const glow = ctx.createRadialGradient(width * 0.12, height * 0.08, 10, width * 0.12, height * 0.08, Math.max(width, height) * 0.62)
  glow.addColorStop(0, 'rgba(201, 164, 92, 0.16)')
  glow.addColorStop(0.45, 'rgba(201, 164, 92, 0.04)')
  glow.addColorStop(1, 'rgba(201, 164, 92, 0)')
  ctx.fillStyle = glow
  ctx.fillRect(0, 0, width, height)

  // Quiet slate drafting grid; matches the tabletop feel of the unit shadows.
  ctx.save()
  ctx.strokeStyle = 'rgba(92, 116, 148, 0.07)'
  ctx.lineWidth = 1
  ctx.beginPath()
  for (let i = 0; i <= width; i += 48) {
    ctx.moveTo(i + 0.5, 0)
    ctx.lineTo(i + 0.5, height)
  }
  for (let j = 0; j <= height; j += 48) {
    ctx.moveTo(0, j + 0.5)
    ctx.lineTo(width, j + 0.5)
  }
  ctx.stroke()
  ctx.restore()

  ctx.fillStyle = THEME.brassLine
  ctx.fillRect(0, 0, width, 2)
  const v = ctx.createLinearGradient(0, 0, 0, height)
  v.addColorStop(0, 'rgba(0, 0, 0, 0)')
  v.addColorStop(0.75, 'rgba(0, 0, 0, 0)')
  v.addColorStop(1, 'rgba(0, 0, 0, 0.42)')
  ctx.fillStyle = v
  ctx.fillRect(0, 0, width, height)
}

/** Raised slate panel: dark gradient, brass edge, accent top strip for mode/status cues. */
function drawPanel(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
  accent: string,
  hot: boolean,
): void {
  const g = ctx.createLinearGradient(0, y, 0, y + h)
  g.addColorStop(0, hot ? THEME.slate700 : THEME.slate800)
  g.addColorStop(1, hot ? THEME.slate800 : THEME.slate900)
  ctx.fillStyle = g
  ctx.strokeStyle = hot ? accent : THEME.brassLine
  ctx.lineWidth = hot ? 2 : 1
  roundRect(ctx, x, y, w, h, r)
  ctx.fill()
  ctx.stroke()
  ctx.strokeStyle = 'rgba(236, 208, 143, 0.1)'
  ctx.lineWidth = 1
  roundRect(ctx, x + 1.5, y + 1.5, w - 3, h - 3, Math.max(2, r - 1.5))
  ctx.stroke()
  ctx.save()
  ctx.beginPath()
  roundRect(ctx, x, y, w, h, r)
  ctx.clip()
  ctx.fillStyle = accent
  ctx.globalAlpha = hot ? 0.95 : 0.72
  ctx.fillRect(x, y, w, 3)
  ctx.restore()
}

interface HeroTextLayout {
  pad: number
  titlePx: number
  titleY: number
  pill: MenuRect
  descY: number
  descPx: number
  hintY: number
  bestY: number
}

function heroTextLayout(layout: MenuCardLayout): HeroTextLayout {
  const r = layout.rectAt(0)
  const compact = layout.compact
  const pad = compact ? 16 : Math.max(24, Math.min(36, Math.round(r.w * 0.04)))
  if (compact) {
    const titlePx = Math.max(26, Math.min(34, Math.round(r.h * 0.2)))
    return {
      pad,
      titlePx,
      titleY: r.y + r.h - 70,
      pill: { x: r.x + pad, y: r.y + r.h - 60, w: Math.min(r.w - pad * 2, 214), h: 22 },
      descY: r.y + r.h - 24,
      descPx: 11,
      hintY: r.y + r.h - 8,
      bestY: r.y + 25,
    }
  }
  const titlePx = Math.max(34, Math.min(54, Math.round(r.h * 0.085)))
  return {
    pad,
    titlePx,
    titleY: r.y + r.h - 104,
    pill: { x: r.x + pad, y: r.y + r.h - 84, w: Math.min(r.w - pad * 2, 320), h: 28 },
    descY: r.y + r.h - 38,
    descPx: r.w < 520 ? 12 : 14,
    hintY: r.y + r.h - 16,
    bestY: r.y + 32,
  }
}

function classicMapPillRect(width: number, height?: number): { x: number; y: number; w: number; h: number } | null {
  if (MODE_ORDER.indexOf('classic') < 0) return null
  const layout = getMenuCardLayout(width, MODE_ORDER.length, height)
  const h = heroTextLayout(layout)
  return h.pill
}

/** -1 / +1 when the Classic map pill is hit (left third steps back), otherwise null. */
export function menuMapPickerHitTest(x: number, y: number, width: number, height?: number): -1 | 1 | null {
  const r = classicMapPillRect(width, height)
  if (!r) return null
  if (x < r.x || x > r.x + r.w || y < r.y || y > r.y + r.h) return null
  return x < r.x + r.w / 3 ? -1 : 1
}

function drawHeroCard(
  ctx: CanvasRenderingContext2D,
  rect: MenuRect,
  layout: MenuCardLayout,
  accent: string,
  hot: boolean,
  map: MapDef | undefined,
  mapPick: { classicMapId: string; hoverMapPicker: boolean },
  best: number,
): void {
  const { x, y, w, h } = rect
  if (map) {
    drawMapSceneArt(ctx, map, x, y, w, h, { hero: true, radius: 14 })
  } else {
    ctx.fillStyle = THEME.slate900
    roundRect(ctx, x, y, w, h, 14)
    ctx.fill()
  }
  ctx.save()
  ctx.strokeStyle = hot ? accent : THEME.brassLine
  ctx.lineWidth = hot ? 2.5 : 1.5
  roundRect(ctx, x + 0.75, y + 0.75, w - 1.5, h - 1.5, 14)
  ctx.stroke()
  ctx.restore()

  const t = heroTextLayout(layout)
  const compact = layout.compact
  const tagText = 'CLASSIC · BUILD THE MAZE'
  ctx.font = `700 ${compact ? 10 : 11}px ${FONT_UI}`
  const tagW = Math.min(w - t.pad * 2, ctx.measureText(tagText).width + 20)
  ctx.fillStyle = 'rgba(6, 9, 15, 0.78)'
  ctx.strokeStyle = accent + 'cc'
  ctx.lineWidth = 1.2
  roundRect(ctx, x + t.pad, y + (compact ? 14 : 22), tagW, compact ? 22 : 24, 12)
  ctx.fill()
  ctx.stroke()
  ctx.fillStyle = accent
  ctx.textAlign = 'left'
  ctx.textBaseline = 'middle'
  ctx.fillText(tagText, x + t.pad + 10, y + (compact ? 25 : 34))

  if (best > 0) {
    const bestLabel = `BEST ${best}`
    ctx.font = `700 ${compact ? 11 : 12}px ${FONT_UI}`
    const bw = ctx.measureText(bestLabel).width + 20
    ctx.fillStyle = 'rgba(6, 9, 15, 0.78)'
    ctx.strokeStyle = THEME.brassLine
    roundRect(ctx, x + w - t.pad - bw, y + (compact ? 14 : 22), bw, compact ? 22 : 24, 12)
    ctx.fill()
    ctx.stroke()
    ctx.fillStyle = THEME.gold
    ctx.textAlign = 'center'
    ctx.fillText(bestLabel, x + w - t.pad - bw / 2, y + (compact ? 25 : 34))
  }

  ctx.textAlign = 'left'
  ctx.textBaseline = 'alphabetic'
  ctx.save()
  ctx.shadowColor = 'rgba(0, 0, 0, 0.7)'
  ctx.shadowBlur = 12
  ctx.shadowOffsetY = 2
  ctx.fillStyle = THEME.text
  ctx.font = `700 ${t.titlePx}px ${FONT_DISPLAY}`
  ctx.fillText(MODES.classic.name.toUpperCase(), x + t.pad, t.titleY, w - t.pad * 2)
  ctx.restore()

  // Map picker pill: scene changes with each Classic map.
  const pill = t.pill
  const pillHot = mapPick.hoverMapPicker
  ctx.fillStyle = pillHot ? 'rgba(201, 164, 92, 0.28)' : 'rgba(8, 12, 19, 0.82)'
  ctx.strokeStyle = pillHot ? THEME.brassHi : THEME.brassLine
  ctx.lineWidth = pillHot ? 1.8 : 1.1
  roundRect(ctx, pill.x, pill.y, pill.w, pill.h, pill.h / 2)
  ctx.fill()
  ctx.stroke()
  ctx.fillStyle = pillHot ? THEME.brassHi : THEME.brass
  ctx.font = `700 ${compact ? 11 : 12}px ${FONT_UI}`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(`‹  ${map?.name ?? ''}  ›`, pill.x + pill.w / 2, pill.y + pill.h / 2 + 0.5, pill.w - 12)
  ctx.textAlign = 'left'
  ctx.textBaseline = 'alphabetic'

  const showDesc = !compact || h >= 150
  if (showDesc) {
    ctx.fillStyle = 'rgba(6, 9, 15, 0.55)'
    const line = `${MODES.classic.description} · ${map ? mapLook(map.id).tagline : ''}`
    ctx.font = `${t.descPx}px ${FONT_UI}`
    ctx.fillStyle = THEME.textSoft
    ctx.fillText(ellipsize(ctx, line, w - t.pad * 2), x + t.pad, t.descY)
  }
  if (!compact) {
    ctx.fillStyle = THEME.brassHi
    ctx.font = `700 12px ${FONT_UI}`
    ctx.textAlign = 'left'
    ctx.fillText('PLAY CLASSIC  ▸', x + t.pad, t.hintY)
    ctx.fillStyle = THEME.textMuted
    ctx.font = `11px ${FONT_UI}`
    ctx.textAlign = 'right'
    ctx.fillText('[ ] switch map', x + w - t.pad, t.hintY)
  } else if (h >= 150) {
    ctx.fillStyle = THEME.brassHi
    ctx.font = `700 10px ${FONT_UI}`
    ctx.fillText(`Tap to play · ${map?.name ?? ''}`, x + t.pad, t.hintY, w - t.pad * 2)
  }
}

function drawSideCard(
  ctx: CanvasRenderingContext2D,
  rect: MenuRect,
  layout: MenuCardLayout,
  modeId: ModeId,
  accent: string,
  hot: boolean,
  map: MapDef | undefined,
  best: number,
): void {
  const mode = MODES[modeId]
  const { x, y, w, h } = rect
  const compact = layout.compact
  drawPanel(ctx, x, y, w, h, 12, accent, hot)
  if (hot) {
    ctx.fillStyle = accent + '12'
    roundRect(ctx, x + 1, y + 1, w - 2, h - 2, 11)
    ctx.fill()
  }

  // Short wide frames (portal iframes, landscape desktop) get trimmed art and tighter type.
  const dense = !compact && h < 200
  const detail = compact || dense
  const artH = compact
    ? h >= 96
      ? Math.min(66, Math.round(h * 0.35))
      : 0
    : dense
      ? Math.round(Math.min(62, Math.max(36, h * 0.36)))
      : Math.round(Math.min(132, Math.max(54, h * 0.38)))
  if (map && artH > 16) {
    drawMapSceneArt(ctx, map, x + 1, y + 1, w - 2, artH, { radius: 11 })
    ctx.fillStyle = 'rgba(6, 9, 15, 0.5)'
    ctx.fillRect(x + 1, y + artH, w - 2, 1.5)
  }

  const compactMetrics = detail
    ? {
        pad: 11,
        titlePx: compact ? (w < 164 ? 15 : 17) : w < 160 ? 16 : 18,
        titleY: artH > 0 ? y + artH + 18 : y + 21,
        mapY: artH > 0 ? y + artH + 31 : y + 34,
        descY: artH > 0 ? y + artH + 45 : y + 47,
        lineH: 12.5,
        descPx: 10.5,
        hintY: y + h - (compact ? 8 : 9),
        hintPx: compact ? 9.5 : 10,
      }
    : {
        pad: 16,
        titlePx: w < 190 ? 18 : 22,
        titleY: y + artH + 27,
        mapY: y + artH + 42,
        descY: y + artH + 57,
        lineH: 15,
        descPx: w < 190 ? 11 : 12,
        hintY: y + h - 13,
        hintPx: 11,
      }
  const pad = compactMetrics.pad
  const textMaxW = w - pad * 2

  ctx.textAlign = 'left'
  ctx.textBaseline = 'alphabetic'
  ctx.fillStyle = accent
  ctx.font = `700 ${compactMetrics.titlePx}px ${FONT_DISPLAY}`
  ctx.fillText(mode.name.toUpperCase(), x + pad, compactMetrics.titleY, textMaxW)

  ctx.fillStyle = THEME.textMuted
  ctx.font = `600 ${compact ? 9.5 : dense ? 10 : 10.5}px ${FONT_UI}`
  const mapName = map?.name ?? ''
  const tag = compact ? mapName : `${mapName.toUpperCase()} · ${mode.endless ? 'ENDLESS' : `${mode.waves.length} WAVES`}`
  ctx.fillText(ellipsize(ctx, tag, textMaxW), x + pad, compactMetrics.mapY)

  const hint = compact ? `Tap · ${MODE_ORDER.indexOf(modeId) + 1}` : `Click or press ${MODE_ORDER.indexOf(modeId) + 1}`
  ctx.font = `${compactMetrics.hintPx}px ${FONT_UI}`
  const hintW = ctx.measureText(hint).width
  const bestLabel = best > 0 ? `Best ${best}` : ''
  let bestW = 0
  if (best > 0) {
    ctx.font = `700 ${compactMetrics.hintPx}px ${FONT_UI}`
    bestW = ctx.measureText(bestLabel).width
  }
  const bottomY = compactMetrics.hintY
  const showTagline = !compact && !dense && h >= 236 && !!map
  const descLimitY = bottomY - (compact ? 12 : showTagline ? 29 : dense ? 14 : 17) + (best > 0 && hintW + bestW + 16 > textMaxW ? -13 : 0)
  const lines = Math.floor((descLimitY - compactMetrics.descY) / compactMetrics.lineH) + 1
  if (lines >= 1) {
    ctx.fillStyle = THEME.textSoft
    ctx.font = `${compactMetrics.descPx}px ${FONT_UI}`
    const maxChars = compact ? (h < 120 ? 40 : 72) : w < 190 ? 74 : 104
    const desc = mode.description.length > maxChars ? `${mode.description.slice(0, maxChars - 1)}…` : mode.description
    wrapText(ctx, desc, x + pad, compactMetrics.descY, textMaxW, compactMetrics.lineH, Math.min(lines, compact ? 3 : 4))
  }
  if (showTagline && map) {
    ctx.fillStyle = THEME.textMuted
    ctx.font = `${compactMetrics.hintPx}px ${FONT_UI}`
    ctx.fillText(ellipsize(ctx, mapLook(map.id).tagline, textMaxW), x + pad, bottomY - 23)
  }

  ctx.fillStyle = THEME.textDim
  ctx.font = `${compactMetrics.hintPx}px ${FONT_UI}`
  ctx.textAlign = 'left'
  ctx.fillText(hint, x + pad, bottomY)
  if (best > 0) {
    ctx.fillStyle = THEME.gold
    ctx.font = `700 ${compactMetrics.hintPx}px ${FONT_UI}`
    ctx.textAlign = 'right'
    const sameLine = hintW + bestW + 14 <= textMaxW
    ctx.fillText(bestLabel, x + w - pad, bottomY - (sameLine ? 0 : 13))
    ctx.textAlign = 'left'
  }
}

interface BannerCardOpts {
  enabled: boolean
  hot: boolean
  accent: string
  title: string
  subtitle: string
  right: string
  rightTone: 'accent' | 'gold' | 'muted'
}

/** Slim rounded banner used by the Continue and Daily cards under the Classic hero. */
function drawBannerCard(ctx: CanvasRenderingContext2D, rect: MenuRect, o: BannerCardOpts): void {
  const { x, y, w, h } = rect
  ctx.save()
  if (o.enabled) {
    drawPanel(ctx, x, y, w, h, 10, o.accent, o.hot)
    if (o.hot) {
      ctx.fillStyle = o.accent + '14'
      roundRect(ctx, x + 1, y + 1, w - 2, h - 2, 9)
      ctx.fill()
    }
  } else {
    ctx.fillStyle = THEME.slate900
    ctx.strokeStyle = THEME.border
    ctx.lineWidth = 1
    roundRect(ctx, x + 0.5, y + 0.5, w - 1, h - 1, 10)
    ctx.fill()
    ctx.stroke()
  }
  const small = h < 56 || w < 250
  const pad = small ? 10 : 14
  const titlePx = small ? 11 : 15
  const subPx = small ? 10.5 : 11.5
  const titleY = y + h * 0.42
  const subY = y + h * 0.72
  ctx.textBaseline = 'alphabetic'
  ctx.textAlign = 'left'
  ctx.fillStyle = o.enabled ? o.accent : THEME.textDim
  ctx.font = `700 ${titlePx}px ${FONT_DISPLAY}`
  let rightW = 0
  if (o.right) {
    ctx.font = `700 ${small ? 10 : 11}px ${FONT_UI}`
    rightW = ctx.measureText(o.right).width
  }
  const titleMaxW = w - pad * 2 - (rightW > 0 ? rightW + 10 : 0)
  ctx.font = `700 ${titlePx}px ${FONT_DISPLAY}`
  ctx.fillText(ellipsize(ctx, o.title.toUpperCase(), titleMaxW), x + pad, titleY)
  if (o.right) {
    ctx.textAlign = 'right'
    ctx.fillStyle =
      o.rightTone === 'gold'
        ? THEME.gold
        : o.rightTone === 'muted' || !o.enabled
          ? THEME.textDim
          : o.accent
    ctx.font = `700 ${small ? 10 : 11}px ${FONT_UI}`
    ctx.fillText(o.right, x + w - pad, titleY + (small ? 0 : 1))
    ctx.textAlign = 'left'
  }
  ctx.fillStyle = o.enabled ? THEME.textSoft : THEME.textDim
  ctx.font = `${subPx}px ${FONT_UI}`
  ctx.fillText(ellipsize(ctx, o.subtitle, w - pad * 2), x + pad, subY)
  ctx.restore()
}

function drawUtilityCards(
  ctx: CanvasRenderingContext2D,
  layout: MenuCardLayout,
  saved: SavedRunSummary | null,
  daily: MenuDailyInfo | null,
  hoverUtility: 'continue' | 'daily' | null,
): void {
  const compact = layout.compact
  const [contRect, dailyRect] = layout.utilityCards
  const hasSave = !!saved
  let contSub = 'No saved run'
  let contRight = ''
  if (saved) {
    const modeName = MODES[saved.mode]?.name ?? saved.mode
    const mapName = MAPS[saved.mapId]?.name ?? ''
    const versus = saved.mode === 'duel' || saved.mode === 'ctf'
    const waveText = versus ? 'Bout' : `Wave ${saved.wave + 1}`
    const dailyName = saved.daily ? `Daily ${dailyDateLabel(saved.daily.date)}` : ''
    const smallContinue = compact || contRect.h < 56 || contRect.w < 250
    if (smallContinue) {
      contSub = `${saved.daily ? 'Daily' : modeName} · ${mapName}`
      contRight = waveText
    } else {
      contSub = `${dailyName ? `${dailyName} · ${mapName}` : modeName} · ${waveText}`
      contRight = '▶ Resume'
    }
  }
  drawBannerCard(ctx, contRect, {
    enabled: hasSave,
    hot: hoverUtility === 'continue' && hasSave,
    accent: THEME.brass,
    title: `${hasSave ? '▶ ' : ''}Continue`,
    subtitle: contSub,
    right: contRight,
    rightTone: hasSave ? 'accent' : 'muted',
  })

  const dDate = daily ? dailyDateLabel(daily.date) : ''
  const dMode = daily ? (MODES[daily.mode]?.name ?? daily.mode) : ''
  const dMap = daily ? (MAPS[daily.mapId]?.name ?? '') : ''
  const best = daily?.best ?? 0
  const resume = !!daily?.resume
  const smallDaily = dailyRect.h < 56 || dailyRect.w < 250
  const dTitle = smallDaily ? `Daily · ${dDate}` : 'Daily Challenge'
  const dSub = daily
    ? compact
      ? `${dMode}${best > 0 ? ` · Best ${best}` : ''}`
      : smallDaily
        ? `${dMode} · ${dMap}`
        : `${dDate} UTC · ${dMode} · ${dMap}`
    : 'Today’s seed is loading'
  const dRight = resume
    ? smallDaily
      ? 'Resume'
      : '▶ Resume'
    : smallDaily
      ? best > 0
        ? `Best ${best}`
        : 'Play'
      : best > 0
        ? `Best ${best}`
        : '▶ Play'
  drawBannerCard(ctx, dailyRect, {
    enabled: !!daily,
    hot: hoverUtility === 'daily' && !!daily,
    accent: '#63b8c9',
    title: dTitle,
    subtitle: dSub,
    right: dRight,
    rightTone: !resume && best > 0 ? 'gold' : 'accent',
  })
}

/** Hit region for the Continue / Daily cards under the Classic hero. */
export function menuUtilityHitTest(
  x: number,
  y: number,
  width: number,
  height?: number,
): 'continue' | 'daily' | null {
  const [cont, daily] = getMenuCardLayout(width, MODE_ORDER.length, height).utilityCards
  const inside = (r: MenuRect) => x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h
  if (inside(cont)) return 'continue'
  if (inside(daily)) return 'daily'
  return null
}

export function drawMenu(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  hover: number,
  difficulty: DifficultyId = 'normal',
  hoverDiff = -1,
  meta?: MenuMeta,
): void {
  const mapPick = {
    classicMapId: meta?.classicMapId ?? MAP_FOR_MODE.classic,
    hoverMapPicker: !!meta?.hoverMapPicker,
  }
  drawMenuBackdrop(ctx, width, height)
  const layout = getMenuCardLayout(width, MODE_ORDER.length, height)
  const compact = layout.compact
  const short = layout.short
  const heroRect = layout.rectAt(0)

  if (compact) {
    ctx.textAlign = 'center'
    ctx.fillStyle = THEME.brass
    ctx.font = `700 11px ${FONT_UI}`
    ctx.fillText('M A Z E   T O W E R   D E F E N S E', width / 2, 27)
    ctx.fillStyle = THEME.text
    ctx.font = `700 44px ${FONT_DISPLAY}`
    ctx.fillText('Lane Defense', width / 2, 64)
    ctx.fillStyle = THEME.textMuted
    ctx.font = `12px ${FONT_UI}`
    ctx.fillText('Pick difficulty, then a mode', width / 2, 84)
  } else if (short) {
    // One compact header row so cards keep their height on 800x450 and 1024x576 frames.
    ctx.textAlign = 'left'
    ctx.fillStyle = THEME.brass
    ctx.font = `700 10px ${FONT_UI}`
    ctx.fillText('M A Z E   T O W E R   D E F E N S E', heroRect.x, 19)
    ctx.fillStyle = THEME.text
    ctx.font = `700 40px ${FONT_DISPLAY}`
    ctx.fillText('Lane Defense', heroRect.x - 1, 55)
    ctx.fillStyle = THEME.textSoft
    ctx.font = `12px ${FONT_UI}`
    ctx.fillText('Build the maze, bend the route, hold the line.', heroRect.x, 70)
    ctx.textAlign = 'right'
    ctx.fillStyle = THEME.textMuted
    ctx.font = `600 10px ${FONT_UI}`
    ctx.fillText('7 MAPS · 5 MODES · SOLO & VERSUS', width - heroRect.x, 19)
    ctx.fillStyle = THEME.brassLine
    ctx.fillRect(heroRect.x, 79, width - heroRect.x * 2, 1)
  } else {
    ctx.textAlign = 'left'
    ctx.fillStyle = THEME.brass
    ctx.font = `700 12px ${FONT_UI}`
    ctx.fillText('M A Z E   T O W E R   D E F E N S E', heroRect.x, 38)
    ctx.fillStyle = THEME.text
    ctx.font = `700 58px ${FONT_DISPLAY}`
    ctx.fillText('Lane Defense', heroRect.x - 1, 92)
    ctx.fillStyle = THEME.textSoft
    ctx.font = `14px ${FONT_UI}`
    ctx.fillText('Build the maze, bend the route, hold the line.', heroRect.x, 116)
    ctx.textAlign = 'right'
    ctx.fillStyle = THEME.textMuted
    ctx.font = `600 11px ${FONT_UI}`
    ctx.fillText('7 MAPS · 5 MODES · SOLO & VERSUS', width - heroRect.x, 40)
    ctx.fillStyle = THEME.brassLine
    ctx.fillRect(heroRect.x, 126, width - heroRect.x * 2, 1)
  }

  MODE_ORDER.forEach((modeId, i) => {
    const accent = MODE_ACCENTS[modeId] ?? THEME.info
    const isClassic = modeId === 'classic'
    const map = MAPS[isClassic ? mapPick.classicMapId : MAP_FOR_MODE[modeId]] ?? MAPS[MAP_FOR_MODE[modeId]]
    const hot = hover === i
    const rect = layout.rectAt(i)
    const best = meta?.bests[modeId] ?? 0
    if (isClassic) {
      drawHeroCard(ctx, rect, layout, accent, hot, map, mapPick, best)
    } else {
      drawSideCard(ctx, rect, layout, modeId, accent, hot, map, best)
    }
  })

  drawUtilityCards(ctx, layout, meta?.savedRun ?? null, meta?.daily ?? null, meta?.hoverUtility ?? null)

  // Difficulty chips share the bottom row with achievements on desktop.
  const chipW = layout.chipW
  const chipH = layout.chipH
  let dx = layout.diffX
  const diffY = layout.diffY
  DIFFICULTY_ORDER.forEach((id, i) => {
    const def = DIFFICULTIES[id]
    const selected = difficulty === id
    const hot = hoverDiff === i
    ctx.fillStyle = selected ? 'rgba(201, 164, 92, 0.2)' : hot ? THEME.slate700 : THEME.slate850
    ctx.strokeStyle = selected ? THEME.brass : hot ? THEME.brassLine : THEME.border
    ctx.lineWidth = selected ? 2 : 1
    roundRect(ctx, dx, diffY, chipW, chipH, 8)
    ctx.fill()
    ctx.stroke()
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillStyle = selected ? THEME.brassHi : THEME.textSoft
    ctx.font = `700 ${compact ? 15 : 13}px ${FONT_UI}`
    ctx.fillText(def.name, dx + chipW / 2, diffY + (compact ? 16 : 13))
    ctx.fillStyle = selected ? THEME.brass : THEME.textMuted
    ctx.font = `${compact ? 11 : 10.5}px ${FONT_UI}`
    const blurb = def.blurb.split('·')[0]!.trim()
    const short = compact && blurb.length > 18 ? `${blurb.slice(0, 16)}…` : blurb
    ctx.fillText(ellipsize(ctx, short, chipW - 12), dx + chipW / 2, diffY + (compact ? 35 : 26))
    dx += chipW + layout.chipGap
  })
  ctx.textBaseline = 'alphabetic'

  const unlocked = meta?.unlocked ?? new Set<AchievementId>()
  drawAchievementStrip(ctx, width, height, unlocked, !!meta?.hoverStrip)

  if (!compact && !short) {
    ctx.fillStyle = THEME.textDim
    ctx.font = `11px ${FONT_UI}`
    ctx.textAlign = 'center'
    ctx.fillText(
      `E/N/H difficulty · 1–${MODE_ORDER.length} modes · [ ] Classic map · A achievements · C cosmetics · U upgrade · M mute · Esc pause`,
      width / 2,
      height - 11,
    )
  }

  if (meta?.galleryOpen) {
    drawRewardsOverlay(ctx, width, height, unlocked, meta.rewardsTab ?? 'achievements', meta.cosmeticId ?? 'slate')
  }
}

interface Rect {
  x: number
  y: number
  w: number
  h: number
}

function menuAchievementStripRect(width: number, height?: number): Rect {
  return getMenuCardLayout(width, MODE_ORDER.length, height).strip
}

function stripVisible(r: Rect, height: number): boolean {
  return r.y + r.h <= height - 2
}

export function menuAchievementStripHit(x: number, y: number, width: number, height: number): boolean {
  const r = menuAchievementStripRect(width, height)
  return stripVisible(r, height) && x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h
}

function drawAchievementStrip(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  unlocked: ReadonlySet<AchievementId>,
  hot: boolean,
): void {
  const r = menuAchievementStripRect(width, height)
  if (!stripVisible(r, height)) return
  const compact = isCompactLayout()
  ctx.fillStyle = hot ? THEME.slate700 : THEME.slate850
  ctx.strokeStyle = hot ? THEME.brassHi : THEME.brassLine
  ctx.lineWidth = hot ? 2 : 1
  roundRect(ctx, r.x, r.y, r.w, r.h, 10)
  ctx.fill()
  ctx.stroke()

  const count = ACHIEVEMENTS.filter((a) => unlocked.has(a.id)).length
  ctx.textBaseline = 'middle'
  ctx.textAlign = 'left'
  ctx.fillStyle = THEME.gold
  ctx.font = `700 12px ${FONT_UI}`
  ctx.fillText(`★ Achievements ${count}/${ACHIEVEMENTS.length}`, r.x + 12, r.y + 15)
  ctx.textAlign = 'right'
  ctx.fillStyle = hot ? THEME.text : THEME.textMuted
  ctx.font = `600 11px ${FONT_UI}`
  ctx.fillText(compact ? 'View ›' : 'View all (A) ›', r.x + r.w - 12, r.y + 15)

  const pipGap = Math.min(14, (r.w - 24) / ACHIEVEMENTS.length)
  const pipR = Math.min(4.5, pipGap * 0.36)
  const rowW = pipGap * (ACHIEVEMENTS.length - 1)
  let px = r.x + (r.w - rowW) / 2
  const py = r.y + r.h - 13
  for (const a of ACHIEVEMENTS) {
    const on = unlocked.has(a.id)
    ctx.beginPath()
    ctx.arc(px, py, pipR, 0, Math.PI * 2)
    ctx.fillStyle = on ? THEME.brass : THEME.slate600
    ctx.fill()
    if (!on) {
      ctx.strokeStyle = THEME.borderHi
      ctx.lineWidth = 1
      ctx.stroke()
    }
    px += pipGap
  }
  ctx.textAlign = 'center'
  ctx.textBaseline = 'alphabetic'
}

function ellipsize(ctx: CanvasRenderingContext2D, text: string, maxW: number): string {
  if (ctx.measureText(text).width <= maxW) return text
  let s = text
  while (s.length > 1 && ctx.measureText(`${s}…`).width > maxW) s = s.slice(0, -1)
  return `${s.trimEnd()}…`
}

interface RewardsLayout {
  px: number
  py: number
  pw: number
  ph: number
  headerH: number
  footerH: number
  rowH: number
  gridX: number
  gridY: number
  colW: number
  cols: number
  rows: number
  compact: boolean
  dense: boolean
  tabs: [MenuRect, MenuRect]
}

/** Shared geometry for the Achievements / Cosmetics rewards overlay and its hit tests. */
function rewardsLayout(width: number, height: number, tab: RewardsTab): RewardsLayout {
  const compact = isCompactLayout()
  const dense = height < 620
  const cols = tab === 'achievements' && !compact ? 2 : 1
  const rows = tab === 'achievements' ? Math.ceil(ACHIEVEMENTS.length / cols) : BOARD_THEMES.length
  const pw = compact ? width - 20 : Math.min(760, width - 48)
  const headerH = dense ? 74 : 88
  const footerH = compact || dense ? 26 : 30
  const marginY = compact || dense ? 10 : 24
  const availH = Math.max(120, height - marginY * 2 - headerH - footerH)
  const maxRowH = tab === 'achievements' ? (compact ? 44 : dense ? 34 : 52) : compact ? 64 : dense ? 50 : 64
  const minRowH = tab === 'achievements' ? 22 : 44
  const rowH = Math.max(minRowH, Math.min(maxRowH, Math.floor(availH / Math.max(1, rows))))
  const contentH = headerH + rows * rowH + footerH
  const ph = Math.min(height - marginY * 2, contentH)
  const px = (width - pw) / 2
  const py = Math.max(marginY, Math.floor((height - ph) / 2))
  const tabY = py + (dense ? 40 : 44)
  const tabH = 24
  const tabW = compact ? Math.min(104, (pw - 40) / 2) : 116
  const tabs: [MenuRect, MenuRect] = [
    { x: px + 16, y: tabY, w: tabW, h: tabH },
    { x: px + 16 + tabW + 8, y: tabY, w: tabW, h: tabH },
  ]
  return {
    px,
    py,
    pw,
    ph,
    headerH,
    footerH,
    rowH,
    gridX: px + 14,
    gridY: py + headerH - 4,
    colW: (pw - 28) / cols,
    cols,
    rows,
    compact,
    dense,
    tabs,
  }
}

/** Tab hit inside the open rewards overlay: switches Achievements / Cosmetics. */
export function menuRewardsTabHit(
  x: number,
  y: number,
  width: number,
  height: number,
  tab: RewardsTab,
): RewardsTab | null {
  const l = rewardsLayout(width, height, tab)
  const hit = (r: MenuRect) => x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h
  if (hit(l.tabs[0])) return 'achievements'
  if (hit(l.tabs[1])) return 'cosmetics'
  return null
}

/** Cosmetic row hit inside the open Cosmetics tab; returns null outside every row. */
export function menuCosmeticHitTest(x: number, y: number, width: number, height: number): BoardThemeId | null {
  const l = rewardsLayout(width, height, 'cosmetics')
  const rowW = l.pw - 28
  for (let i = 0; i < BOARD_THEMES.length; i++) {
    const ry = l.gridY + i * l.rowH
    if (x >= l.gridX && x <= l.gridX + rowW && y >= ry && y <= ry + l.rowH) return BOARD_THEMES[i]!.id
  }
  return null
}

function drawRewardsOverlay(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  unlocked: ReadonlySet<AchievementId>,
  tab: RewardsTab,
  cosmeticId: BoardThemeId,
): void {
  const l = rewardsLayout(width, height, tab)
  const { px, py, pw, ph, compact, dense } = l
  ctx.fillStyle = 'rgba(4, 7, 12, 0.84)'
  ctx.fillRect(0, 0, width, height)

  const panel = ctx.createLinearGradient(0, py, 0, py + ph)
  panel.addColorStop(0, THEME.slate800)
  panel.addColorStop(1, THEME.slate900)
  ctx.fillStyle = panel
  ctx.strokeStyle = THEME.brassLine
  ctx.lineWidth = 1.5
  roundRect(ctx, px, py, pw, ph, 14)
  ctx.fill()
  ctx.stroke()
  ctx.fillStyle = THEME.brass
  roundRect(ctx, px + 16, py + 1, pw - 32, 3, 1.5)
  ctx.fill()

  const achCount = ACHIEVEMENTS.filter((a) => unlocked.has(a.id)).length
  const themeCount = BOARD_THEMES.filter((t) => isThemeUnlocked(t.id, unlocked)).length
  ctx.textAlign = 'left'
  ctx.textBaseline = 'alphabetic'
  ctx.fillStyle = THEME.brassHi
  ctx.font = `700 ${dense ? 22 : 24}px ${FONT_DISPLAY}`
  ctx.fillText(tab === 'achievements' ? 'ACHIEVEMENTS' : 'COSMETICS', px + 18, py + (dense ? 29 : 33))
  ctx.textAlign = 'right'
  ctx.fillStyle = THEME.gold
  ctx.font = `700 ${dense ? 12 : 14}px ${FONT_UI}`
  ctx.fillText(
    tab === 'achievements' ? `${achCount}/${ACHIEVEMENTS.length} unlocked` : `${themeCount}/${BOARD_THEMES.length} unlocked`,
    px + pw - 18,
    py + (dense ? 28 : 32),
  )

  const tabLabels: [RewardsTab, string][] = [
    ['achievements', 'Achievements'],
    ['cosmetics', 'Cosmetics'],
  ]
  tabLabels.forEach(([id, label], i) => {
    const r = l.tabs[i]!
    const active = id === tab
    ctx.fillStyle = active ? 'rgba(201, 164, 92, 0.2)' : THEME.slate850
    ctx.strokeStyle = active ? THEME.brass : THEME.border
    ctx.lineWidth = active ? 1.5 : 1
    roundRect(ctx, r.x, r.y, r.w, r.h, 12)
    ctx.fill()
    ctx.stroke()
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillStyle = active ? THEME.brassHi : THEME.textMuted
    ctx.font = `700 ${compact ? 10.5 : 11}px ${FONT_UI}`
    ctx.fillText(label, r.x + r.w / 2, r.y + r.h / 2 + 0.5)
  })

  if (tab === 'achievements') {
    const { gridX, gridY, colW, cols, rowH } = l
    const tight = rowH < 34
    const badgeR = Math.max(6, Math.min(11, rowH * 0.32))
    ACHIEVEMENTS.forEach((a, i) => {
      const col = i % cols
      const row = Math.floor(i / cols)
      const cx = gridX + col * colW
      const cy = gridY + row * rowH
      const on = unlocked.has(a.id)
      const mid = cy + rowH / 2
      ctx.beginPath()
      ctx.arc(cx + badgeR + 4, mid, badgeR, 0, Math.PI * 2)
      ctx.fillStyle = on ? THEME.brass : THEME.slate700
      ctx.fill()
      ctx.strokeStyle = on ? THEME.brassHi : THEME.borderHi
      ctx.lineWidth = 1
      ctx.stroke()
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillStyle = on ? THEME.slate950 : THEME.textMuted
      ctx.font = `bold ${Math.round(badgeR * 1.1)}px ${FONT_UI}`
      ctx.fillText(on ? '★' : '?', cx + badgeR + 4, mid + 1)

      const tx = cx + badgeR * 2 + 13
      const textW = colW - (tx - cx) - 10
      ctx.textAlign = 'left'
      ctx.textBaseline = 'alphabetic'
      ctx.fillStyle = on ? THEME.text : THEME.textMuted
      ctx.font = `bold ${tight ? 11 : 13}px ${FONT_UI}`
      ctx.fillText(ellipsize(ctx, a.name, textW), tx, mid - (tight ? 1 : 2))
      const progress = on ? null : achievementProgress(a.id)
      const desc = progress ? `${a.description} (${progress})` : a.description
      ctx.fillStyle = on ? THEME.textSoft : THEME.textDim
      ctx.font = `${tight ? 9.5 : 11}px ${FONT_UI}`
      ctx.fillText(ellipsize(ctx, desc, textW), tx, mid + (tight ? 10 : 14))
    })
  } else {
    const rowW = pw - 28
    BOARD_THEMES.forEach((theme, i) => {
      const rx = l.gridX
      const ry = l.gridY + i * l.rowH
      const rowH = l.rowH
      const available = isThemeUnlocked(theme.id, unlocked)
      const equipped = cosmeticId === theme.id
      const mid = ry + rowH / 2
      const inset = 2
      if (equipped || available) {
        ctx.fillStyle = equipped ? theme.accent + '1c' : 'rgba(10, 15, 23, 0.45)'
        ctx.strokeStyle = equipped ? theme.accent + 'aa' : THEME.border
        ctx.lineWidth = equipped ? 1.5 : 1
        roundRect(ctx, rx, ry + inset, rowW, rowH - inset * 2, 9)
        ctx.fill()
        ctx.stroke()
      }
      const tall = rowH >= 56
      const sw = tall ? 54 : 38
      const sh = Math.min(26, Math.max(14, rowH - 20))
      const sx = rx + 10
      const sy = mid - sh / 2
      ctx.save()
      ctx.globalAlpha = available ? 1 : 0.45
      roundRect(ctx, sx, sy, sw, sh, 5)
      ctx.clip()
      for (let k = 0; k < 3; k++) {
        ctx.fillStyle = theme.swatch[k]!
        ctx.fillRect(sx + (k * sw) / 3, sy, sw / 3 + 0.6, sh)
      }
      ctx.restore()
      ctx.strokeStyle = available ? theme.accent + 'aa' : THEME.borderHi
      ctx.lineWidth = 1
      roundRect(ctx, sx, sy, sw, sh, 5)
      ctx.stroke()

      const tx = sx + sw + (tall ? 16 : 12)
      const status = equipped ? 'EQUIPPED' : available ? 'SELECT' : 'LOCKED'
      ctx.font = `700 ${tall ? 10.5 : 9.5}px ${FONT_UI}`
      const statusW = ctx.measureText(status).width
      const textW = Math.max(40, rx + rowW - tx - statusW - 26)
      ctx.textAlign = 'left'
      ctx.textBaseline = 'alphabetic'
      ctx.fillStyle = !available ? THEME.textMuted : equipped ? THEME.brassHi : THEME.text
      ctx.font = `700 ${tall ? 14 : 12}px ${FONT_UI}`
      ctx.fillText(ellipsize(ctx, theme.name, textW), tx, mid - (tall ? 3 : 2))
      const unlockName = theme.unlock ? achievementName(theme.unlock) : 'Default'
      const blurb = available ? theme.blurb : `Locked · Unlock “${unlockName}”`
      ctx.fillStyle = available ? THEME.textSoft : THEME.textDim
      ctx.font = `${tall ? 11 : 10}px ${FONT_UI}`
      ctx.fillText(ellipsize(ctx, blurb, textW), tx, mid + (tall ? 14 : 11))

      ctx.textAlign = 'right'
      ctx.textBaseline = 'middle'
      ctx.fillStyle = equipped ? THEME.brassHi : available ? theme.accent : THEME.textDim
      ctx.font = `700 ${tall ? 10.5 : 9.5}px ${FONT_UI}`
      ctx.fillText(status, rx + rowW - 10, mid + 0.5)
    })
  }

  ctx.textAlign = 'center'
  ctx.textBaseline = 'alphabetic'
  ctx.fillStyle = THEME.textDim
  ctx.font = `${dense ? 10 : 11}px ${FONT_UI}`
  ctx.fillText(
    tab === 'achievements'
      ? compact || dense
        ? 'Tap a tab to switch · tap outside to close'
        : 'Click a tab to switch · Esc or A to close'
      : compact || dense
        ? 'Tap an unlocked finish to equip · tap outside to close'
        : 'Click an unlocked finish to equip · Esc closes',
    width / 2,
    py + ph - (dense ? 8 : 11),
  )
}

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxW: number,
  lineH: number,
  maxLines = 8,
): void {
  const words = text.split(' ')
  let line = ''
  let ly = y
  let lines = 0
  const flush = (value: string, last: boolean) => {
    let out = value
    if (last && ctx.measureText(out).width > maxW) {
      while (out.length > 1 && ctx.measureText(`${out}…`).width > maxW) out = out.slice(0, -1)
      out = `${out}…`
    }
    ctx.fillText(out, x, ly, maxW)
    lines += 1
    ly += lineH
  }
  for (const word of words) {
    const test = line ? `${line} ${word}` : word
    if (ctx.measureText(test).width > maxW && line) {
      const last = lines + 1 >= maxLines
      flush(last ? `${line} ${word}` : line, last)
      if (last) return
      line = word
    } else {
      line = test
    }
  }
  if (line && lines < maxLines) flush(line, false)
}

export function menuHitTest(x: number, y: number, width: number, height?: number): number | null {
  const n = MODE_ORDER.length
  const cards = getMenuCardLayout(width, n, height)
  for (let i = 0; i < n; i++) {
    const r = cards.rectAt(i)
    if (x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) return i
  }
  return null
}

export function menuDifficultyHitTest(x: number, y: number, width: number, height?: number): number | null {
  const cards = getMenuCardLayout(width, MODE_ORDER.length, height)
  const { chipW, chipH, chipGap } = cards
  let dx = cards.diffX
  for (let i = 0; i < DIFFICULTY_ORDER.length; i++) {
    if (x >= dx && x <= dx + chipW && y >= cards.diffY && y <= cards.diffY + chipH) return i
    dx += chipW + chipGap
  }
  return null
}

export function drawResults(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  opts: {
    won: boolean
    score: number
    wave: number
    highScore: number
    isNewHigh: boolean
    modeName: string
    captures?: { player: number; ai: number }
    newAchievements?: string[]
    unlockedCount?: number
    totalAchievements?: number
    daily?: boolean
  },
): void {
  drawMenuBackdrop(ctx, width, height)
  const accent = opts.won ? '#2ecc71' : '#e74c3c'
  const boxW = Math.min(400, width - 24)
  const boxH = RESULTS_BOX_H
  const boxX = (width - boxW) / 2
  const boxY = resultsBoxY(height)
  ctx.save()
  ctx.textBaseline = 'alphabetic'
  ctx.translate(0, boxY - 48)
  drawPanel(ctx, boxX, 48, boxW, boxH, 16, accent, true)
  const glow = ctx.createRadialGradient(width / 2, 48, 10, width / 2, 48, boxW * 0.7)
  glow.addColorStop(0, accent + '30')
  glow.addColorStop(1, accent + '00')
  ctx.fillStyle = glow
  roundRect(ctx, boxX + 1, 49, boxW - 2, boxH - 2, 15)
  ctx.fill()
  ctx.strokeStyle = THEME.brassLine
  ctx.lineWidth = 1
  ctx.beginPath()
  ctx.moveTo(boxX + 28, 136)
  ctx.lineTo(boxX + boxW - 28, 136)
  ctx.moveTo(boxX + 28, 262)
  ctx.lineTo(boxX + boxW - 28, 262)
  ctx.stroke()

  ctx.fillStyle = accent
  ctx.font = '700 56px "Barlow Condensed", "IBM Plex Sans", system-ui, sans-serif'
  ctx.textAlign = 'center'
  ctx.fillText(opts.won ? 'VICTORY' : 'DEFEAT', width / 2, 104)

  ctx.fillStyle = '#7a879c'
  ctx.font = '13px "IBM Plex Sans", system-ui, sans-serif'
  ctx.fillText(opts.modeName.toUpperCase(), width / 2, 126, boxW - 24)

  ctx.fillStyle = '#e9edf5'
  ctx.font = '700 42px "Barlow Condensed", "IBM Plex Sans", system-ui, sans-serif'
  ctx.fillText(String(opts.score), width / 2, 194)
  ctx.fillStyle = '#a8b3c6'
  ctx.font = '12px "IBM Plex Sans", system-ui, sans-serif'
  ctx.fillText('SCORE', width / 2, 156)

  ctx.fillStyle = '#a8b3c6'
  ctx.font = '18px "IBM Plex Sans", system-ui, sans-serif'
  const tally = opts.captures ? ` ${opts.captures.player}–${opts.captures.ai}` : ''
  const waveLine =
    opts.modeName.toLowerCase().includes('capture')
      ? opts.won
        ? `Flags${tally} — you win`
        : `AI takes the flags${tally}`
      : `Wave ${opts.wave} cleared`
  ctx.fillText(waveLine, width / 2, 218)

  if (opts.isNewHigh) {
    ctx.fillStyle = '#f1c40f'
    ctx.font = 'bold 16px "IBM Plex Sans", system-ui, sans-serif'
    ctx.fillText(`★ New ${opts.daily ? 'daily best' : 'record'}: ${opts.highScore}`, width / 2, 250)
  } else {
    ctx.fillStyle = '#7a879c'
    ctx.font = '15px "IBM Plex Sans", system-ui, sans-serif'
    ctx.fillText(`${opts.daily ? 'Daily best' : 'Personal best'}: ${opts.highScore}`, width / 2, 250)
  }

  const unlocked = opts.unlockedCount ?? 0
  const total = opts.totalAchievements ?? 0
  ctx.fillStyle = '#7a879c'
  ctx.font = '12px "IBM Plex Sans", system-ui, sans-serif'
  ctx.fillText(`Achievements ${unlocked}/${total}`, width / 2, 278)
  if (opts.newAchievements && opts.newAchievements.length) {
    ctx.fillStyle = '#f1c40f'
    ctx.font = 'bold 13px "IBM Plex Sans", system-ui, sans-serif'
    wrapText(ctx, `Unlocked: ${opts.newAchievements.join(' · ')}`, width / 2, 300, boxW - 24, 18)
  }
  ctx.restore()

  const compact = isCompactLayout()
  const b = resultsButtonLayout(width, height)
  const buttons: [number, string, string, string][] = [
    [b.replayX, compact ? 'Replay' : 'Replay (R)', THEME.slate700, THEME.brass],
    [b.menuX, compact ? 'Menu' : 'Menu (Esc)', THEME.slate800, THEME.brassLine],
  ]
  for (const [bx, label, fill, stroke] of buttons) {
    ctx.fillStyle = fill
    ctx.strokeStyle = stroke
    ctx.lineWidth = 2
    roundRect(ctx, bx, b.y, b.btnW, b.btnH, 10)
    ctx.fill()
    ctx.stroke()
    ctx.fillStyle = '#e9edf5'
    ctx.font = compact ? '600 17px "IBM Plex Sans", system-ui, sans-serif' : '600 15px "IBM Plex Sans", system-ui, sans-serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(label, bx + b.btnW / 2, b.y + b.btnH / 2, b.btnW - 12)
  }
}

const RESULTS_BOX_H = 320

function resultsBoxY(height: number): number {
  return Math.max(16, Math.round((height - RESULTS_BOX_H) / 2 - 36))
}

function resultsButtonLayout(width: number, height: number) {
  const compact = isCompactLayout()
  const gap = 12
  const btnW = Math.min(compact ? 180 : 170, Math.floor((width - 48 - gap) / 2))
  const btnH = compact ? 56 : 48
  // Group the buttons under the centered result panel, clamped inside short frames.
  const groupedY = resultsBoxY(height) + RESULTS_BOX_H + (compact ? 24 : 28)
  const y = Math.max(16, Math.min(height - btnH - (compact ? 20 : 24), groupedY))
  const replayX = width / 2 - gap / 2 - btnW
  const menuX = width / 2 + gap / 2
  return { btnW, btnH, y, replayX, menuX }
}

export function resultsButtonHit(
  x: number,
  y: number,
  width: number,
  height: number,
): 'replay' | 'menu' | null {
  const b = resultsButtonLayout(width, height)
  if (y < b.y || y > b.y + b.btnH) return null
  if (x >= b.replayX && x <= b.replayX + b.btnW) return 'replay'
  if (x >= b.menuX && x <= b.menuX + b.btnW) return 'menu'
  return null
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  ctx.beginPath()
  ctx.moveTo(x + r, y)
  ctx.lineTo(x + w - r, y)
  ctx.quadraticCurveTo(x + w, y, x + w, y + r)
  ctx.lineTo(x + w, y + h - r)
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h)
  ctx.lineTo(x + r, y + h)
  ctx.quadraticCurveTo(x, y + h, x, y + h - r)
  ctx.lineTo(x, y + r)
  ctx.quadraticCurveTo(x, y, x + r, y)
  ctx.closePath()
}