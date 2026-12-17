import { ENEMIES, waveCountScale } from '../content/enemies'
import { canBuild, MAP_FOR_MODE, MAPS, tileAt } from '../content/maps'
import { DIFFICULTIES, DIFFICULTY_ORDER } from '../content/difficulty'
import { getWave, MODE_ORDER, MODES } from '../content/modes'
import { tutorialTip } from '../content/tutorial'
import { TOWERS, towerStats } from '../content/towers'
import { shakeOffset } from './juice'
import { occupiedSet } from './economy'
import {
  canPlaceWithoutBlocking,
  computeRoute,
  findSpawnExit,
  tileCenter,
  towerBlockSetWithExtra,
  type GridCell,
} from './pathfind'
import {
  drawEnemyShape,
  drawLaserBeam,
  drawProjectileShape,
  drawTowerIcon,
} from './silhouettes'
import { drawHud } from '../ui/hud'
import {
  getMenuCardLayout,
  hudHeight,
  isCompactLayout,
  menuDifficultyY,
  touchCanvasPx,
} from '../ui/layout'
import { getSettings, updateSettings, type GameSettings } from '../ui/settings'
import { chokePressure, isDefendPhase, isBuildPhase } from './mazing'
import { effectiveComboMul } from '../content/duel'
import { isCtf, isVersus } from './duel'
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

