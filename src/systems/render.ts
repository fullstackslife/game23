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
} from './silhouettes'
import { canvasHeight, drawHud } from '../ui/hud'
import { abilityBarRects } from '../ui/abilityBar'
import {
  getMenuCardLayout,
  hudHeight,
  isCompactLayout,
  menuDifficultyY,
  touchCanvasPx,
} from '../ui/layout'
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
import { ACHIEVEMENTS, achievementProgress, type AchievementId } from '../ui/achievements'
import { waveMatchupHints, type MatchupHintKind } from './damage'
import type { DifficultyId, EnemyId, FlagState, GameState, MapDef, ModeId } from '../core/types'

export interface MenuMeta {
  /** Personal best per mode for the selected difficulty. */
  bests: Partial<Record<ModeId, number>>
  unlocked: ReadonlySet<AchievementId>
  galleryOpen: boolean
  hoverStrip: boolean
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
  if (state.settingsOpen) drawSettingsOverlay(ctx, map, state)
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
  ctx.fillStyle = '#6a738a'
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
    ctx.fillStyle = '#c5cad6'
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
    const boxW = 340
    const boxH = 304
    return {
      boxW,
      boxH,
      bx: (w - boxW) / 2,
      by: (h - boxH) / 2,
      rowH: 30,
      gap: 12,
      titleH: 62,
      footerH: 38,
      compact: false,
    }
  }

  const boxW = Math.min(w - 24, 520)
  const maxBoxH = Math.max(280, h - 24)
  const titleH = 56
  const footerH = Math.max(touchCanvasPx(48, w), 56)
  const gap = 8
  const rowCount = 5
  const chrome = titleH + footerH + 20 + gap * (rowCount - 1)
  const idealRow = Math.max(touchCanvasPx(44, w), 64)
  const rowH = Math.max(40, Math.min(idealRow, Math.floor((maxBoxH - chrome) / rowCount)))
  const boxH = Math.min(maxBoxH, chrome + rowH * rowCount)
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

export function settingsHitTest(
  x: number,
  y: number,
  map: MapDef,
): 'volumeDown' | 'volumeUp' | 'autoStart' | 'particles' | 'path' | 'heatmap' | 'close' | null {
  const { boxW, boxH, bx, by, rowH, gap, titleH, footerH } = settingsBox(map)
  if (x < bx || x > bx + boxW || y < by || y > by + boxH) return 'close'
  const closeTop = by + boxH - footerH
  if (y >= closeTop && y <= by + boxH) return 'close'

  const volTop = by + titleH
  if (y >= volTop && y <= volTop + rowH) {
    if (x < bx + boxW / 2) return 'volumeDown'
    return 'volumeUp'
  }
  const rows: Array<{ kind: 'autoStart' | 'particles' | 'path' | 'heatmap'; top: number }> = [
    { kind: 'autoStart', top: volTop + rowH + gap },
    { kind: 'particles', top: volTop + 2 * (rowH + gap) },
    { kind: 'path', top: volTop + 3 * (rowH + gap) },
    { kind: 'heatmap', top: volTop + 4 * (rowH + gap) },
  ]
  for (const row of rows) {
    // Clamp hit area so it never reaches into the Close footer.
    const rowBottom = Math.min(row.top + rowH, closeTop - 2)
    if (y >= row.top && y <= rowBottom) return row.kind
  }
  return null
}

function drawSettingsOverlay(ctx: CanvasRenderingContext2D, map: MapDef, _state: GameState): void {
  void _state
  const w = map.cols * map.tileSize
  const h = map.rows * map.tileSize
  const s = getSettings()
  const { boxW, boxH, bx, by, rowH, gap, titleH, footerH, compact } = settingsBox(map)
  ctx.fillStyle = 'rgba(0,0,0,0.55)'
  ctx.fillRect(0, 0, w, h + hudHeight(h, w))
  ctx.fillStyle = 'rgba(16, 20, 30, 0.97)'
  ctx.strokeStyle = '#5dade2'
  roundRect(ctx, bx, by, boxW, boxH, 12)
  ctx.fill()
  ctx.stroke()
  ctx.fillStyle = '#e8eaef'
  ctx.font = compact ? 'bold 24px "IBM Plex Sans", system-ui, sans-serif' : 'bold 18px "IBM Plex Sans", system-ui, sans-serif'
  ctx.textAlign = 'center'
  ctx.fillText('Settings', bx + boxW / 2, by + (compact ? 36 : 32))

  const volTop = by + titleH
  const font = compact ? '16px "IBM Plex Sans", system-ui, sans-serif' : '13px "IBM Plex Sans", system-ui, sans-serif'
  const rows: { label: string; top: number }[] = [
    {
      label: `Volume ${Math.round(s.masterVolume * 100)}%  (− / +)`,
      top: volTop,
    },
    {
      label: `Auto-start waves: ${s.autoStartWaves ? 'on' : 'off (manual)'}`,
      top: volTop + rowH + gap,
    },
    { label: `Particles: ${s.particleDensity}`, top: volTop + 2 * (rowH + gap) },
    { label: `Path style: ${s.pathStyle}`, top: volTop + 3 * (rowH + gap) },
    {
      label: `Route heatmap: ${s.showHeatmap ? 'on' : 'off'}`,
      top: volTop + 4 * (rowH + gap),
    },
  ]
  for (const row of rows) {
    ctx.fillStyle = '#1a2230'
    ctx.strokeStyle = '#3a4558'
    roundRect(ctx, bx + 16, row.top, boxW - 32, rowH, 8)
    ctx.fill()
    ctx.stroke()
    ctx.fillStyle = '#c5cad6'
    ctx.font = font
    ctx.textBaseline = 'middle'
    ctx.fillText(row.label, bx + boxW / 2, row.top + rowH / 2)
  }

  const closeTop = by + boxH - footerH
  ctx.fillStyle = '#243044'
  ctx.strokeStyle = '#5dade2'
  roundRect(ctx, bx + 16, closeTop + 6, boxW - 32, footerH - 12, 8)
  ctx.fill()
  ctx.stroke()
  ctx.fillStyle = '#e8eaef'
  ctx.font = compact ? 'bold 16px "IBM Plex Sans", system-ui, sans-serif' : '13px "IBM Plex Sans", system-ui, sans-serif'
  ctx.textBaseline = 'middle'
  ctx.fillText(compact ? 'Close' : 'Click rows to cycle · Close', bx + boxW / 2, closeTop + footerH / 2)
  ctx.textBaseline = 'alphabetic'
}

export function applySettingsHit(hit: ReturnType<typeof settingsHitTest>): void {
  const s = getSettings()
  if (hit === 'volumeDown') updateSettings({ masterVolume: Math.max(0, s.masterVolume - 0.1) })
  if (hit === 'volumeUp') updateSettings({ masterVolume: Math.min(1, s.masterVolume + 0.1) })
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
  ctx.fillStyle = 'rgba(12, 18, 28, 0.88)'
  ctx.strokeStyle = 'rgba(93, 173, 226, 0.55)'
  ctx.lineWidth = 1.5
  roundRect(ctx, r.x, r.y, r.w, r.h, 8)
  ctx.fill()
  ctx.stroke()
  ctx.fillStyle = '#d6e4f5'
  ctx.font = compact ? '14px "IBM Plex Sans", system-ui, sans-serif' : '13px "IBM Plex Sans", system-ui, sans-serif'
  ctx.textAlign = 'left'
  ctx.textBaseline = 'middle'
  const tipY = compact ? r.y + r.h / 2 - 8 : r.y + r.h / 2
  ctx.fillText(tip, r.x + 12, tipY, r.w - 24)
  ctx.fillStyle = '#6a738a'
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
  ctx.fillStyle = '#e8eaef'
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
    const size = 26 + tower.level * 2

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
      ctx.fillStyle = '#e8eaef'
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
    const lift = flying ? e.radius * 0.85 : 0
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
      ctx.arc(e.x, e.y - lift, e.radius + 7, 0, Math.PI * 2)
      ctx.fill()
      ctx.stroke()
      ctx.restore()
    }
    if (e.carryingFlag) {
      const flagColor = e.owner === 'player' ? '#e67e22' : '#5dade2'
      drawCarriedFlagBanner(ctx, e.x, e.y - lift - e.radius - 10, flagColor)
      const arrowX = Math.max(12, Math.min(mapW - 12, e.x))
      const arrowY = Math.max(12, Math.min(mapH - 12, e.y - lift - e.radius - 30))
      drawCarrierArrow(ctx, arrowX, arrowY, aim, flagColor)
    }

    const hpFrac = Math.max(0, e.hp / e.maxHp)
    const damaged = hpFrac < 0.999
    const armorDamaged = e.maxArmor > 0 && e.armor < e.maxArmor
    const showBars = !!def.isBoss || damaged || armorDamaged || poisoned || burning
    if (!showBars) continue

    const barW = e.radius * 2.6
    const barH = def.isBoss ? 5 : 4
    const bx = e.x - barW / 2
    const by = e.y - lift - e.radius - (def.isBoss ? 16 : 12) - (versus ? 6 : 0) - (flying ? 2 : 0)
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