/** Blocked tiles read as intentional terrain (rock / wall / water), not missing cells. */
function drawBlockedTerrain(
  ctx: CanvasRenderingContext2D,
  map: MapDef,
  _col: number,
  _row: number,
  x: number,
  y: number,
  tileSize: number,
): void {
  const rock = map.id === 'openYard'

  if (rock) {
    ctx.fillStyle = '#14120f'
    ctx.fillRect(x, y, tileSize, tileSize)
    ctx.fillStyle = '#2c2820'
    ctx.fillRect(x + 2, y + 4, tileSize - 6, tileSize - 8)
    ctx.strokeStyle = '#4a4438'
    ctx.strokeRect(x + 2.5, y + 4.5, tileSize - 7, tileSize - 9)
    ctx.fillStyle = '#3d3830'
    ctx.beginPath()
    ctx.moveTo(x + tileSize * 0.35, y + tileSize * 0.3)
    ctx.lineTo(x + tileSize * 0.7, y + tileSize * 0.25)
    ctx.lineTo(x + tileSize * 0.75, y + tileSize * 0.65)
    ctx.lineTo(x + tileSize * 0.3, y + tileSize * 0.7)
    ctx.closePath()
    ctx.fill()
    ctx.fillStyle = 'rgba(180, 160, 120, 0.65)'
    ctx.font = '7px system-ui, sans-serif'
    ctx.textAlign = 'center'
    ctx.fillText('ROCK', x + tileSize / 2, y + tileSize - 5)
  } else {
    ctx.fillStyle = '#12141a'
    ctx.fillRect(x, y, tileSize, tileSize)
    ctx.fillStyle = '#1e2230'
    ctx.fillRect(x + 1, y + 1, tileSize - 2, tileSize - 2)
    ctx.strokeStyle = '#3d4560'
    ctx.strokeRect(x + 0.5, y + 0.5, tileSize - 1, tileSize - 1)
    ctx.fillStyle = '#252b3a'
    for (let i = 0; i < 3; i++) {
      const bx = x + 6 + i * 12
      ctx.fillRect(bx, y + 8, 8, tileSize - 16)
    }
    ctx.fillStyle = 'rgba(140, 150, 175, 0.7)'
    ctx.font = '7px system-ui, sans-serif'
    ctx.textAlign = 'center'
    ctx.fillText('WALL', x + tileSize / 2, y + tileSize - 5)
  }
  ctx.lineWidth = 1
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

function drawPortalTile(
  ctx: CanvasRenderingContext2D,
  map: MapDef,
  col: number,
  row: number,
  kind: 'spawn' | 'exit',
  duel = false,
): void {
  const { tileSize } = map
  const x = col * tileSize
  const y = row * tileSize
  const isSpawn = kind === 'spawn'
  const label = duel ? (isSpawn ? 'YOU' : 'AI') : isSpawn ? 'IN' : 'OUT'
  const accent = isSpawn ? '#27ae60' : '#c0392b'
  const accentDark = isSpawn ? '#1e8449' : '#922b21'
  const base = isSpawn ? '#14241c' : '#241418'

  ctx.fillStyle = base
  ctx.fillRect(x, y, tileSize, tileSize)
  ctx.fillStyle = isSpawn ? 'rgba(39,174,96,0.16)' : 'rgba(192,57,43,0.16)'
  ctx.fillRect(x + 3, y + 3, tileSize - 6, tileSize - 6)
  ctx.strokeStyle = accent
  ctx.lineWidth = 2
  ctx.strokeRect(x + 2, y + 2, tileSize - 4, tileSize - 4)
  ctx.lineWidth = 1

  const cx = x + tileSize / 2
  const cy = y + tileSize * 0.38
  ctx.fillStyle = accent
  ctx.beginPath()
  if (isSpawn) {
    ctx.moveTo(cx - tileSize * 0.1, cy)
    ctx.lineTo(cx + tileSize * 0.12, cy - tileSize * 0.12)
    ctx.lineTo(cx + tileSize * 0.12, cy + tileSize * 0.12)
  } else {
    ctx.moveTo(cx + tileSize * 0.1, cy)
    ctx.lineTo(cx - tileSize * 0.12, cy - tileSize * 0.12)
    ctx.lineTo(cx - tileSize * 0.12, cy + tileSize * 0.12)
  }
  ctx.closePath()
  ctx.fill()

  ctx.fillStyle = accentDark
  ctx.font = 'bold 9px system-ui, sans-serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(label, cx, y + tileSize * 0.76)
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
  drawEnemies(ctx, state)
  drawFlags(ctx, state)
  drawProjectiles(ctx, state)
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
  drawHud(ctx, map, state)
  if (state.settingsOpen) drawSettingsOverlay(ctx, map, state)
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
  ctx.font = '10px system-ui, sans-serif'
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
    ctx.font = '11px system-ui, sans-serif'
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
  ctx.font = compact ? 'bold 15px system-ui, sans-serif' : 'bold 11px system-ui, sans-serif'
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
  ctx.font = 'bold 12px system-ui, sans-serif'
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
    const boxW = 320
    const boxH = 260
    return {
      boxW,
      boxH,
      bx: (w - boxW) / 2,
      by: (h - boxH) / 2,
      rowH: 30,
      gap: 15,
      titleH: 70,
      footerH: 36,
      compact: false,
    }
  }

  const boxW = Math.min(w - 24, 520)
  const maxBoxH = Math.max(280, h - 24)
  const titleH = 56
  const footerH = Math.max(touchCanvasPx(48, w), 56)
  const gap = 8
  const rowCount = 4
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
): 'volumeDown' | 'volumeUp' | 'particles' | 'path' | 'heatmap' | 'close' | null {
  const { boxW, boxH, bx, by, rowH, gap, titleH, footerH } = settingsBox(map)
  if (x < bx || x > bx + boxW || y < by || y > by + boxH) return 'close'
  const closeTop = by + boxH - footerH
  if (y >= closeTop && y <= by + boxH) return 'close'

  const volTop = by + titleH
  if (y >= volTop && y <= volTop + rowH) {
    if (x < bx + boxW / 2) return 'volumeDown'
    return 'volumeUp'
  }
  const rows: Array<{ kind: 'particles' | 'path' | 'heatmap'; top: number }> = [
    { kind: 'particles', top: volTop + rowH + gap },
    { kind: 'path', top: volTop + 2 * (rowH + gap) },
    { kind: 'heatmap', top: volTop + 3 * (rowH + gap) },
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
  ctx.font = compact ? 'bold 24px system-ui, sans-serif' : 'bold 18px system-ui, sans-serif'
  ctx.textAlign = 'center'
  ctx.fillText('Settings', bx + boxW / 2, by + (compact ? 36 : 32))

  const volTop = by + titleH
  const font = compact ? '16px system-ui, sans-serif' : '13px system-ui, sans-serif'
  const rows: { label: string; top: number }[] = [
    {
      label: `Volume ${Math.round(s.masterVolume * 100)}%  (− / +)`,
      top: volTop,
    },
    { label: `Particles: ${s.particleDensity}`, top: volTop + rowH + gap },
    { label: `Path style: ${s.pathStyle}`, top: volTop + 2 * (rowH + gap) },
    {
      label: `Route heatmap: ${s.showHeatmap ? 'on' : 'off'}`,
      top: volTop + 3 * (rowH + gap),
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
  ctx.font = compact ? 'bold 16px system-ui, sans-serif' : '13px system-ui, sans-serif'
  ctx.textBaseline = 'middle'
  ctx.fillText(compact ? 'Close' : 'Click rows to cycle · Close', bx + boxW / 2, closeTop + footerH / 2)
  ctx.textBaseline = 'alphabetic'
}

export function applySettingsHit(hit: ReturnType<typeof settingsHitTest>): void {
  const s = getSettings()
  if (hit === 'volumeDown') updateSettings({ masterVolume: Math.max(0, s.masterVolume - 0.1) })
  if (hit === 'volumeUp') updateSettings({ masterVolume: Math.min(1, s.masterVolume + 0.1) })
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
  const a = Math.min(0.55, state.leakFlash * 0.45)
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
  ctx.font = compact ? '14px system-ui, sans-serif' : '13px system-ui, sans-serif'
  ctx.textAlign = 'left'
  ctx.textBaseline = 'middle'
  const tipY = compact ? r.y + r.h / 2 - 8 : r.y + r.h / 2
  ctx.fillText(tip, r.x + 12, tipY, r.w - 24)
  ctx.fillStyle = '#6a738a'
  ctx.font = compact ? '12px system-ui, sans-serif' : '11px system-ui, sans-serif'
  if (compact) {
    ctx.textAlign = 'left'
    ctx.fillText('Tap tip to dismiss', r.x + 12, r.y + r.h - 14)
  } else {
    ctx.textAlign = 'right'
    ctx.fillText('Tip · Esc / click dismiss', r.x + r.w - 12, tipY)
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
  ctx.font = 'bold 12px system-ui, sans-serif'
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
    ctx.font = `bold ${Math.round(13 * f.scale)}px system-ui, sans-serif`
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
  ctx.font = `bold ${Math.round(36 * scale)}px system-ui, sans-serif`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.shadowColor = '#3498db'
  ctx.shadowBlur = 12
  ctx.fillText(`Wave ${state.waveBannerNum}`, w / 2, mapH * 0.31)
  ctx.fillStyle = '#5dade2'
  ctx.font = '14px system-ui, sans-serif'
  ctx.shadowBlur = 0
  ctx.fillText('Enemies incoming', w / 2, mapH * 0.36)
  ctx.restore()
}

function drawMap(ctx: CanvasRenderingContext2D, map: MapDef, state: GameState): void {
  const { cols, rows, tileSize, tiles } = map
  const versus = isVersus(state)
  const mid = Math.floor(cols / 2)
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      const t = tiles[row * cols + col]
      const x = col * tileSize
      const y = row * tileSize
      if (t === 'build') {
        ctx.fillStyle = '#141c19'
        ctx.fillRect(x, y, tileSize, tileSize)
        ctx.fillStyle = '#1c2824'
        ctx.fillRect(x + 1, y + 1, tileSize - 2, tileSize - 3)
        if (versus) {
          ctx.fillStyle = col < mid ? 'rgba(52, 152, 219, 0.06)' : 'rgba(230, 126, 34, 0.06)'
          ctx.fillRect(x + 1, y + 1, tileSize - 2, tileSize - 3)
        }
        ctx.strokeStyle = '#2a3832'
        ctx.strokeRect(x + 0.5, y + 0.5, tileSize - 1, tileSize - 1)
        if ((col + row) % 2 === 0) {
          ctx.fillStyle = 'rgba(255,255,255,0.02)'
          ctx.fillRect(x + 4, y + 4, 2, 2)
        }
      } else if (t === 'blocked') {
        drawBlockedTerrain(ctx, map, col, row, x, y, tileSize)
      }
    }
  }

  if (versus) {
    ctx.strokeStyle = 'rgba(255,255,255,0.12)'
    ctx.setLineDash([4, 6])
    ctx.beginPath()
    ctx.moveTo(mid * tileSize + 0.5, 0)
    ctx.lineTo(mid * tileSize + 0.5, rows * tileSize)
    ctx.stroke()
    ctx.setLineDash([])
  }

  drawPathHeatmap(ctx, map, state)
  const routeStroke = routePolylineOnBuildTiles(map, state.routeCells)
  const pathStyle = getSettings().pathStyle
  const pathColor =
    pathStyle === 'colorblind' ? 'rgba(230, 126, 34, 0.7)' : 'rgba(52, 152, 219, 0.55)'
  drawRoutePolyline(ctx, routeStroke, pathColor, tileSize * 0.12)

  const ends = findSpawnExit(map)
  if (ends) {
    drawPortalTile(ctx, map, ends.spawn.col, ends.spawn.row, 'spawn', versus)
    drawPortalTile(ctx, map, ends.exit.col, ends.exit.row, 'exit', versus)
  }
}

function drawPathHeatmap(ctx: CanvasRenderingContext2D, map: MapDef, state: GameState): void {
  if (!getSettings().showHeatmap) return
  const cells = state.routeCells
  if (cells.length < 2) return
  const ts = map.tileSize
  for (let i = 0; i < cells.length; i++) {
    const t = i / (cells.length - 1)
    const a = 0.06 + t * 0.18
    const c = cells[i]!
    ctx.fillStyle = `rgba(231, 76, 60, ${a})`
    ctx.fillRect(c.col * ts + 2, c.row * ts + 2, ts - 4, ts - 4)
  }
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
  ctx.font = 'bold 13px system-ui, sans-serif'
  const tw = ctx.measureText(text).width + 28
  const th = 30
  const tx = (w - tw) / 2
  const ty = map.rows * map.tileSize * 0.1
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
  ctx.fillStyle = f.ok ? 'rgba(46, 204, 113, 0.28)' : 'rgba(231, 76, 60, 0.32)'
  ctx.fillRect(f.col * ts, f.row * ts, ts, ts)
  ctx.strokeStyle = f.ok ? '#2ecc71' : '#e74c3c'
  ctx.lineWidth = 3
  ctx.strokeRect(f.col * ts - grow, f.row * ts - grow, ts + grow * 2, ts + grow * 2)
  ctx.restore()
}

function drawPlacementGhost(ctx: CanvasRenderingContext2D, map: MapDef, state: GameState): void {
  if (state.selectedTowerId != null || !state.selectedTower) return
  if (state.hoverCol < 0 || state.hoverRow < 0) return
  const def = TOWERS[state.selectedTower]
  const stats = towerStats(def, 1, null)
  const x = state.hoverCol * map.tileSize + map.tileSize / 2
  const y = state.hoverRow * map.tileSize + map.tileSize / 2
  const onBuild = canBuild(map, state.hoverCol, state.hoverRow, occupiedSet(state))
  const routeOk = onBuild && canPlaceWithoutBlocking(map, state, state.hoverCol, state.hoverRow)
  const ok = state.gold >= def.cost && routeOk

  const ts = map.tileSize
  ctx.save()
  ctx.fillStyle = ok ? 'rgba(46, 204, 113, 0.16)' : 'rgba(231, 76, 60, 0.14)'
  ctx.fillRect(state.hoverCol * ts, state.hoverRow * ts, ts, ts)
  ctx.strokeStyle = ok ? 'rgba(46, 204, 113, 0.85)' : 'rgba(231, 76, 60, 0.8)'
  ctx.lineWidth = 2
  ctx.strokeRect(state.hoverCol * ts + 1, state.hoverRow * ts + 1, ts - 2, ts - 2)
  ctx.restore()

  drawTowerIcon(ctx, state.selectedTower, x, y, 28, def.color, def.accentColor, ok ? 0.85 : 0.45, {
    level: 1,
  })

  ctx.strokeStyle = ok ? 'rgba(91, 141, 239, 0.5)' : 'rgba(231, 76, 60, 0.5)'
  ctx.lineWidth = 1
  ctx.beginPath()
  ctx.arc(x, y, stats.range, 0, Math.PI * 2)
  ctx.stroke()

  if (onBuild && !routeOk) {
    ctx.fillStyle = 'rgba(231, 76, 60, 0.35)'
    ctx.fillRect(
      state.hoverCol * map.tileSize,
      state.hoverRow * map.tileSize,
      map.tileSize,
      map.tileSize,
    )
  }

  if (routeOk) {
    const preview = computeRoute(
      map,
      towerBlockSetWithExtra(state, { col: state.hoverCol, row: state.hoverRow }),
    )
    if (preview) {
      const previewStroke = routePolylineOnBuildTiles(map, preview.cells)
      drawRoutePolyline(ctx, previewStroke, 'rgba(46, 204, 113, 0.55)', map.tileSize * 0.1)
    }
  }
}

/** Orthogonal maze path stroke — matches grid waypoints enemies follow. */
function drawRoutePolyline(
  ctx: CanvasRenderingContext2D,
  path: { x: number; y: number }[],
  color: string,
  width: number,
): void {
  if (path.length < 2) return
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  ctx.beginPath()
  ctx.moveTo(path[0].x, path[0].y)
  for (let i = 1; i < path.length; i++) ctx.lineTo(path[i].x, path[i].y)

  ctx.strokeStyle = 'rgba(0,0,0,0.45)'
  ctx.lineWidth = width + 5
  ctx.stroke()

  ctx.strokeStyle = color
  ctx.lineWidth = width
  ctx.stroke()

  ctx.strokeStyle = 'rgba(255,255,255,0.12)'
  ctx.lineWidth = Math.max(1, width * 0.35)
  ctx.setLineDash([width * 0.8, width * 1.2])
  ctx.stroke()
  ctx.setLineDash([])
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
      ctx.font = 'bold 9px system-ui, sans-serif'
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

function drawEnemies(ctx: CanvasRenderingContext2D, state: GameState): void {
  for (const e of state.enemies) {
    if (e.hp <= 0) continue
    const def = ENEMIES[e.type]
    const flash = e.hitFlash > 0
    const slowed = state.elapsed < e.slowUntil && e.slowFactor < 0.95
    const poisoned = e.poisonUntil > state.elapsed && e.poisonDps > 0
    const burning = e.burnUntil > state.elapsed && e.burnDps > 0
    const tint =
      isVersus(state) ? (e.owner === 'player' ? '#5dade2' : '#e67e22') : def.color
    drawEnemyShape(ctx, e.type, e.x, e.y, e.radius, tint, flash, e.armor, e.maxArmor, {
      slowed,
      poisoned,
      burning,
      flying: !!def.traits?.flying,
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
      ctx.arc(e.x, e.y, e.radius + 7, 0, Math.PI * 2)
      ctx.fill()
      ctx.stroke()
      ctx.restore()
    }
    if (e.carryingFlag) {
      drawCarriedFlagBanner(ctx, e.x, e.y - e.radius - 10, e.owner === 'player' ? '#e67e22' : '#5dade2')
    }

    const barW = e.radius * 2.6
    const barH = 4
    const bx = e.x - barW / 2
    const by = e.y - e.radius - (def.isBoss ? 16 : 12) - (def.traits?.flying ? 4 : 0)
    const hpFrac = Math.max(0, e.hp / e.maxHp)
    drawHealthBar(ctx, bx, by, barW, barH, hpFrac, '#2ecc71', '#1a1a1a')

    if (e.maxArmor > 0) {
      drawHealthBar(ctx, bx, by - 6, barW, 3, Math.max(0, e.armor / e.maxArmor), '#5dade2', '#1a2530')
    }
    let statusY = by - (e.maxArmor > 0 ? 11 : 6)
    if (poisoned) {
      const pFrac = Math.min(1, (e.poisonUntil - state.elapsed) / 3)
      drawHealthBar(ctx, bx, statusY, barW, 2, pFrac, '#9b59b6', '#2a1a30')
      statusY -= 5
    }
    if (burning) {
      const bFrac = Math.min(1, (e.burnUntil - state.elapsed) / 3)
      drawHealthBar(ctx, bx, statusY, barW, 2, bFrac, '#e74c3c', '#2a1510')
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

function drawProjectiles(ctx: CanvasRenderingContext2D, state: GameState): void {
  for (const p of state.projectiles) {
    if (!p.alive) continue
    const accent = TOWERS[p.sourceTower]?.accentColor ?? 'rgba(255,255,255,0.5)'
    drawProjectileShape(ctx, p.sourceTower, p.x, p.y, p.vx, p.vy, p.color, accent)
  }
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
  classic: '#5b8def',
  survival: '#1abc9c',
  bossRush: '#e67e22',
  duel: '#9b59b6',
  ctf: '#27ae60',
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

function drawFlags(ctx: CanvasRenderingContext2D, state: GameState): void {
  if (!isCtf(state)) return
  for (const flag of state.flags) {
    if (flag.status === 'carried') continue
    drawFlagStand(ctx, flag)
  }
}

function drawFlagStand(ctx: CanvasRenderingContext2D, flag: FlagState): void {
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
}

function drawMenuBackdrop(ctx: CanvasRenderingContext2D, width: number, height: number): void {
  const g = ctx.createRadialGradient(width / 2, height * 0.35, 40, width / 2, height * 0.4, width * 0.75)
  g.addColorStop(0, '#161c28')
  g.addColorStop(1, '#0a0c10')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, width, height)
  ctx.strokeStyle = 'rgba(255,255,255,0.04)'
  for (let i = 0; i < width; i += 48) {
    ctx.beginPath()
    ctx.moveTo(i, 0)
    ctx.lineTo(i, height)
    ctx.stroke()
  }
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
  const showSchematic = hasMap && (!compact ? cardW > 140 : cardW >= 280)
  const schemW = showSchematic ? Math.min(84, Math.round(cardW * (cardW < 170 ? 0.38 : 0.42))) : 0
  const schemH = Math.min(56, cardH - 28)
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
  ctx.fillStyle = '#5dade2'
  ctx.font = compact ? 'bold 12px system-ui, sans-serif' : 'bold 11px system-ui, sans-serif'
  ctx.fillText('MAZE TOWER DEFENSE', width / 2, compact ? 32 : 42)
  ctx.fillStyle = '#e8eaef'
  ctx.font = compact ? 'bold 34px system-ui, sans-serif' : 'bold 40px system-ui, sans-serif'
  ctx.fillText('Lane Defense', width / 2, compact ? 68 : 82)

  ctx.font = compact ? '14px system-ui, sans-serif' : '15px system-ui, sans-serif'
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
    ctx.fillStyle = hot ? 'rgba(30, 38, 56, 0.98)' : 'rgba(18, 22, 34, 0.96)'
    ctx.strokeStyle = hot ? accent : '#333a4d'
    ctx.lineWidth = hot ? 2 : 1
    roundRect(ctx, x, y, cardW, cardH, 12)
    ctx.fill()
    ctx.stroke()
    if (hot) {
      ctx.fillStyle = accent + '18'
      roundRect(ctx, x + 1, y + 1, cardW - 2, cardH - 2, 11)
      ctx.fill()
    }
    const { showSchematic, schemW, schemH, padX, textMaxW } = menuCardMetrics(cardW, cardH, compact, !!map)
    if (map && showSchematic) {
      drawMapSchematic(ctx, map, x + cardW - schemW - 10, y + 14, schemW, schemH)
    }
    ctx.fillStyle = accent
    const titlePx = compact ? (cardH < 110 ? 15 : 17) : cardW < 170 ? 15 : 20
    ctx.font = `bold ${titlePx}px system-ui, sans-serif`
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
      ctx.font = 'bold 10px system-ui, sans-serif'
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText(`‹ ${map?.name ?? ''} ›`, pill.x + pill.w / 2, pill.y + pill.h / 2 + 0.5, pill.w - 8)
      ctx.textAlign = 'left'
      ctx.textBaseline = 'alphabetic'
    } else {
      ctx.fillStyle = '#6a738a'
      ctx.font = '10px system-ui, sans-serif'
      ctx.fillText(map?.name ?? '', x + padX, y + (compact ? 42 : 48), textMaxW)
    }
    ctx.fillStyle = '#9aa3b5'
    ctx.font = compact ? '11px system-ui, sans-serif' : '12px system-ui, sans-serif'
    const descMax = showSchematic ? Math.max(60, cardW - schemW - padX - 16) : cardW - padX * 2
    const descLimit = compact ? (cardH < 110 ? 34 : 52) : cardW < 170 ? 28 : 42
    const desc =
      mode.description.length > descLimit
        ? `${mode.description.slice(0, descLimit - 2)}…`
        : mode.description
    wrapText(ctx, desc, x + padX, y + (compact ? 58 : 72), descMax, compact ? 13 : 14)
    ctx.fillStyle = '#5a6278'
    ctx.font = '11px system-ui, sans-serif'
    const hint = compact ? `Tap · ${i + 1}` : `Click or press ${i + 1}`
    ctx.fillText(hint, x + padX, y + cardH - 12)
    const best = meta?.bests[modeId] ?? 0
    if (best > 0) {
      const label = `Best ${best}`
      ctx.font = 'bold 11px system-ui, sans-serif'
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
    ctx.fillStyle = selected ? 'rgba(40, 55, 78, 0.98)' : hot ? 'rgba(28, 34, 48, 0.95)' : 'rgba(16, 20, 30, 0.92)'
    ctx.strokeStyle = selected ? '#5dade2' : '#333a4d'
    ctx.lineWidth = selected ? 2 : 1
    roundRect(ctx, dx, diffY, chipW, chipH, 8)
    ctx.fill()
    ctx.stroke()
    ctx.fillStyle = selected ? '#e8eaef' : '#9aa3b5'
    ctx.font = 'bold 13px system-ui, sans-serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(def.name, dx + chipW / 2, diffY + (compact ? 16 : 13))
    ctx.fillStyle = '#6a738a'
    ctx.font = compact ? '11px system-ui, sans-serif' : '10px system-ui, sans-serif'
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
    ctx.font = '12px system-ui, sans-serif'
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
  ctx.fillStyle = hot ? 'rgba(34, 40, 58, 0.98)' : 'rgba(16, 20, 30, 0.92)'
  ctx.strokeStyle = hot ? '#f1c40f' : '#333a4d'
  ctx.lineWidth = hot ? 2 : 1
  roundRect(ctx, r.x, r.y, r.w, r.h, 10)
  ctx.fill()
  ctx.stroke()

  const count = ACHIEVEMENTS.filter((a) => unlocked.has(a.id)).length
  ctx.textBaseline = 'middle'
  ctx.textAlign = 'left'
  ctx.fillStyle = '#f1c40f'
  ctx.font = 'bold 12px system-ui, sans-serif'
  ctx.fillText(`★ Achievements ${count}/${ACHIEVEMENTS.length}`, r.x + 12, r.y + 15)
  ctx.textAlign = 'right'
  ctx.fillStyle = hot ? '#e8eaef' : '#8b93a8'
  ctx.font = '12px system-ui, sans-serif'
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

  ctx.fillStyle = 'rgba(16, 20, 30, 0.98)'
  ctx.strokeStyle = '#f1c40f88'
  ctx.lineWidth = 2
  roundRect(ctx, px, py, pw, ph, 14)
  ctx.fill()
  ctx.stroke()

  const count = ACHIEVEMENTS.filter((a) => unlocked.has(a.id)).length
  ctx.textAlign = 'left'
  ctx.textBaseline = 'alphabetic'
  ctx.fillStyle = '#e8eaef'
  ctx.font = 'bold 20px system-ui, sans-serif'
  ctx.fillText('Achievements', px + 18, py + 34)
  ctx.textAlign = 'right'
  ctx.fillStyle = '#f1c40f'
  ctx.font = 'bold 14px system-ui, sans-serif'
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
    ctx.font = `bold ${Math.round(badgeR * 1.1)}px system-ui, sans-serif`
    ctx.fillText(on ? '★' : '?', cx + badgeR + 4, mid + 1)

    const tx = cx + badgeR * 2 + 14
    const textW = colW - (tx - cx) - 10
    ctx.textAlign = 'left'
    ctx.textBaseline = 'alphabetic'
    ctx.fillStyle = on ? '#e8eaef' : '#7a8296'
    ctx.font = `bold ${tight ? 12 : 13}px system-ui, sans-serif`
    ctx.fillText(ellipsize(ctx, a.name, textW), tx, mid - (tight ? 1 : 2))
    const progress = on ? null : achievementProgress(a.id)
    const desc = progress ? `${a.description} (${progress})` : a.description
    ctx.fillStyle = on ? '#9aa3b5' : '#565e72'
    ctx.font = `${tight ? 10 : 11}px system-ui, sans-serif`
    ctx.fillText(ellipsize(ctx, desc, textW), tx, mid + (tight ? 11 : 14))
  })

  ctx.textAlign = 'center'
  ctx.fillStyle = '#5a6278'
  ctx.font = '12px system-ui, sans-serif'
  ctx.fillText(compact ? 'Tap anywhere to close' : 'Click, Esc or A to close', width / 2, py + ph - 12)
}

function wrapText(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, maxW: number, lineH: number): void {
  const words = text.split(' ')
  let line = ''
  let ly = y
  for (const word of words) {
    const test = line ? `${line} ${word}` : word
    if (ctx.measureText(test).width > maxW && line) {
      ctx.fillText(line, x, ly)
      line = word
      ly += lineH
    } else {
      line = test
    }
  }
  if (line) ctx.fillText(line, x, ly)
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
  ctx.fillStyle = accent + '33'
  roundRect(ctx, (width - boxW) / 2, 48, boxW, boxH, 16)
  ctx.fill()
  ctx.strokeStyle = accent + '88'
  ctx.lineWidth = 2
  ctx.stroke()

  ctx.fillStyle = accent
  ctx.font = 'bold 42px system-ui, sans-serif'
  ctx.textAlign = 'center'
  ctx.fillText(opts.won ? 'Victory' : 'Defeat', width / 2, 100)

  ctx.fillStyle = '#8b93a8'
  ctx.font = '13px system-ui, sans-serif'
  ctx.fillText(opts.modeName.toUpperCase(), width / 2, 126)

  ctx.fillStyle = '#e8eaef'
  ctx.font = 'bold 28px system-ui, sans-serif'
  ctx.fillText(String(opts.score), width / 2, 180)
  ctx.fillStyle = '#9aa3b5'
  ctx.font = '12px system-ui, sans-serif'
  ctx.fillText('SCORE', width / 2, 160)

  ctx.fillStyle = '#c5cad6'
  ctx.font = '18px system-ui, sans-serif'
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
    ctx.font = 'bold 16px system-ui, sans-serif'
    ctx.fillText(`★ New record: ${opts.highScore}`, width / 2, 250)
  } else {
    ctx.fillStyle = '#6a738a'
    ctx.font = '15px system-ui, sans-serif'
    ctx.fillText(`Personal best: ${opts.highScore}`, width / 2, 250)
  }

  const unlocked = opts.unlockedCount ?? 0
  const total = opts.totalAchievements ?? 0
  ctx.fillStyle = '#8b93a8'
  ctx.font = '12px system-ui, sans-serif'
  ctx.fillText(`Achievements ${unlocked}/${total}`, width / 2, 278)
  if (opts.newAchievements && opts.newAchievements.length) {
    ctx.fillStyle = '#f1c40f'
    ctx.font = 'bold 13px system-ui, sans-serif'
    wrapText(ctx, `Unlocked: ${opts.newAchievements.join(' · ')}`, width / 2, 300, boxW - 24, 18)
  }

  const compact = isCompactLayout()
  const b = resultsButtonLayout(width, height)
  const buttons: [number, string, string, string][] = [
    [b.replayX, compact ? 'Replay' : 'Replay (R)', '#1f3a2c', '#2ecc71'],
    [b.menuX, compact ? 'Menu' : 'Menu (Esc)', '#1a2438', '#5b8def'],
  ]
  for (const [bx, label, fill, stroke] of buttons) {
    ctx.fillStyle = fill
    ctx.strokeStyle = stroke
    ctx.lineWidth = 2
    roundRect(ctx, bx, b.y, b.btnW, b.btnH, 10)
    ctx.fill()
    ctx.stroke()
    ctx.fillStyle = '#e8eaef'
    ctx.font = compact ? '600 17px system-ui, sans-serif' : '600 15px system-ui, sans-serif'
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