const DIFF_CHIP_H = 36
const DIFF_CHIP_W = 120
const DIFF_CHIP_GAP = 12
const DIFF_CHIP_H_COMPACT = 52
const DIFF_CHIP_W_COMPACT = 112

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

  ctx.fillStyle = 'rgba(14, 18, 28, 0.98)'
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
    ctx.fillStyle = '#cbd4e1'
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
  ctx.fillStyle = '#f2f5fa'
  ctx.textAlign = 'center'
  ctx.font = `bold ${compact ? 17 : 14}px "IBM Plex Sans", system-ui, sans-serif`
  ctx.fillText('Got it', w / 2, btnY + btnH / 2)
  ctx.fillStyle = '#7c869c'
  ctx.font = `${compact ? 12 : 10}px "IBM Plex Sans", system-ui, sans-serif`
  ctx.fillText('Click anywhere / Enter / Esc', w / 2, btnY - 10)
  ctx.restore()
}

function drawMenuBackdrop(ctx: CanvasRenderingContext2D, width: number, height: number): void {
  const g = ctx.createRadialGradient(width / 2, height * 0.3, 40, width / 2, height * 0.45, Math.max(width, height) * 0.8)
  g.addColorStop(0, '#1d241a')
  g.addColorStop(0.6, '#10150f')
  g.addColorStop(1, '#080a07')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, width, height)
  ctx.strokeStyle = 'rgba(214, 226, 170, 0.045)'
  ctx.lineWidth = 1
  ctx.beginPath()
  for (let i = 0; i <= width; i += 42) {
    ctx.moveTo(i + 0.5, 0)
    ctx.lineTo(i + 0.5, height)
  }
  for (let j = 0; j <= height; j += 42) {
    ctx.moveTo(0, j + 0.5)
    ctx.lineTo(width, j + 0.5)
  }
  ctx.stroke()
  const v = ctx.createLinearGradient(0, 0, 0, height)
  v.addColorStop(0, 'rgba(0,0,0,0.25)')
  v.addColorStop(0.2, 'rgba(0,0,0,0)')
  v.addColorStop(0.8, 'rgba(0,0,0,0)')
  v.addColorStop(1, 'rgba(0,0,0,0.35)')
  ctx.fillStyle = v
  ctx.fillRect(0, 0, width, height)
}

/** Raised panel: vertical gradient, top highlight, inner bevel and an accent edge. */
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
  g.addColorStop(0, hot ? 'rgba(44, 54, 40, 0.98)' : 'rgba(30, 37, 28, 0.97)')
  g.addColorStop(1, hot ? 'rgba(26, 32, 24, 0.98)' : 'rgba(17, 21, 16, 0.97)')
  ctx.fillStyle = g
  ctx.strokeStyle = hot ? accent : 'rgba(150, 164, 120, 0.28)'
  ctx.lineWidth = hot ? 2 : 1
  roundRect(ctx, x, y, w, h, r)
  ctx.fill()
  ctx.stroke()
  ctx.strokeStyle = 'rgba(255, 255, 240, 0.07)'
  ctx.lineWidth = 1
  roundRect(ctx, x + 1.5, y + 1.5, w - 3, h - 3, Math.max(2, r - 1.5))
  ctx.stroke()
  ctx.save()
  ctx.beginPath()
  roundRect(ctx, x, y, w, h, r)
  ctx.clip()
  ctx.fillStyle = accent
  ctx.globalAlpha = hot ? 0.95 : 0.7
  ctx.fillRect(x, y, w, 3)
  ctx.restore()
}

export function drawMapSchematic(
  ctx: CanvasRenderingContext2D,
  map: MapDef,
  x: number,
  y: number,
  boxW: number,
  boxH: number,
): void {
  const cols = map.cols
  const rows = map.rows
  const scale = Math.min(boxW / cols, boxH / rows)
  const offX = x + (boxW - cols * scale) / 2
  const offY = y + (boxH - rows * scale) / 2
  ctx.fillStyle = '#0a0e12'
  roundRect(ctx, x, y, boxW, boxH, 6)
  ctx.fill()
  ctx.strokeStyle = '#2a3840'
  ctx.stroke()
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      const t = map.tiles[row * cols + col]
      const px = offX + col * scale
      const py = offY + row * scale
      if (t === 'blocked') {
        ctx.fillStyle = map.id === 'openYard' ? '#3a3428' : '#2a3040'
      } else if (t === 'spawn') ctx.fillStyle = '#1e6b45'
      else if (t === 'exit') ctx.fillStyle = '#8b2e2a'
      else ctx.fillStyle = '#1a2622'
      ctx.fillRect(px, py, scale - 0.5, scale - 0.5)
    }
  }
  const route = computeRoute(map, new Set())
  if (route && route.cells.length > 1) {
    const buildCells = route.cells.filter((c) => tileAt(map, c.col, c.row) === 'build')
    const strokeCells = buildCells.length >= 2 ? buildCells : route.cells
    ctx.strokeStyle = 'rgba(52, 152, 219, 0.75)'
    ctx.lineWidth = Math.max(1.2, scale * 0.35)
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    ctx.beginPath()
    const cellCenter = (col: number, row: number) => ({
      x: offX + (col + 0.5) * scale,
      y: offY + (row + 0.5) * scale,
    })
    const c0 = strokeCells[0]
    const p0 = cellCenter(c0.col, c0.row)
    ctx.moveTo(p0.x, p0.y)
    for (let i = 1; i < strokeCells.length; i++) {
      const c = strokeCells[i]
      const p = cellCenter(c.col, c.row)
      ctx.lineTo(p.x, p.y)
    }
    ctx.stroke()
  }
}

interface MenuCardMetrics {
  showSchematic: boolean
  schemW: number
  schemH: number
  padX: number
  textMaxW: number
}

function menuCardMetrics(cardW: number, cardH: number, compact: boolean, hasMap: boolean): MenuCardMetrics {
  const showSchematic = hasMap && (!compact ? cardW > 140 : cardW >= 176)
  const schemCap = compact ? 64 : 84
  const schemW = showSchematic ? Math.min(schemCap, Math.round(cardW * (cardW < 170 ? 0.38 : 0.42))) : 0
  const schemH = compact ? Math.min(34, cardH - 28) : Math.min(56, cardH - 28)
  const padX = cardW < 170 ? 12 : 16
  const textMaxW = showSchematic ? cardW - schemW - padX - 16 : cardW - padX * 2
  return { showSchematic, schemW, schemH, padX, textMaxW }
}

/** Classic card's map cycler pill (sits on the map-name line). */
function classicMapPillRect(width: number): { x: number; y: number; w: number; h: number } | null {
  const idx = MODE_ORDER.indexOf('classic')
  if (idx < 0) return null
  const compact = isCompactLayout()
  const cards = getMenuCardLayout(width, MODE_ORDER.length)
  const { x, y } = cards.cardAt(idx)
  const m = menuCardMetrics(cards.cardW, cards.cardH, compact, true)
  return {
    x: x + m.padX - 4,
    y: y + (compact ? 30 : 36),
    w: m.textMaxW + 8,
    h: compact ? 20 : 18,
  }
}

/** -1 / +1 when the Classic map pill is hit (left third steps back), otherwise null. */
export function menuMapPickerHitTest(x: number, y: number, width: number): -1 | 1 | null {
  const r = classicMapPillRect(width)
  if (!r) return null
  if (x < r.x || x > r.x + r.w || y < r.y || y > r.y + r.h) return null
  return x < r.x + r.w / 3 ? -1 : 1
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
  const compact = isCompactLayout()
  ctx.textAlign = 'center'
  ctx.fillStyle = '#c9b66a'
  ctx.font = compact ? '600 13px "Barlow Condensed", "IBM Plex Sans", system-ui, sans-serif' : '600 12px "Barlow Condensed", "IBM Plex Sans", system-ui, sans-serif'
  ctx.fillText('M A Z E   T O W E R   D E F E N S E', width / 2, compact ? 32 : 42)
  ctx.fillStyle = '#eef0e0'
  ctx.font = compact ? '700 44px "Barlow Condensed", "IBM Plex Sans", system-ui, sans-serif' : '700 54px "Barlow Condensed", "IBM Plex Sans", system-ui, sans-serif'
  ctx.fillText('Lane Defense', width / 2, compact ? 72 : 88)

  ctx.font = compact ? '14px "IBM Plex Sans", system-ui, sans-serif' : '15px "IBM Plex Sans", system-ui, sans-serif'
  ctx.fillStyle = '#8b93a8'
  ctx.fillText(
    compact ? 'Pick difficulty, then a mode' : 'Choose difficulty, then a mode — build the maze, bend the route',
    width / 2,
    compact ? 94 : 112,
  )

  const n = MODE_ORDER.length
  const cards = getMenuCardLayout(width, n)

  MODE_ORDER.forEach((modeId, i) => {
    const mode = MODES[modeId]
    const accent = MODE_ACCENTS[modeId] ?? '#5b8def'
    const isClassic = modeId === 'classic'
    const map = MAPS[isClassic ? mapPick.classicMapId : MAP_FOR_MODE[modeId]] ?? MAPS[MAP_FOR_MODE[modeId]]
    const hot = hover === i
    const { x, y } = cards.cardAt(i)
    const { cardW, cardH } = cards
    drawPanel(ctx, x, y, cardW, cardH, 12, accent, hot)
    if (hot) {
      ctx.fillStyle = accent + '14'
      roundRect(ctx, x + 1, y + 1, cardW - 2, cardH - 2, 11)
      ctx.fill()
    }
    const { showSchematic, schemW, schemH, padX, textMaxW } = menuCardMetrics(cardW, cardH, compact, !!map)
    if (map && showSchematic) {
      drawMapSchematic(ctx, map, x + cardW - schemW - 10, y + 14, schemW, schemH)
    }
    ctx.fillStyle = accent
    const titlePx = compact ? (cardH < 110 ? 15 : 17) : cardW < 170 ? 15 : 20
    ctx.font = `700 ${titlePx + 3}px "Barlow Condensed", "IBM Plex Sans", system-ui, sans-serif`
    ctx.textAlign = 'left'
    ctx.fillText(mode.name, x + padX, y + (compact ? 26 : 32), textMaxW)
    const pill = isClassic ? classicMapPillRect(width) : null
    if (pill) {
      ctx.fillStyle = mapPick.hoverMapPicker ? accent + '40' : 'rgba(91, 141, 239, 0.14)'
      ctx.strokeStyle = mapPick.hoverMapPicker ? accent : accent + '66'
      ctx.lineWidth = 1
      roundRect(ctx, pill.x, pill.y, pill.w, pill.h, pill.h / 2)
      ctx.fill()
      ctx.stroke()
      ctx.fillStyle = '#c8d4f0'
      ctx.font = 'bold 10px "IBM Plex Sans", system-ui, sans-serif'
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText(`‹ ${map?.name ?? ''} ›`, pill.x + pill.w / 2, pill.y + pill.h / 2 + 0.5, pill.w - 8)
      ctx.textAlign = 'left'
      ctx.textBaseline = 'alphabetic'
    } else {
      ctx.fillStyle = '#6a738a'
      ctx.font = '10px "IBM Plex Sans", system-ui, sans-serif'
      ctx.fillText(map?.name ?? '', x + padX, y + (compact ? 42 : 48), textMaxW)
    }
    ctx.fillStyle = '#9aa3b5'
    ctx.font = compact ? '11px "IBM Plex Sans", system-ui, sans-serif' : '12px "IBM Plex Sans", system-ui, sans-serif'
    const descMax = textMaxW
    const descLimit = compact ? (cardH < 110 ? 42 : 64) : cardW < 170 ? 56 : 90
    const desc =
      mode.description.length > descLimit
        ? `${mode.description.slice(0, descLimit - 2)}…`
        : mode.description
    const descY = compact ? (isClassic ? (cardH >= 128 ? 74 : 64) : 56) : 72
    const lineH = compact ? 13 : 14
    const maxLines = Math.max(1, Math.floor((cardH - 28 - descY) / lineH) + 1)
    wrapText(ctx, desc, x + padX, y + descY, descMax, lineH, maxLines)
    ctx.fillStyle = '#5a6278'
    ctx.font = '11px "IBM Plex Sans", system-ui, sans-serif'
    const hint = compact ? `Tap · ${i + 1}` : `Click or press ${i + 1}`
    ctx.fillText(hint, x + padX, y + cardH - 12)
    const best = meta?.bests[modeId] ?? 0
    if (best > 0) {
      const label = `Best ${best}`
      ctx.font = 'bold 11px "IBM Plex Sans", system-ui, sans-serif'
      const sameLine = ctx.measureText(hint).width + ctx.measureText(label).width + 12 <= cardW - padX * 2
      ctx.fillStyle = '#c9a227'
      ctx.textAlign = 'right'
      ctx.fillText(label, x + cardW - padX, y + cardH - (sameLine ? 12 : 27))
      ctx.textAlign = 'left'
    }
  })

  const chipW = compact
    ? Math.min(
        DIFF_CHIP_W_COMPACT,
        Math.floor((width - 28 - (DIFFICULTY_ORDER.length - 1) * DIFF_CHIP_GAP) / DIFFICULTY_ORDER.length),
      )
    : DIFF_CHIP_W
  const chipH = compact ? DIFF_CHIP_H_COMPACT : DIFF_CHIP_H
  const dTotal = DIFFICULTY_ORDER.length * chipW + (DIFFICULTY_ORDER.length - 1) * DIFF_CHIP_GAP
  let dx = (width - dTotal) / 2
  const diffY = menuDifficultyY(cards)
  DIFFICULTY_ORDER.forEach((id, i) => {
    const def = DIFFICULTIES[id]
    const selected = difficulty === id
    const hot = hoverDiff === i
    ctx.fillStyle = selected ? 'rgba(52, 62, 40, 0.98)' : hot ? 'rgba(34, 41, 30, 0.95)' : 'rgba(17, 21, 16, 0.92)'
    ctx.strokeStyle = selected ? '#c9b66a' : 'rgba(150, 164, 120, 0.28)'
    ctx.lineWidth = selected ? 2 : 1
    roundRect(ctx, dx, diffY, chipW, chipH, 8)
    ctx.fill()
    ctx.stroke()
    ctx.fillStyle = selected ? '#e8eaef' : '#9aa3b5'
    ctx.font = 'bold 13px "IBM Plex Sans", system-ui, sans-serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(def.name, dx + chipW / 2, diffY + (compact ? 16 : 13))
    ctx.fillStyle = selected ? '#c5cdb4' : '#9aa38c'
    ctx.font = compact ? '11px "IBM Plex Sans", system-ui, sans-serif' : '11px "IBM Plex Sans", system-ui, sans-serif'
    const blurb = def.blurb.split('·')[0]!.trim()
    const short = compact && blurb.length > 18 ? `${blurb.slice(0, 16)}…` : blurb
    ctx.fillText(short, dx + chipW / 2, diffY + (compact ? 34 : 26))
    dx += chipW + DIFF_CHIP_GAP
  })

  ctx.textBaseline = 'alphabetic'
  const unlocked = meta?.unlocked ?? new Set<AchievementId>()
  drawAchievementStrip(ctx, width, height, unlocked, !!meta?.hoverStrip)

  // Compact menus give the footer's space to the achievement strip.
  if (!compact) {
    ctx.fillStyle = '#5a6278'
    ctx.font = '12px "IBM Plex Sans", system-ui, sans-serif'
    ctx.textAlign = 'center'
    ctx.fillText(
      `E/N/H difficulty · 1–${n} modes · [ ] Classic map · A achievements · U upgrade · M mute · Esc pause`,
      width / 2,
      height - 28,
    )
  }

  if (meta?.galleryOpen) drawAchievementGallery(ctx, width, height, unlocked)
}

interface Rect {
  x: number
  y: number
  w: number
  h: number
}

function menuAchievementStripRect(width: number): Rect {
  const compact = isCompactLayout()
  const cards = getMenuCardLayout(width, MODE_ORDER.length)
  const diffBottom = menuDifficultyY(cards) + (compact ? DIFF_CHIP_H_COMPACT : DIFF_CHIP_H)
  const w = Math.min(compact ? width - 28 : 440, width - 28)
  return { x: (width - w) / 2, y: diffBottom + (compact ? 10 : 18), w, h: compact ? 46 : 44 }
}

function stripVisible(r: Rect, height: number): boolean {
  return r.y + r.h <= height - 2
}

export function menuAchievementStripHit(x: number, y: number, width: number, height: number): boolean {
  const r = menuAchievementStripRect(width)
  return stripVisible(r, height) && x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h
}

function drawAchievementStrip(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  unlocked: ReadonlySet<AchievementId>,
  hot: boolean,
): void {
  const r = menuAchievementStripRect(width)
  if (!stripVisible(r, height)) return
  const compact = isCompactLayout()
  ctx.fillStyle = hot ? 'rgba(44, 50, 34, 0.98)' : 'rgba(17, 21, 16, 0.92)'
  ctx.strokeStyle = hot ? '#f1c40f' : 'rgba(150, 164, 120, 0.28)'
  ctx.lineWidth = hot ? 2 : 1
  roundRect(ctx, r.x, r.y, r.w, r.h, 10)
  ctx.fill()
  ctx.stroke()

  const count = ACHIEVEMENTS.filter((a) => unlocked.has(a.id)).length
  ctx.textBaseline = 'middle'
  ctx.textAlign = 'left'
  ctx.fillStyle = '#f1c40f'
  ctx.font = 'bold 12px "IBM Plex Sans", system-ui, sans-serif'
  ctx.fillText(`★ Achievements ${count}/${ACHIEVEMENTS.length}`, r.x + 12, r.y + 15)
  ctx.textAlign = 'right'
  ctx.fillStyle = hot ? '#e8eaef' : '#8b93a8'
  ctx.font = '12px "IBM Plex Sans", system-ui, sans-serif'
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
    ctx.fillStyle = on ? '#f1c40f' : '#232a3a'
    ctx.fill()
    if (!on) {
      ctx.strokeStyle = '#3a4256'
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

function drawAchievementGallery(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  unlocked: ReadonlySet<AchievementId>,
): void {
  const compact = isCompactLayout()
  ctx.fillStyle = 'rgba(6, 8, 12, 0.82)'
  ctx.fillRect(0, 0, width, height)

  const cols = compact ? 1 : 2
  const rows = Math.ceil(ACHIEVEMENTS.length / cols)
  const headerH = 60
  const footerH = 30
  const maxRowH = compact ? 44 : 52
  const pw = compact ? width - 20 : Math.min(720, width - 48)
  const availH = (compact ? height - 24 : height - 48) - headerH - footerH
  const rowH = Math.max(26, Math.min(maxRowH, Math.floor(availH / rows)))
  const ph = headerH + rows * rowH + footerH
  const px = (width - pw) / 2
  const py = Math.max(12, (height - ph) / 2)

  ctx.fillStyle = 'rgba(20, 25, 17, 0.98)'
  ctx.strokeStyle = '#f1c40f88'
  ctx.lineWidth = 2
  roundRect(ctx, px, py, pw, ph, 14)
  ctx.fill()
  ctx.stroke()

  const count = ACHIEVEMENTS.filter((a) => unlocked.has(a.id)).length
  ctx.textAlign = 'left'
  ctx.textBaseline = 'alphabetic'
  ctx.fillStyle = '#e8eaef'
  ctx.font = 'bold 20px "IBM Plex Sans", system-ui, sans-serif'
  ctx.fillText('Achievements', px + 18, py + 34)
  ctx.textAlign = 'right'
  ctx.fillStyle = '#f1c40f'
  ctx.font = 'bold 14px "IBM Plex Sans", system-ui, sans-serif'
  ctx.fillText(`${count}/${ACHIEVEMENTS.length} unlocked`, px + pw - 18, py + 34)

  const gridX = px + 14
  const gridY = py + headerH - 6
  const colW = (pw - 28) / cols
  const tight = rowH < 36
  const badgeR = Math.min(12, rowH * 0.32)
  ACHIEVEMENTS.forEach((a, i) => {
    const col = i % cols
    const row = Math.floor(i / cols)
    const cx = gridX + col * colW
    const cy = gridY + row * rowH
    const on = unlocked.has(a.id)
    const mid = cy + rowH / 2

    ctx.beginPath()
    ctx.arc(cx + badgeR + 4, mid, badgeR, 0, Math.PI * 2)
    ctx.fillStyle = on ? '#f1c40f' : '#232a3a'
    ctx.fill()
    ctx.strokeStyle = on ? '#f8e08e' : '#3a4256'
    ctx.lineWidth = 1
    ctx.stroke()
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillStyle = on ? '#1a1406' : '#5a6278'
    ctx.font = `bold ${Math.round(badgeR * 1.1)}px "IBM Plex Sans", system-ui, sans-serif`
    ctx.fillText(on ? '★' : '?', cx + badgeR + 4, mid + 1)

    const tx = cx + badgeR * 2 + 14
    const textW = colW - (tx - cx) - 10
    ctx.textAlign = 'left'
    ctx.textBaseline = 'alphabetic'
    ctx.fillStyle = on ? '#e8eaef' : '#7a8296'
    ctx.font = `bold ${tight ? 12 : 13}px "IBM Plex Sans", system-ui, sans-serif`
    ctx.fillText(ellipsize(ctx, a.name, textW), tx, mid - (tight ? 1 : 2))
    const progress = on ? null : achievementProgress(a.id)
    const desc = progress ? `${a.description} (${progress})` : a.description
    ctx.fillStyle = on ? '#9aa3b5' : '#565e72'
    ctx.font = `${tight ? 10 : 11}px "IBM Plex Sans", system-ui, sans-serif`
    ctx.fillText(ellipsize(ctx, desc, textW), tx, mid + (tight ? 11 : 14))
  })

  ctx.textAlign = 'center'
  ctx.fillStyle = '#5a6278'
  ctx.font = '12px "IBM Plex Sans", system-ui, sans-serif'
  ctx.fillText(compact ? 'Tap anywhere to close' : 'Click, Esc or A to close', width / 2, py + ph - 12)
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

export function menuHitTest(x: number, y: number, width: number): number | null {
  const n = MODE_ORDER.length
  const cards = getMenuCardLayout(width, n)
  for (let i = 0; i < n; i++) {
    const { x: cx, y: cy } = cards.cardAt(i)
    if (x >= cx && x <= cx + cards.cardW && y >= cy && y <= cy + cards.cardH) return i
  }
  return null
}

export function menuDifficultyHitTest(x: number, y: number, width: number): number | null {
  const compact = isCompactLayout()
  const chipW = compact
    ? Math.min(
        DIFF_CHIP_W_COMPACT,
        Math.floor((width - 28 - (DIFFICULTY_ORDER.length - 1) * DIFF_CHIP_GAP) / DIFFICULTY_ORDER.length),
      )
    : DIFF_CHIP_W
  const chipH = compact ? DIFF_CHIP_H_COMPACT : DIFF_CHIP_H
  const cards = getMenuCardLayout(width, MODE_ORDER.length)
  const diffY = menuDifficultyY(cards)
  const dTotal = DIFFICULTY_ORDER.length * chipW + (DIFFICULTY_ORDER.length - 1) * DIFF_CHIP_GAP
  let dx = (width - dTotal) / 2
  for (let i = 0; i < DIFFICULTY_ORDER.length; i++) {
    if (x >= dx && x <= dx + chipW && y >= diffY && y <= diffY + chipH) return i
    dx += chipW + DIFF_CHIP_GAP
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
  },
): void {
  drawMenuBackdrop(ctx, width, height)
  const accent = opts.won ? '#2ecc71' : '#e74c3c'
  const boxW = Math.min(400, width - 24)
  const boxH = 320
  const boxX = (width - boxW) / 2
  drawPanel(ctx, boxX, 48, boxW, boxH, 16, accent, true)
  const glow = ctx.createRadialGradient(width / 2, 48, 10, width / 2, 48, boxW * 0.7)
  glow.addColorStop(0, accent + '30')
  glow.addColorStop(1, accent + '00')
  ctx.fillStyle = glow
  roundRect(ctx, boxX + 1, 49, boxW - 2, boxH - 2, 15)
  ctx.fill()
  ctx.strokeStyle = 'rgba(214, 226, 170, 0.14)'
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

  ctx.fillStyle = '#8b93a8'
  ctx.font = '13px "IBM Plex Sans", system-ui, sans-serif'
  ctx.fillText(opts.modeName.toUpperCase(), width / 2, 126)

  ctx.fillStyle = '#e8eaef'
  ctx.font = '700 42px "Barlow Condensed", "IBM Plex Sans", system-ui, sans-serif'
  ctx.fillText(String(opts.score), width / 2, 194)
  ctx.fillStyle = '#9aa3b5'
  ctx.font = '12px "IBM Plex Sans", system-ui, sans-serif'
  ctx.fillText('SCORE', width / 2, 156)

  ctx.fillStyle = '#c5cad6'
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
    ctx.fillText(`★ New record: ${opts.highScore}`, width / 2, 250)
  } else {
    ctx.fillStyle = '#6a738a'
    ctx.font = '15px "IBM Plex Sans", system-ui, sans-serif'
    ctx.fillText(`Personal best: ${opts.highScore}`, width / 2, 250)
  }

  const unlocked = opts.unlockedCount ?? 0
  const total = opts.totalAchievements ?? 0
  ctx.fillStyle = '#8b93a8'
  ctx.font = '12px "IBM Plex Sans", system-ui, sans-serif'
  ctx.fillText(`Achievements ${unlocked}/${total}`, width / 2, 278)
  if (opts.newAchievements && opts.newAchievements.length) {
    ctx.fillStyle = '#f1c40f'
    ctx.font = 'bold 13px "IBM Plex Sans", system-ui, sans-serif'
    wrapText(ctx, `Unlocked: ${opts.newAchievements.join(' · ')}`, width / 2, 300, boxW - 24, 18)
  }

  const compact = isCompactLayout()
  const b = resultsButtonLayout(width, height)
  const buttons: [number, string, string, string][] = [
    [b.replayX, compact ? 'Replay' : 'Replay (R)', '#1f3a2c', '#2ecc71'],
    [b.menuX, compact ? 'Menu' : 'Menu (Esc)', '#262b1e', '#c9b66a'],
  ]
  for (const [bx, label, fill, stroke] of buttons) {
    ctx.fillStyle = fill
    ctx.strokeStyle = stroke
    ctx.lineWidth = 2
    roundRect(ctx, bx, b.y, b.btnW, b.btnH, 10)
    ctx.fill()
    ctx.stroke()
    ctx.fillStyle = '#e8eaef'
    ctx.font = compact ? '600 17px "IBM Plex Sans", system-ui, sans-serif' : '600 15px "IBM Plex Sans", system-ui, sans-serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(label, bx + b.btnW / 2, b.y + b.btnH / 2, b.btnW - 12)
  }
}

function resultsButtonLayout(width: number, height: number) {
  const compact = isCompactLayout()
  const gap = 12
  const btnW = Math.min(compact ? 180 : 170, Math.floor((width - 48 - gap) / 2))
  const btnH = compact ? 56 : 48
  const y = height - (compact ? 88 : 72)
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