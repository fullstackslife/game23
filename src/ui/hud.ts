import { DIFFICULTIES } from '../content/difficulty'
import { effectiveComboMul } from '../content/duel'
import { MODES } from '../content/modes'
import { troopLane, troopOrderForMode, troopPreviewStats, troopsForMode, troopCost } from '../content/troops'
import { ENEMIES } from '../content/enemies'
import { isTowerUnlocked, towerUnlockRequirement } from '../content/unlocks'
import { TOWERS, TOWER_ORDER, towerAuraSummary, towerDps, towerPathPreview, towerStats, formatDps } from '../content/towers'
import { resistanceHint, towerMatchups } from '../systems/damage'
import { getSettings } from './settings'
import { repairCostFor, sellValueFor } from '../systems/economy'
import { isCtf, isVersus } from '../systems/duel'
import { tutorialTip } from '../content/tutorial'
import { ctfCapturesLabel } from '../systems/ctf'
import { coveredExtraPathTiles, extraPathTiles, isBuildPhase, isDefendPhase } from '../systems/mazing'
import { TARGET_PRIORITY_LABELS } from '../systems/targeting'
import { drawTowerIcon } from '../systems/silhouettes'
import type { EnemyId, GameState, HudInfoTarget, MapDef, TowerId, UpgradePath } from '../core/types'
import { compactViewportFill, getHudLayout, hudHeight, touchCanvasPx } from './layout'
import { dailyDateLabel } from './daily'
import { THEME } from './theme'

/** Desktop HUD height; prefer `hudHeight()` for layout-aware sizing. */
export const HUD_HEIGHT = 108

export function mapPixelHeight(map: MapDef): number {
  return map.rows * map.tileSize
}

export function canvasHeight(map: MapDef): number {
  const mapH = mapPixelHeight(map)
  const mapW = canvasWidth(map)
  const hudH = hudHeight(mapH, mapW)
  const fill = compactViewportFill(mapH, mapW)
  if (!getHudLayout(mapH, mapW).hideHints || fill >= hudH) return mapH + hudH
  // Short (landscape) phones: trim the HUD to its tallest (versus) control stack
  // instead of a fixed minimum, so the height-limited map is not shrunk further.
  const m = computeHudMetrics(mapH, mapW, true)
  const contentH = m.actionY + m.actionBtnH + m.layout.pad - mapH
  return mapH + Math.min(hudH, Math.max(fill, contentH))
}

export function canvasWidth(map: MapDef): number {
  return map.cols * map.tileSize
}

export function isInHud(y: number, map: MapDef): boolean {
  return y >= mapPixelHeight(map)
}

export function screenToTile(map: MapDef, x: number, y: number): { col: number; row: number } {
  const col = Math.floor(x / map.tileSize)
  const row = Math.floor(y / map.tileSize)
  return { col, row }
}

export interface HudHit {
  kind:
    | 'towerType'
    | 'troopType'
    | 'dispatch'
    | 'panelTowers'
    | 'panelTroops'
    | 'upgrade'
    | 'sell'
    | 'repair'
    | 'priority'
    | 'scrollLeft'
    | 'scrollRight'
    | 'pathA'
    | 'pathB'
    | 'cancelChoice'
    | 'mute'
    | 'settings'
    | 'speed'
    | 'pause'
    | 'undo'
    | 'startWave'
  towerType?: TowerId
  troopType?: import('../core/types').EnemyId
  path?: UpgradePath
}

const UPGRADE_BOX_W = 460
const UPGRADE_BOX_H = 210
const UPGRADE_BOX_W_COMPACT = 560
const UPGRADE_BOX_H_COMPACT = 276

interface HudMetrics {
  layout: ReturnType<typeof getHudLayout>
  muteX: number
  settingsX: number
  chipY: number
  speedX: number
  speedY: number
  speedW: number
  speedH: number
  pauseX: number
  pauseY: number
  pauseW: number
  pauseH: number
  statsRight: number
  tabX: number
  tabY: number
  tabW: number
  tabH: number
  tabGap: number
  scrollBtnW: number
  scrollBtnH: number
  barTop: number
  listStart: number
  listW: number
  scrollRightX: number
  sendX: number
  sendY: number
  sendW: number
  sendH: number
  actionY: number
  actionBtnH: number
  upW: number
  sellW: number
  priorityW: number
  repairW: number
  undoX: number
  undoW: number
  startX: number
  startW: number
  showUtilityRow: boolean
}

/** Shared geometry for both `drawHud` and `hitTestHud` so hit targets never drift. */
function computeHudMetrics(top: number, w: number, versus: boolean): HudMetrics {
  const layout = getHudLayout(top, w)
  const { pad, slotW, slotH, slotGap, visibleSlots, chipW, chipH, pillH, hideHints } = layout

  const chipY = top + (hideHints ? 8 : 5)
  const chipGap = hideHints ? 8 : 6
  const muteX = w - pad - chipW
  const settingsX = muteX - chipGap - chipW
  const showUtilityRow = hideHints
  const utilGap = hideHints ? 8 : 6
  const utilStripW = chipW * 2 + chipGap
  const utilBtnW = Math.floor((utilStripW - utilGap) / 2)
  const speedX = settingsX
  const speedY = hideHints ? chipY + chipH + 10 : chipY
  const speedW = hideHints ? utilBtnW : chipW
  const finger = hideHints ? touchCanvasPx(48, w) : chipH
  const speedH = hideHints ? Math.max(finger, Math.round(chipH * 0.78)) : chipH
  const pauseX = hideHints ? speedX + utilBtnW + utilGap : settingsX - chipGap - chipW
  const pauseY = speedY
  const pauseW = hideHints ? utilBtnW : chipW
  const pauseH = speedH
  const statsRight = (hideHints ? settingsX : pauseX) - (hideHints ? 12 : 10)

  const tabX = hideHints ? pad : 8
  const tabW = hideHints ? 164 : 66
  const tabH = hideHints ? Math.max(finger, Math.round(chipH * 0.7)) : 18
  const tabGap = hideHints ? 12 : 4
  const statsBottom = hideHints
    ? Math.max(chipY + 2 * (pillH + 8), speedY + speedH)
    : top + 28
  const tabY = hideHints ? statsBottom + 10 : top + 4

  const barTop = hideHints
    ? versus
      ? tabY + tabH + 14
      : statsBottom + 16
    : top + pad + 28

  const scrollBtnW = hideHints ? Math.max(48, Math.round(finger * 0.7)) : 20
  const scrollBtnH = hideHints ? Math.min(slotH - 8, Math.max(finger, 72)) : 28
  const scrollPad = hideHints ? 10 : 6
  const listStart = pad + scrollBtnW + scrollPad
  const listW = visibleSlots * slotW + (visibleSlots - 1) * slotGap
  const scrollRightX = listStart + listW + (hideHints ? 10 : 4)

  const actionBtnH = hideHints ? Math.max(finger, Math.round(chipH * 0.78)) : 40
  const actionY = hideHints ? barTop + slotH + 14 : barTop + 2

  const sendX = hideHints ? pad : scrollRightX + scrollBtnW + 10
  const sendY = hideHints ? actionY : barTop + 2
  const sendW = hideHints ? 220 : 72
  const sendH = hideHints ? actionBtnH : 40

  const upW = hideHints ? 118 : 82
  const sellW = hideHints ? 110 : 74
  const priorityW = hideHints ? 120 : 116
  const repairW = hideHints ? 106 : 88
  const btnGap = hideHints ? 10 : 12

  const undoW = hideHints ? Math.max(140, Math.round(finger * 1.4)) : 64
  const startW = hideHints ? Math.max(180, Math.round(finger * 1.8)) : 98
  const undoX = hideHints ? pad : scrollRightX + scrollBtnW + 10
  const startX = undoX + undoW + btnGap

  return {
    layout,
    muteX,
    settingsX,
    chipY,
    speedX,
    speedY,
    speedW,
    speedH,
    pauseX,
    pauseY,
    pauseW,
    pauseH,
    statsRight,
    tabX,
    tabY,
    tabW,
    tabH,
    tabGap,
    scrollBtnW,
    scrollBtnH,
    barTop,
    listStart,
    listW,
    scrollRightX,
    sendX,
    sendY,
    sendW,
    sendH,
    actionY,
    actionBtnH,
    upW,
    sellW,
    priorityW,
    repairW,
    undoX,
    undoW,
    startX,
    startW,
    showUtilityRow,
  }
}

interface ActionRect {
  x: number
  y: number
  w: number
  h: number
}

/** Selected-tower action row, laid out right-to-left from Sell. Shared by draw + hit test. */
function towerActionRects(
  state: GameState,
  tower: GameState['towers'][number],
  m: HudMetrics,
  w: number,
): {
  repair: ActionRect | null
  priority: ActionRect | null
  upgrade: ActionRect
  sell: ActionRect
  left: number
} {
  const gap = m.layout.hideHints ? 10 : 12
  const y = m.actionY
  const h = m.actionBtnH
  const sell: ActionRect = { x: w - m.layout.pad - m.sellW, y, w: m.sellW, h }
  const upgrade: ActionRect = { x: sell.x - gap - m.upW, y, w: m.upW, h }
  const def = TOWERS[tower.type]
  let left = upgrade.x
  let priority: ActionRect | null = null
  if (def.kind !== 'support') {
    priority = { x: left - gap - m.priorityW, y, w: m.priorityW, h }
    left = priority.x
  }
  let repair: ActionRect | null = null
  if (isVersus(state) && tower.owner === 'player') {
    repair = { x: left - gap - m.repairW, y, w: m.repairW, h }
    left = repair.x
  }
  return { repair, priority, upgrade, sell, left }
}

function inRect(x: number, y: number, r: ActionRect): boolean {
  return x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h
}

function upgradeModalBox(map: MapDef): { boxW: number; boxH: number; bx: number; by: number } {
  const mapH = mapPixelHeight(map)
  const w = canvasWidth(map)
  const compact = getHudLayout(mapH, w).hideHints
  const boxW = compact ? UPGRADE_BOX_W_COMPACT : UPGRADE_BOX_W
  const boxH = compact ? UPGRADE_BOX_H_COMPACT : UPGRADE_BOX_H
  return { boxW, boxH, bx: (w - boxW) / 2, by: mapH / 2 - boxH / 2 }
}

/** Shared geometry for the A/B path buttons and close control in the upgrade picker. */
function upgradeModalControls(map: MapDef): {
  compact: boolean
  box: ReturnType<typeof upgradeModalBox>
  btnW: number
  btnH: number
  btnY: number
  leftX: number
  rightX: number
  closeSize: number
} {
  const box = upgradeModalBox(map)
  const compact = getHudLayout(mapPixelHeight(map), canvasWidth(map)).hideHints
  const btnW = compact ? 240 : 206
  const btnH = compact ? 60 : 38
  const btnY = box.by + (compact ? 84 : 62)
  const gap = compact ? 20 : 16
  return {
    compact,
    box,
    btnW,
    btnH,
    btnY,
    leftX: box.bx + gap,
    rightX: box.bx + box.boxW - btnW - gap,
    closeSize: compact ? 36 : 20,
  }
}

export function hitTestHud(x: number, y: number, map: MapDef, state: GameState): HudHit | null {
  const top = mapPixelHeight(map)
  const w = canvasWidth(map)
  if (y < top) {
    return hitTestUpgradeModalAt(x, y, map, state)
  }

  const versus = isVersus(state)
  const m = computeHudMetrics(top, w, versus)
  const { pad, slotW, slotH, slotGap, visibleSlots, chipW, chipH, hideHints } = m.layout
  const troopOrder = troopOrderForMode(state.mode)

  if (x >= m.muteX && x <= m.muteX + chipW && y >= m.chipY && y <= m.chipY + chipH) {
    return { kind: 'mute' }
  }
  if (x >= m.settingsX && x <= m.settingsX + chipW && y >= m.chipY && y <= m.chipY + chipH) {
    return { kind: 'settings' }
  }
  if (
    x >= m.pauseX &&
    x <= m.pauseX + m.pauseW &&
    y >= m.pauseY &&
    y <= m.pauseY + m.pauseH
  ) {
    return { kind: 'pause' }
  }
  if (
    m.showUtilityRow &&
    x >= m.speedX &&
    x <= m.speedX + m.speedW &&
    y >= m.speedY &&
    y <= m.speedY + m.speedH
  ) {
    return { kind: 'speed' }
  }

  if (versus) {
    if (y >= m.tabY && y <= m.tabY + m.tabH) {
      if (x >= m.tabX && x <= m.tabX + m.tabW) return { kind: 'panelTowers' }
      const troopsTabX = m.tabX + m.tabW + m.tabGap
      if (x >= troopsTabX && x <= troopsTabX + m.tabW) return { kind: 'panelTroops' }
    }
  }

  if (y >= m.barTop && y <= m.barTop + slotH) {
    if (x >= pad && x <= pad + m.scrollBtnW) return { kind: 'scrollLeft' }
    if (x >= m.scrollRightX && x <= m.scrollRightX + m.scrollBtnW) {
      return { kind: 'scrollRight' }
    }

    if (versus && state.hudPanel === 'troops') {
      for (let i = 0; i < visibleSlots; i++) {
        const idx = state.hudTroopScroll + i
        if (idx >= troopOrder.length) break
        const sx = m.listStart + i * (slotW + slotGap)
        if (x >= sx && x <= sx + slotW) {
          return { kind: 'troopType', troopType: troopOrder[idx] }
        }
      }
    } else {
      for (let i = 0; i < visibleSlots; i++) {
        const idx = state.hudTowerScroll + i
        if (idx >= TOWER_ORDER.length) break
        const sx = m.listStart + i * (slotW + slotGap)
        if (x >= sx && x <= sx + slotW) {
          return { kind: 'towerType', towerType: TOWER_ORDER[idx] }
        }
      }
    }
  }

  const canUndo =
    state.placeUndoStack.length > 0 &&
    (isBuildPhase(state) || state.phase === 'betweenWaves')
  const canStart = state.phase === 'betweenWaves' && !state.paused
  const troopsPanel = versus && state.hudPanel === 'troops'
  const sendW = troopsPanel && canStart ? Math.min(m.sendW, hideHints ? 160 : 64) : m.sendW
  const troopStartX = m.sendX + sendW + (hideHints ? 12 : 10)

  if (
    troopsPanel &&
    x >= m.sendX &&
    x <= m.sendX + sendW &&
    y >= m.sendY &&
    y <= m.sendY + m.sendH
  ) {
    return { kind: 'dispatch' }
  }
  if (
    troopsPanel &&
    canStart &&
    x >= troopStartX &&
    x <= troopStartX + m.startW &&
    y >= m.sendY &&
    y <= m.sendY + m.sendH
  ) {
    return { kind: 'startWave' }
  }

  const utilityOnActionRow = !troopsPanel && state.selectedTowerId == null
  if (
    utilityOnActionRow &&
    canUndo &&
    x >= m.undoX &&
    x <= m.undoX + m.undoW &&
    y >= m.actionY &&
    y <= m.actionY + m.actionBtnH
  ) {
    return { kind: 'undo' }
  }
  if (
    utilityOnActionRow &&
    canStart &&
    x >= m.startX &&
    x <= m.startX + m.startW &&
    y >= m.actionY &&
    y <= m.actionY + m.actionBtnH
  ) {
    return { kind: 'startWave' }
  }

  if (state.selectedTowerId == null) return null
  const tower = state.towers.find((t) => t.id === state.selectedTowerId)
  if (!tower) return null
  const def = TOWERS[tower.type]
  const stats = towerStats(def, tower.level, tower.upgradePath)
  const rects = towerActionRects(state, tower, m, w)
  if (rects.repair && tower.hp < tower.maxHp && inRect(x, y, rects.repair)) {
    return { kind: 'repair' }
  }
  if (rects.priority && inRect(x, y, rects.priority)) return { kind: 'priority' }
  if (tower.level < 3 && inRect(x, y, rects.upgrade)) {
    if (state.gold >= stats.upgradeCost) return { kind: 'upgrade' }
  }
  if (inRect(x, y, rects.sell)) return { kind: 'sell' }
  return null
}

function hitTestUpgradeModalAt(x: number, y: number, map: MapDef, state: GameState): HudHit | null {
  if (state.upgradeChoiceTowerId == null) return null
  const { box } = upgradeModalControls(map)
  const { boxW, boxH, bx, by } = box
  if (y < by || y > by + boxH || x < bx || x > bx + boxW) return null
  const tower = state.towers.find((t) => t.id === state.upgradeChoiceTowerId)
  if (!tower) return null
  const { btnW, btnH, btnY, leftX, rightX, closeSize } = upgradeModalControls(map)
  if (x >= leftX && x <= leftX + btnW && y >= btnY && y <= btnY + btnH) return { kind: 'pathA', path: 'a' }
  if (x >= rightX && x <= rightX + btnW && y >= btnY && y <= btnY + btnH) return { kind: 'pathB', path: 'b' }
  if (
    x >= bx + boxW - closeSize - 10 &&
    x <= bx + boxW - 10 &&
    y >= by + 10 &&
    y <= by + 10 + closeSize
  ) {
    return { kind: 'cancelChoice' }
  }
  return null
}

export function drawHud(ctx: CanvasRenderingContext2D, map: MapDef, state: GameState): void {
  const w = canvasWidth(map)
  const top = mapPixelHeight(map)
  const mode = MODES[state.mode]
  const versus = isVersus(state)
  const m = computeHudMetrics(top, w, versus)
  const { pad, slotW, slotH, slotGap, visibleSlots, chipW, chipH, pillW, pillH, hideHints } = m.layout
  const hudH = m.layout.height

  const grad = ctx.createLinearGradient(0, top, 0, top + hudH)
  grad.addColorStop(0, THEME.slate800)
  grad.addColorStop(0.45, THEME.slate900)
  grad.addColorStop(1, THEME.slate950)
  ctx.fillStyle = grad
  ctx.fillRect(0, top, w, hudH)
  // Brass hairline and double rule tie the HUD panel to the menu and board frame.
  ctx.fillStyle = THEME.brassLine
  ctx.fillRect(0, top, w, 1.5)
  ctx.fillStyle = 'rgba(236, 208, 143, 0.08)'
  ctx.fillRect(0, top + 2, w, 1)

  if (versus) {
    drawPanelTab(ctx, m.tabX, m.tabY, m.tabW, m.tabH, 'Towers', state.hudPanel === 'towers')
    drawPanelTab(
      ctx,
      m.tabX + m.tabW + m.tabGap,
      m.tabY,
      m.tabW,
      m.tabH,
      'Troops',
      state.hudPanel === 'troops',
    )
    const incomeVal =
      state.phase === 'betweenWaves'
        ? '—'
        : `${Math.max(0, state.duelIncomeTimer).toFixed(1)}s`
    const incomePill: [string, string, string, string] = [
      'Income',
      incomeVal,
      '#f39c12',
      '#2a2010',
    ]
    const versusPills: [string, string, string, string][] = isCtf(state)
      ? [
          ['Caps', ctfCapturesLabel(state, 'player'), '#5dade2', '#142028'],
          ['AI', ctfCapturesLabel(state, 'ai'), '#e67e22', '#281810'],
          ['Gold', String(state.gold), '#f1c40f', '#2a2410'],
          ['AI$', String(state.aiGold), '#bdc3c7', '#0f1621'],
          incomePill,
          ['Score', String(state.score), '#a8b3c6', '#0f1621'],
        ]
      : [
          ['You', String(state.lives), state.lives <= 5 ? '#e74c3c' : '#5dade2', '#142028'],
          ['AI', String(state.aiLives), state.aiLives <= 5 ? '#e74c3c' : '#e67e22', '#281810'],
          ['Gold', String(state.gold), '#f1c40f', '#2a2410'],
          ['AI$', String(state.aiGold), '#bdc3c7', '#0f1621'],
          incomePill,
          ['Score', String(state.score), '#a8b3c6', '#0f1621'],
        ]
    const vStartX = hideHints ? pad : 154
    const vStartY = hideHints ? m.chipY : top + 4
    const vPillW = hideHints ? pillW : 86
    const vGap = hideHints ? slotGap : 5
    drawPillRow(ctx, vStartX, vStartY, versusPills, vPillW, pillH, vGap, m.statsRight, hideHints)
  } else {
    const waveLabel = mode.endless
      ? `Wave ${state.wave + 1}`
      : `Wave ${Math.min(state.wave + 1, mode.waves.length)}/${mode.waves.length}`
    const extra = extraPathTiles(state)
    const covered = extra > 0 ? coveredExtraPathTiles(state) : 0
    const routeVal = extra > 0 ? `${state.routeTileCount} (+${extra})` : `${state.routeTileCount}`
    const diff = DIFFICULTIES[state.difficulty]
    const pvePills: [string, string, string, string][] = [
      ['Gold', String(state.gold), '#f1c40f', '#2a2410'],
      ['Lives', String(state.lives), state.lives <= 5 ? '#e74c3c' : '#2ecc71', '#1a2820'],
      ['Wave', waveLabel.replace('Wave ', ''), '#5dade2', '#142028'],
      ['Score', String(state.score), '#a8b3c6', '#0f1621'],
      ['Route', routeVal, covered > 0 ? '#2ecc71' : '#7a879c', '#172018'],
      ['Diff', diff.name, '#b8a0e8', '#221830'],
    ]
    drawPillRow(
      ctx,
      hideHints ? pad : 8,
      hideHints ? m.chipY : top + 4,
      pvePills,
      pillW,
      pillH,
      hideHints ? slotGap : 8,
      m.statsRight,
      hideHints,
    )
  }

  if (!hideHints) {
    ctx.fillStyle = '#7a879c'
    ctx.font = '11px "IBM Plex Sans", system-ui, sans-serif'
    ctx.textAlign = 'left'
    ctx.textBaseline = 'top'
    const phaseHint = isDefendPhase(state) ? 'DEFEND' : isBuildPhase(state) ? 'BUILD' : ''
    const phaseSuffix = phaseHint ? ` · ${phaseHint}` : ''
    const dailyTag = state.daily ? `Daily ${dailyDateLabel(state.daily.date)} · ` : ''
    const hint = versus
      ? isCtf(state)
        ? `${dailyTag}${phaseHint || 'CTF'} · T/R · 1–9`
        : `${dailyTag}${map.name}${phaseSuffix} · T/R · 1–9`
      : `${dailyTag}${map.name}${phaseSuffix} · 1–${TOWER_ORDER.length} · ‹›`
    const hintW = w - 160 - (versus ? 656 : 670)
    if (hintW >= 60) ctx.fillText(hint, versus ? 656 : 670, top + 10, hintW)
    ctx.fillStyle = state.speed === 2 ? '#f1c40f' : '#7a879c'
    ctx.fillText(`×${state.speed} Space`, w - 156, top + 10)
  } else {
    drawBtn(
      ctx,
      m.speedX,
      m.speedY,
      m.speedW,
      m.speedH,
      `×${state.speed}`,
      true,
      state.speed === 2 ? '#3a3210' : undefined,
    )
  }

  drawBtn(
    ctx,
    m.pauseX,
    m.pauseY,
    m.pauseW,
    m.pauseH,
    hideHints ? (state.paused ? 'Resume' : 'Pause') : state.paused ? 'Go' : 'II',
    true,
    state.paused ? '#3a2810' : undefined,
  )
  drawSettingsChip(ctx, m.settingsX, m.chipY, chipW, chipH)
  drawMuteChip(ctx, m.muteX, m.chipY, state.audioMuted, chipW, chipH)
  const comboShown = effectiveComboMul(state.comboMul, state.mode)
  if (comboShown > 1) {
    ctx.fillStyle = '#f39c12'
    ctx.font = hideHints ? 'bold 16px "IBM Plex Sans", system-ui, sans-serif' : 'bold 11px "IBM Plex Sans", system-ui, sans-serif'
    ctx.textAlign = 'right'
    ctx.textBaseline = 'top'
    ctx.fillText(
      `x${comboShown} streak ${state.killStreak}`,
      hideHints ? w - pad : w - 80,
      hideHints ? m.tabY + 8 : top + 28,
    )
  }

  const troopOrder = troopOrderForMode(state.mode)
  const troopRoster = troopsForMode(state.mode)
  const showingTroops = versus && state.hudPanel === 'troops'
  const scroll = showingTroops ? state.hudTroopScroll : state.hudTowerScroll
  const orderLen = showingTroops ? troopOrder.length : TOWER_ORDER.length
  const maxScroll = Math.max(0, orderLen - visibleSlots)

  drawBtn(
    ctx,
    pad,
    m.barTop + (slotH - m.scrollBtnH) / 2,
    m.scrollBtnW,
    m.scrollBtnH,
    '‹',
    scroll > 0,
  )
  drawBtn(
    ctx,
    m.scrollRightX,
    m.barTop + (slotH - m.scrollBtnH) / 2,
    m.scrollBtnW,
    m.scrollBtnH,
    '›',
    scroll < maxScroll,
  )

  if (showingTroops) {
    for (let i = 0; i < visibleSlots; i++) {
      const idx = state.hudTroopScroll + i
      if (idx >= troopOrder.length) break
      const id = troopOrder[idx]!
      const troop = troopRoster.find((t) => t.id === id)!
      const cost = troopCost(id, state.mode)
      const sx = m.listStart + i * (slotW + slotGap)
      const selected = state.selectedTroop === id
      const canAfford = state.gold >= cost && state.playerDispatchCd <= 0
      ctx.fillStyle = selected ? '#273850' : '#141d2b'
      ctx.strokeStyle = selected ? ENEMIES[id].color : '#26364d'
      ctx.lineWidth = selected ? 2 : 1
      roundRect(ctx, sx, m.barTop, slotW, slotH, 6)
      ctx.fill()
      ctx.stroke()
      ctx.fillStyle = ENEMIES[id].color
      const dotR = hideHints ? Math.max(12, Math.round(slotH * 0.14)) : 7
      ctx.beginPath()
      ctx.arc(sx + (hideHints ? dotR + 12 : 14), m.barTop + slotH / 2, dotR, 0, Math.PI * 2)
      ctx.fill()
      const slotFont = hideHints ? Math.max(20, Math.round(slotH * 0.21)) : 10
      ctx.fillStyle = '#a8b3c6'
      ctx.font = `${slotFont}px "IBM Plex Sans", system-ui, sans-serif`
      ctx.textAlign = 'left'
      ctx.textBaseline = 'top'
      const textX = sx + (hideHints ? dotR * 2 + 22 : 26)
      const textMaxW = Math.max(24, sx + slotW - textX - 6)
      ctx.fillText(`${idx + 1}`, textX, m.barTop + Math.round(slotH * 0.12), textMaxW)
      ctx.fillText(troop.name, textX, m.barTop + Math.round(slotH * 0.39), textMaxW)
      ctx.fillStyle = canAfford ? '#a8b3c6' : '#e74c3c'
      ctx.fillText(`$${cost}`, textX, m.barTop + Math.round(slotH * 0.67), textMaxW)
    }
    const canSend =
      !!state.selectedTroop &&
      state.gold >= troopCost(state.selectedTroop, state.mode) &&
      state.playerDispatchCd <= 0
    const canStartTroops = state.phase === 'betweenWaves' && !state.paused
    const sendW = canStartTroops ? Math.min(m.sendW, hideHints ? 160 : 64) : m.sendW
    drawBtn(
      ctx,
      m.sendX,
      m.sendY,
      sendW,
      m.sendH,
      hideHints && state.selectedTroop
        ? `Send ${troopRoster.find((t) => t.id === state.selectedTroop)?.name ?? 'Troop'}`
        : 'Send',
      canSend && state.phase === 'playing',
    )
    if (canStartTroops) {
      drawBtn(
        ctx,
        m.sendX + sendW + (hideHints ? 12 : 10),
        m.sendY,
        m.startW,
        m.sendH,
        hideHints ? 'Start Bout' : 'Start',
        true,
        '#202e43',
      )
    }
  } else {
    for (let i = 0; i < visibleSlots; i++) {
      const idx = state.hudTowerScroll + i
      if (idx >= TOWER_ORDER.length) break
      const id = TOWER_ORDER[idx]
      const def = TOWERS[id]
      const unlocked = isTowerUnlocked(state.unlockedTowers, id)
      const sx = m.listStart + i * (slotW + slotGap)
      const selected = unlocked && state.selectedTower === id && state.selectedTowerId == null
      ctx.fillStyle = !unlocked ? THEME.slate900 : selected ? THEME.slate700 : THEME.slate800
      ctx.strokeStyle = !unlocked ? THEME.border : selected ? def.color : THEME.border
      ctx.lineWidth = selected ? 2 : 1
      roundRect(ctx, sx, m.barTop, slotW, slotH, 6)
      ctx.fill()
      ctx.stroke()
      ctx.globalAlpha = unlocked ? 1 : 0.35
      const iconSize = hideHints ? Math.max(26, Math.round(slotH * 0.34)) : 18
      drawTowerIcon(
        ctx,
        id,
        sx + (hideHints ? Math.round(iconSize * 0.7) + 10 : 14),
        m.barTop + slotH / 2,
        iconSize,
        def.color,
        def.accentColor,
      )
      ctx.globalAlpha = 1
      const slotFont = hideHints ? Math.max(20, Math.round(slotH * 0.21)) : 10
      ctx.fillStyle = unlocked ? '#a8b3c6' : '#566378'
      ctx.font = `${slotFont}px "IBM Plex Sans", system-ui, sans-serif`
      ctx.textAlign = 'left'
      ctx.textBaseline = 'top'
      const textX = sx + (hideHints ? Math.round(iconSize * 1.4) + 18 : 26)
      const textMaxW = Math.max(24, sx + slotW - textX - 6)
      ctx.fillText(`${idx + 1}`, textX, m.barTop + Math.round(slotH * 0.12), textMaxW)
      ctx.fillText(unlocked ? def.name : 'Locked', textX, m.barTop + Math.round(slotH * 0.39), textMaxW)
      ctx.fillStyle = !unlocked ? '#566378' : state.gold >= def.cost ? '#a8b3c6' : '#e74c3c'
      ctx.fillText(unlocked ? `$${def.cost}` : '—', textX, m.barTop + Math.round(slotH * 0.67), textMaxW)
    }
  }

  if (state.selectedTowerId != null) {
    const tower = state.towers.find((t) => t.id === state.selectedTowerId)
    if (tower) {
      const def = TOWERS[tower.type]
      const stats = towerStats(def, tower.level, tower.upgradePath)
      const rects = towerActionRects(state, tower, m, w)
      if (rects.priority) {
        const label = TARGET_PRIORITY_LABELS[tower.priority]
        drawBtn(
          ctx,
          rects.priority.x,
          rects.priority.y,
          rects.priority.w,
          rects.priority.h,
          hideHints ? `Tgt: ${label}` : `Target: ${label}`,
          true,
        )
      }
      if (rects.repair) {
        const damaged = tower.hp < tower.maxHp
        const repairCost = repairCostFor(state, tower.id)
        const prep = state.phase === 'betweenWaves'
        const repairLabel = damaged ? `Repair $${repairCost}${prep ? '*' : ''}` : 'Repair'
        drawBtn(
          ctx,
          rects.repair.x,
          rects.repair.y,
          rects.repair.w,
          rects.repair.h,
          repairLabel,
          damaged && state.gold >= repairCost,
          damaged && state.gold >= repairCost ? '#273850' : undefined,
        )
      }
      const upLabel = tower.level >= 3 ? 'MAX' : `Up $${stats.upgradeCost}`
      drawBtn(
        ctx,
        rects.upgrade.x,
        rects.upgrade.y,
        rects.upgrade.w,
        rects.upgrade.h,
        upLabel,
        tower.level < 3 && state.gold >= stats.upgradeCost,
      )
      const sellAmt = sellValueFor(state, tower.id)
      const sellLabel = isBuildPhase(state) ? `Sell $${sellAmt}*` : `Sell $${sellAmt}`
      drawBtn(ctx, rects.sell.x, rects.sell.y, rects.sell.w, rects.sell.h, sellLabel, true)
      if (!hideHints) {
        drawSelectedTowerPanel(ctx, w / 2 - 190, m.barTop + 48, 380, 22, tower, def, stats.pathLabel)
      } else {
        const panelW = Math.max(150, rects.left - pad - 12)
        drawSelectedTowerPanel(
          ctx,
          pad,
          m.actionY,
          panelW,
          m.actionBtnH,
          tower,
          def,
          stats.pathLabel,
        )
      }
    }
  } else if (!(versus && state.hudPanel === 'troops')) {
    const canUndo =
      state.placeUndoStack.length > 0 &&
      (isBuildPhase(state) || state.phase === 'betweenWaves')
    const canStart = state.phase === 'betweenWaves' && !state.paused
    drawBtn(ctx, m.undoX, m.actionY, m.undoW, m.actionBtnH, hideHints ? 'Undo' : 'Undo Z', canUndo)
    drawBtn(
      ctx,
      m.startX,
      m.actionY,
      m.startW,
      m.actionBtnH,
      hideHints
        ? versus
          ? 'Start Bout'
          : `Start Wave`
        : versus
          ? 'Start Bout'
          : 'Start Wave ⏎',
      canStart,
      canStart ? '#202e43' : undefined,
    )
  }

  if (state.upgradeChoiceTowerId != null) {
    drawUpgradeChoiceModal(ctx, map, state)
  } else if (!state.paused) {
    drawHudInfoCard(ctx, map, state)
  }

  if (state.paused) drawPauseOverlay(ctx, map)
  else if (state.phase === 'betweenWaves') drawBetweenWaves(ctx, w, top, state)
}

function drawPillRow(
  ctx: CanvasRenderingContext2D,
  startX: number,
  startY: number,
  pills: [string, string, string, string][],
  pillW: number,
  pillH: number,
  gap: number,
  maxRight: number,
  wrap: boolean,
): void {
  let x = startX
  let y = startY
  for (const [label, value, accent, bg] of pills) {
    if (wrap && x + pillW > maxRight && x > startX) {
      x = startX
      y += pillH + 8
    }
    drawStatPill(ctx, x, y, label, value, accent, bg, pillW, pillH)
    x += pillW + gap
  }
}

function drawUpgradeChoiceModal(ctx: CanvasRenderingContext2D, map: MapDef, state: GameState): void {
  const tower = state.towers.find((t) => t.id === state.upgradeChoiceTowerId)
  if (!tower) return
  const def = TOWERS[tower.type]
  const w = canvasWidth(map)
  const mapH = mapPixelHeight(map)
  const controls = upgradeModalControls(map)
  const { compact, box, btnW, btnH, btnY, leftX, rightX, closeSize } = controls
  const { boxW, boxH, bx, by } = box
  ctx.fillStyle = 'rgba(0,0,0,0.55)'
  ctx.fillRect(0, 0, w, mapH)

  ctx.fillStyle = 'rgba(11, 16, 25, 0.98)'
  ctx.strokeStyle = def.color
  ctx.lineWidth = 2
  roundRect(ctx, bx, by, boxW, boxH, 12)
  ctx.fill()
  ctx.stroke()
  ctx.fillStyle = def.color + '22'
  roundRect(ctx, bx + 2, by + 2, boxW - 4, compact ? 52 : 38, 10)
  ctx.fill()

  ctx.fillStyle = '#e9edf5'
  ctx.font = compact ? 'bold 25px "IBM Plex Sans", system-ui, sans-serif' : 'bold 17px "IBM Plex Sans", system-ui, sans-serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'alphabetic'
  ctx.fillText(`Upgrade path — ${def.name}`, w / 2, by + (compact ? 36 : 27))
  ctx.font = compact ? '16px "IBM Plex Sans", system-ui, sans-serif' : '12px "IBM Plex Sans", system-ui, sans-serif'
  ctx.fillStyle = '#a8b3c6'

  const cost = towerStats(def, 1, null).upgradeCost
  const canAfford = state.gold >= cost
  ctx.fillText(
    `Level 2 · $${cost}${canAfford ? '' : ' · not enough gold'}`,
    w / 2,
    by + (compact ? 68 : 50),
  )

  drawBtn(ctx, leftX, btnY, btnW, btnH, `A · ${def.pathA.label}`, canAfford, '#f1c40f33')
  drawBtn(ctx, rightX, btnY, btnW, btnH, `B · ${def.pathB.label}`, canAfford, '#5dade233')

  const previewA = towerPathPreview(def, 'a')
  const previewB = towerPathPreview(def, 'b')
  const statY = btnY + btnH + (compact ? 24 : 18)
  const noteY = statY + (compact ? 23 : 14)
  const l3Y = noteY + (compact ? 23 : 14)
  const descY = l3Y + (compact ? 23 : 15)
  const maxTextW = compact ? btnW + 30 : btnW + 36
  ctx.textAlign = 'center'
  ctx.textBaseline = 'alphabetic'
  ctx.fillStyle = '#e9edf5'
  ctx.font = `${compact ? 'bold 16px' : 'bold 11px'} "IBM Plex Sans", system-ui, sans-serif`
  ctx.fillText(previewA.level2Line, leftX + btnW / 2, statY, maxTextW)
  ctx.fillText(previewB.level2Line, rightX + btnW / 2, statY, maxTextW)
  if (previewA.level2Note || previewB.level2Note) {
    ctx.fillStyle = '#e8c47a'
    ctx.font = `${compact ? '14px' : '10.5px'} "IBM Plex Sans", system-ui, sans-serif`
    if (previewA.level2Note) ctx.fillText(previewA.level2Note, leftX + btnW / 2, noteY, maxTextW)
    if (previewB.level2Note) ctx.fillText(previewB.level2Note, rightX + btnW / 2, noteY, maxTextW)
  }
  ctx.fillStyle = '#9fd4f5'
  ctx.font = `${compact ? '15px' : '11px'} "IBM Plex Sans", system-ui, sans-serif`
  ctx.fillText(previewA.level3Line, leftX + btnW / 2, l3Y, maxTextW)
  ctx.fillText(previewB.level3Line, rightX + btnW / 2, l3Y, maxTextW)
  ctx.fillStyle = '#9aa5b8'
  ctx.font = `${compact ? '14px' : '11px'} "IBM Plex Sans", system-ui, sans-serif`
  ctx.fillText(def.pathA.description, leftX + btnW / 2, descY, maxTextW)
  ctx.fillText(def.pathB.description, rightX + btnW / 2, descY, maxTextW)
  ctx.fillStyle = '#7a879c'
  ctx.font = compact ? '13px "IBM Plex Sans", system-ui, sans-serif' : '10.5px "IBM Plex Sans", system-ui, sans-serif'
  ctx.fillText(
    compact ? 'Tap a path · X to cancel' : 'Pick one path · Esc cancel · A / B keys',
    w / 2,
    by + boxH - (compact ? 15 : 11),
  )

  ctx.fillStyle = '#26364d'
  roundRect(ctx, bx + boxW - closeSize - 10, by + 10, closeSize, closeSize, 6)
  ctx.fill()
  ctx.fillStyle = '#a8b3c6'
  ctx.font = compact ? 'bold 18px "IBM Plex Sans", system-ui, sans-serif' : 'bold 12px "IBM Plex Sans", system-ui, sans-serif'
  ctx.textBaseline = 'middle'
  ctx.fillText('×', bx + boxW - closeSize / 2 - 10, by + 10 + closeSize / 2)
  ctx.textBaseline = 'alphabetic'
}

interface PauseMenuLayout {
  btnW: number
  btnH: number
  btnY: number
  resumeX: number
  menuX: number
  titleY: number
  titleSize: number
}

function pauseMenuLayout(map: MapDef): PauseMenuLayout {
  const w = canvasWidth(map)
  const mapH = mapPixelHeight(map)
  const compact = getHudLayout(mapH, w).hideHints
  const btnW = compact ? Math.min(300, Math.floor((w - 72) / 2)) : 160
  const btnH = compact ? Math.max(64, touchCanvasPx(48, w)) : 44
  const gap = compact ? 32 : 20
  const titleSize = compact ? Math.max(42, Math.round(btnH * 0.6)) : 36
  const blockH = titleSize + 28 + btnH
  const titleY = mapH / 2 - blockH / 2 + titleSize / 2
  const btnY = titleY + titleSize / 2 + 28
  const resumeX = w / 2 - gap / 2 - btnW
  const menuX = w / 2 + gap / 2
  return { btnW, btnH, btnY, resumeX, menuX, titleY, titleSize }
}

/** Pause overlay buttons (drawn over the map while paused). */
export function hitTestPauseMenu(x: number, y: number, map: MapDef): 'resume' | 'menu' | null {
  const p = pauseMenuLayout(map)
  if (y < p.btnY || y > p.btnY + p.btnH) return null
  if (x >= p.resumeX && x <= p.resumeX + p.btnW) return 'resume'
  if (x >= p.menuX && x <= p.menuX + p.btnW) return 'menu'
  return null
}

function drawPauseOverlay(ctx: CanvasRenderingContext2D, map: MapDef): void {
  const w = canvasWidth(map)
  const top = mapPixelHeight(map)
  const compact = getHudLayout(top, w).hideHints
  const p = pauseMenuLayout(map)
  ctx.fillStyle = 'rgba(4, 7, 12, 0.68)'
  ctx.fillRect(0, 0, w, top)
  ctx.fillStyle = THEME.brassHi
  ctx.font = `700 ${Math.round(p.titleSize * 1.25)}px "Barlow Condensed", "IBM Plex Sans", system-ui, sans-serif`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText('PAUSED', w / 2, p.titleY)
  drawBtn(ctx, p.resumeX, p.btnY, p.btnW, p.btnH, compact ? 'Resume' : 'Resume (Esc)', true, THEME.slate700)
  drawBtn(ctx, p.menuX, p.btnY, p.btnW, p.btnH, compact ? 'Menu' : 'Menu (Q)', true, '#3a2629')
}

interface InfoCardLayout {
  x: number
  y: number
  w: number
  h: number
  compact: boolean
  target: HudInfoTarget
}

/** Geometry for the shop slot info card, shared by drawing and tap-to-close hit tests. */
function infoCardLayout(map: MapDef, state: GameState): InfoCardLayout | null {
  // A pinned (touch/pen) card wins over incidental hover so its close hint stays available.
  const target = state.hudPinnedInfo ?? state.hudHover
  if (!target) return null
  const mapW = canvasWidth(map)
  const mapH = mapPixelHeight(map)
  const m = computeHudMetrics(mapH, mapW, isVersus(state))
  const compact = m.layout.hideHints
  const w = compact ? mapW - 24 : 384
  const h = compact ? 240 : 170
  let anchorX = mapW / 2
  if (!compact) {
    const order: readonly (TowerId | EnemyId)[] =
      target.kind === 'troop' ? troopOrderForMode(state.mode) : TOWER_ORDER
    const scroll = target.kind === 'troop' ? state.hudTroopScroll : state.hudTowerScroll
    const idx = order.indexOf(target.id)
    const visibleIdx = idx - scroll
    if (visibleIdx >= 0 && visibleIdx < m.layout.visibleSlots) {
      anchorX =
        m.listStart + visibleIdx * (m.layout.slotW + m.layout.slotGap) + m.layout.slotW / 2
    }
  }
  const x = Math.max(8, Math.min(mapW - w - 8, anchorX - w / 2))
  const y = Math.max(8, mapH - h - 12)
  return { x, y, w, h, compact, target }
}

/** True when a point lands on the visible pinned info card (mobile tap-to-close). */
export function hudInfoCardHitTest(x: number, y: number, map: MapDef, state: GameState): boolean {
  const r = infoCardLayout(map, state)
  if (!r) return false
  return x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h
}

function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1)
}

function towerTargetingText(def: (typeof TOWERS)[TowerId]): string {
  if (def.targeting === 'air') return 'Air only'
  if (def.targeting === 'ground') return 'Ground only'
  return 'Ground + air'
}

function towerDetailLine(def: (typeof TOWERS)[TowerId], stats: ReturnType<typeof towerStats>): string {
  if (def.kind === 'support') return 'Buffs nearby towers · does not attack'
  const parts: string[] = []
  if (stats.slowFactor < 1 && stats.slowDuration > 0) {
    parts.push(`Slow to ${Math.round(stats.slowFactor * 100)}% for ${formatDps(stats.slowDuration)}s`)
  }
  if (stats.burnDps > 0) parts.push(`Burn ${formatDps(stats.burnDps)}/s for ${formatDps(stats.burnDuration)}s`)
  if (stats.poisonDps > 0) {
    parts.push(`Poison ${formatDps(stats.poisonDps)}/s for ${formatDps(stats.poisonDuration)}s`)
  }
  if (stats.splashRadius > 0) parts.push(`Splash ${Math.round(stats.splashRadius)}`)
  if (stats.clusterRadius > 0) parts.push(`Cluster ${Math.round(stats.clusterRadius)}`)
  if (stats.shots > 1) parts.push(`${stats.shots} shots`)
  if (def.kind === 'laser') parts.push('Beam hits every enemy in a line')
  return parts.length ? parts.join(' · ') : 'Single target'
}

function troopTraitLine(id: EnemyId): string {
  const t = ENEMIES[id].traits
  if (!t) return 'No special traits'
  const parts: string[] = []
  if (t.flying) parts.push('Flies over walls')
  if (t.healRadius) parts.push('Heals nearby allies')
  if (t.breacher) parts.push('Siege bonus vs towers')
  if (t.runner) parts.push('Faster on short routes')
  if (t.armor) parts.push(`Armor ${t.armor}`)
  if (t.regenPerSec) parts.push('Regenerates HP')
  if (t.slowResist) parts.push('Resists slow')
  return parts.length ? parts.join(' · ') : 'No special traits'
}

/** Hover / tap info card for a tower or troop shop slot. */
function drawHudInfoCard(ctx: CanvasRenderingContext2D, map: MapDef, state: GameState): void {
  const layout = infoCardLayout(map, state)
  if (!layout) return
  const { x, y, w, h, compact, target } = layout
  const accent =
    target.kind === 'tower' ? TOWERS[target.id].color : ENEMIES[target.id].color
  const pinned = !!state.hudPinnedInfo
  const L = compact
    ? { pad: 18, icon: 38, iconCx: 21, name: 23, cost: 21, sub: 16, headBase: 45, subY: 69, divY: 81, statY: 111, stat: 18, detY: 137, det: 15.5, m1Y: 167, m1: 16, m2Y: 191, m2: 16, footY: 223, foot: 14.5 }
    : { pad: 14, icon: 27, iconCx: 15, name: 17, cost: 14, sub: 11.5, headBase: 28, subY: 48, divY: 58, statY: 78, stat: 12.5, detY: 97, det: 11.5, m1Y: 119, m1: 11.5, m2Y: 136, m2: 11.5, footY: 158, foot: 11 }

  ctx.save()
  // Soft shadow under the panel.
  ctx.save()
  ctx.shadowColor = 'rgba(0, 0, 0, 0.55)'
  ctx.shadowBlur = 18
  ctx.shadowOffsetY = 5
  ctx.fillStyle = 'rgba(11, 15, 22, 0.97)'
  roundRect(ctx, x, y, w, h, 10)
  ctx.fill()
  ctx.restore()
  ctx.strokeStyle = accent + '99'
  ctx.lineWidth = 1.5
  roundRect(ctx, x + 0.75, y + 0.75, w - 1.5, h - 1.5, 10)
  ctx.stroke()
  ctx.fillStyle = accent
  roundRect(ctx, x + 10, y + 1.5, w - 20, 3, 1.5)
  ctx.fill()

  const pad = L.pad
  const iconX = x + pad + L.iconCx
  const iconY = y + L.headBase - (compact ? 1 : 0)
  const nameX = x + pad + L.icon * 0.95 + (compact ? 16 : 10)
  const rightX = x + w - pad
  const textW = w - pad * 2

  ctx.textBaseline = 'alphabetic'
  ctx.textAlign = 'left'

  if (target.kind === 'tower') {
    const def = TOWERS[target.id]
    const stats = towerStats(def, 1, null)
    const unlocked = isTowerUnlocked(state.unlockedTowers, target.id)
    drawTowerIcon(ctx, target.id, iconX, iconY, L.icon, def.color, def.accentColor, unlocked ? 1 : 0.5, {
      level: 1,
    })

    ctx.fillStyle = '#e9edf5'
    ctx.font = `bold ${L.name}px "IBM Plex Sans", system-ui, sans-serif`
    ctx.fillText(def.name, nameX, y + L.headBase, rightX - nameX - 56)
    ctx.textAlign = 'right'
    ctx.fillStyle = unlocked ? '#f1c40f' : '#a8b3c6'
    ctx.font = `bold ${L.cost}px "IBM Plex Sans", system-ui, sans-serif`
    ctx.fillText(unlocked ? `$${def.cost}` : 'Locked', rightX, y + L.headBase)

    ctx.textAlign = 'left'
    ctx.fillStyle = unlocked ? '#a8b3c6' : '#e0b45c'
    ctx.font = `${L.sub}px "IBM Plex Sans", system-ui, sans-serif`
    ctx.fillText(
      `${capitalize(def.damageType)} · ${towerTargetingText(def)} · ${towerUnlockRequirement(state.mode, target.id)}`,
      x + pad,
      y + L.subY,
      textW,
    )

    ctx.strokeStyle = 'rgba(160, 176, 200, 0.16)'
    ctx.lineWidth = 1
    ctx.beginPath()
    ctx.moveTo(x + pad, y + L.divY)
    ctx.lineTo(rightX, y + L.divY)
    ctx.stroke()

    ctx.fillStyle = '#e9edf5'
    ctx.font = `bold ${L.stat}px "IBM Plex Sans", system-ui, sans-serif`
    const statLine =
      def.kind === 'support'
        ? `Aura: ${towerAuraSummary(stats)}`
        : `DPS ${formatDps(towerDps(stats))} · ${formatDps(stats.fireRate)} shots/s · Range ${Math.round(stats.range)}`
    ctx.fillText(statLine, x + pad, y + L.statY, textW)

    ctx.fillStyle = '#a8b3c6'
    ctx.font = `${L.det}px "IBM Plex Sans", system-ui, sans-serif`
    ctx.fillText(towerDetailLine(def, stats), x + pad, y + L.detY, textW)

    ctx.font = `${L.m1}px "IBM Plex Sans", system-ui, sans-serif`
    if (def.kind === 'support') {
      ctx.fillStyle = '#8fdd9c'
      ctx.fillText('Pairs with: Splash, Flame, Laser kill zones', x + pad, y + L.m1Y, textW)
      ctx.fillStyle = '#a8b3c6'
      ctx.fillText('Place beside your main choke — never on the front line', x + pad, y + L.m2Y, textW)
    } else {
      const mu = towerMatchups(def.damageType, def.targeting)
      ctx.fillStyle = mu.strong.length ? '#8fdd9c' : '#a8b3c6'
      ctx.fillText(
        `Strong vs: ${mu.strong.length ? mu.strong.map((id) => ENEMIES[id].name).join(', ') : 'none'}`,
        x + pad,
        y + L.m1Y,
        textW,
      )
      ctx.fillStyle = mu.resisted.length ? '#f29a86' : '#a8b3c6'
      ctx.fillText(
        `Resisted by: ${mu.resisted.length ? mu.resisted.map((id) => ENEMIES[id].name).join(', ') : 'none'}`,
        x + pad,
        y + L.m2Y,
        textW,
      )
    }

    ctx.fillStyle = '#7a879c'
    ctx.font = `${L.foot}px "IBM Plex Sans", system-ui, sans-serif`
    const pathsTxt = `Level 2 paths: ${def.pathA.label} (A) · ${def.pathB.label} (B)`
    if (pinned) {
      ctx.textAlign = 'right'
      ctx.fillStyle = '#a8b3c6'
      ctx.fillText(compact ? 'Tap to close' : 'Tap card to close', rightX, y + L.footY)
      ctx.textAlign = 'left'
      ctx.fillStyle = '#7a879c'
      ctx.fillText(pathsTxt, x + pad, y + L.footY, rightX - x - pad - (compact ? 100 : 84))
    } else {
      ctx.fillText(pathsTxt, x + pad, y + L.footY, textW)
    }
  } else {
    const def = ENEMIES[target.id]
    const roster = troopsForMode(state.mode).find((t) => t.id === target.id)
    const lane = troopLane(target.id, state.mode)
    const live = troopPreviewStats(target.id, state.mode, state.elapsed, state.difficulty)
    const cost = troopCost(target.id, state.mode)

    // Simple side-coloured unit badge.
    const r = L.icon * 0.4
    ctx.fillStyle = 'rgba(0,0,0,0.35)'
    ctx.beginPath()
    ctx.ellipse(iconX, iconY + r * 0.85, r * 0.95, r * 0.34, 0, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = def.color
    ctx.beginPath()
    ctx.arc(iconX, iconY, r, 0, Math.PI * 2)
    ctx.fill()
    ctx.strokeStyle = 'rgba(255,255,255,0.4)'
    ctx.lineWidth = 1.5
    ctx.stroke()
    ctx.fillStyle = 'rgba(255,255,255,0.3)'
    ctx.beginPath()
    ctx.arc(iconX - r * 0.28, iconY - r * 0.3, r * 0.32, 0, Math.PI * 2)
    ctx.fill()
    if (lane === 'flying') {
      ctx.strokeStyle = 'rgba(255,255,255,0.75)'
      ctx.lineWidth = 1.4
      ctx.beginPath()
      ctx.moveTo(iconX - r * 0.9, iconY - r * 0.95)
      ctx.lineTo(iconX - r * 1.75, iconY - r * 0.55)
      ctx.moveTo(iconX + r * 0.9, iconY - r * 0.95)
      ctx.lineTo(iconX + r * 1.75, iconY - r * 0.55)
      ctx.stroke()
    }

    ctx.fillStyle = '#e9edf5'
    ctx.font = `bold ${L.name}px "IBM Plex Sans", system-ui, sans-serif`
    ctx.fillText(roster?.name ?? def.name, nameX, y + L.headBase, rightX - nameX - 56)
    ctx.textAlign = 'right'
    ctx.fillStyle = state.gold >= cost ? '#f1c40f' : '#f29a86'
    ctx.font = `bold ${L.cost}px "IBM Plex Sans", system-ui, sans-serif`
    ctx.fillText(`$${cost}`, rightX, y + L.headBase)

    ctx.textAlign = 'left'
    ctx.fillStyle = '#a8b3c6'
    ctx.font = `${L.sub}px "IBM Plex Sans", system-ui, sans-serif`
    ctx.fillText(
      `${lane === 'flying' ? 'Air unit' : 'Ground unit'} · ${roster?.blurb ?? (lane === 'flying' ? 'Flying troop' : 'Ground troop')}`,
      x + pad,
      y + L.subY,
      textW,
    )

    ctx.strokeStyle = 'rgba(160, 176, 200, 0.16)'
    ctx.lineWidth = 1
    ctx.beginPath()
    ctx.moveTo(x + pad, y + L.divY)
    ctx.lineTo(rightX, y + L.divY)
    ctx.stroke()

    ctx.fillStyle = '#e9edf5'
    ctx.font = `bold ${L.stat}px "IBM Plex Sans", system-ui, sans-serif`
    ctx.fillText(
      `HP ${live.hp} · Speed ${Math.round(live.speed)}${live.armor > 0 ? ` · Armor ${live.armor}` : ''}`,
      x + pad,
      y + L.statY,
      textW,
    )

    ctx.fillStyle = '#a8b3c6'
    ctx.font = `${L.det}px "IBM Plex Sans", system-ui, sans-serif`
    ctx.fillText(troopTraitLine(target.id), x + pad, y + L.detY, textW)

    ctx.fillStyle = '#d6deea'
    ctx.font = `${L.m1}px "IBM Plex Sans", system-ui, sans-serif`
    const hint = resistanceHint(def.traits?.resistances)
    ctx.fillText(`Matchups: ${hint || 'even damage'}`, x + pad, y + L.m1Y, textW)
    ctx.fillStyle = '#a8b3c6'
    ctx.font = `${L.m2}px "IBM Plex Sans", system-ui, sans-serif`
    ctx.fillText(`Role: ${roster?.blurb ?? 'Dispatched troop'}`, x + pad, y + L.m2Y, textW)

    ctx.fillStyle = '#7a879c'
    ctx.font = `${L.foot}px "IBM Plex Sans", system-ui, sans-serif`
    const footTxt = 'Troops panel: pick a slot, then press Send'
    if (pinned) {
      ctx.textAlign = 'right'
      ctx.fillStyle = '#a8b3c6'
      ctx.fillText(compact ? 'Tap to close' : 'Tap card to close', rightX, y + L.footY)
      ctx.textAlign = 'left'
      ctx.fillStyle = '#7a879c'
      ctx.fillText(footTxt, x + pad, y + L.footY, rightX - x - pad - (compact ? 100 : 84))
    } else {
      ctx.fillText(footTxt, x + pad, y + L.footY, textW)
    }
  }
  ctx.restore()
}

function drawBetweenWaves(ctx: CanvasRenderingContext2D, w: number, top: number, state: GameState): void {
  const compact = getHudLayout(top, w).hideHints
  const versus = isVersus(state)
  const auto = getSettings().autoStartWaves
  const accent = versus ? (isCtf(state) ? '#6bbf74' : '#d9a441') : '#7cc4e8'
  const title = `${versus ? 'PREP' : 'BUILD'}${state.daily ? ' · DAILY' : ''}`
  const countdown = versus
    ? `Bout starts in ${Math.max(0, state.waveTimer).toFixed(1)}s`
    : `Wave ${state.wave + 1} in ${Math.max(0, state.waveTimer).toFixed(1)}s`
  const ctfNote = `Build left · steal their flag · first to ${state.capturesToWin} captures wins`
  const manualBuildNote = 'Place towers, then start when ready · sell refund (*) in BUILD'
  const autoBuildNote = isBuildPhase(state)
    ? 'Higher sell refund (*) · lengthen route for wave bonus'
    : 'Rearrange towers · bend the maze route'
  const heading = auto ? `${title}  ·  ${countdown}` : `${title}  ·  READY`
  const note = auto
    ? versus
      ? isCtf(state)
        ? ctfNote
        : 'Build on your half (left) · switch to Troops to dispatch'
      : autoBuildNote
    : versus
      ? isCtf(state)
        ? ctfNote
        : 'Build on your left half, then start the bout when ready'
      : manualBuildNote
  const action = auto
    ? 'Or press Start below to begin early'
    : versus
      ? 'Use Start Bout below when ready'
      : 'Tap Start Wave below when ready'

  const countFont = compact ? 'bold 16px "IBM Plex Sans", system-ui, sans-serif' : 'bold 15px "IBM Plex Sans", system-ui, sans-serif'
  const noteFont = compact ? '14px "IBM Plex Sans", system-ui, sans-serif' : '13px "IBM Plex Sans", system-ui, sans-serif'
  ctx.save()
  ctx.font = noteFont
  const noteW = ctx.measureText(note).width
  ctx.font = countFont
  const countW = ctx.measureText(heading).width
  const chipW = Math.min(w - 24, Math.max(280, noteW + 36, countW + 36))
  const chipH = compact ? 78 : 64
  const cx = w / 2
  const x = cx - chipW / 2
  // Leave the strip under the tutorial free for placement toasts.
  const y = tutorialTip(state) ? (compact ? 128 : 122) : 10

  ctx.fillStyle = 'rgba(10, 15, 23, 0.9)'
  ctx.strokeStyle = auto ? THEME.borderHi : THEME.brassLine
  ctx.lineWidth = 1
  roundRect(ctx, x, y, chipW, chipH, 10)
  ctx.fill()
  ctx.stroke()
  ctx.fillStyle = accent
  roundRect(ctx, x, y + 8, 4, chipH - 16, 2)
  ctx.fill()

  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillStyle = accent
  ctx.font = compact ? '700 22px "Barlow Condensed", system-ui, sans-serif' : '700 20px "Barlow Condensed", system-ui, sans-serif'
  ctx.fillText(heading, cx, y + (compact ? 22 : 20), chipW - 20)
  ctx.fillStyle = '#a8b3c6'
  ctx.font = noteFont
  ctx.fillText(note, cx, y + (compact ? 44 : 42), chipW - 24)
  if (compact) {
    ctx.fillStyle = THEME.textMuted
    ctx.font = '12px "IBM Plex Sans", system-ui, sans-serif'
    ctx.fillText(action, cx, y + 62, chipW - 24)
  }
  ctx.restore()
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

function drawStatPill(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  label: string,
  value: string,
  accent: string,
  bg: string,
  pw = 102,
  ph = 22,
): void {
  ctx.fillStyle = bg
  ctx.strokeStyle = accent + '55'
  roundRect(ctx, x, y, pw, ph, 6)
  ctx.fill()
  ctx.stroke()
  const labelSize = ph >= 60 ? 15 : ph >= 30 ? 12 : ph >= 26 ? 10 : 9
  const valueSize = ph >= 60 ? 22 : ph >= 30 ? 16 : ph >= 26 ? 13 : 12
  ctx.fillStyle = THEME.textMuted
  ctx.font = `${labelSize}px "IBM Plex Sans", system-ui, sans-serif`
  ctx.textAlign = 'left'
  ctx.textBaseline = 'middle'
  ctx.fillText(label.toUpperCase(), x + 8, y + ph / 2)
  ctx.fillStyle = accent
  ctx.font = `bold ${valueSize}px "IBM Plex Sans", system-ui, sans-serif`
  ctx.textAlign = 'right'
  ctx.fillText(value, x + pw - 8, y + ph / 2, Math.max(28, pw - 52))
}

function drawSettingsChip(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w = 28,
  h = 18,
): void {
  ctx.fillStyle = THEME.slate750
  ctx.strokeStyle = THEME.borderHi
  roundRect(ctx, x, y, w, h, 5)
  ctx.fill()
  ctx.stroke()
  ctx.fillStyle = THEME.brass
  ctx.font = `${h >= 48 ? Math.round(h * 0.42) : h >= 28 ? 14 : 10}px "IBM Plex Sans", system-ui, sans-serif`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText('⚙', x + w / 2, y + h / 2 + 1)
}

function drawMuteChip(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  muted: boolean,
  w = 28,
  h = 18,
): void {
  ctx.fillStyle = muted ? '#2a1c1e' : THEME.slate750
  ctx.strokeStyle = muted ? '#6a4040' : THEME.borderHi
  roundRect(ctx, x, y, w, h, 5)
  ctx.fill()
  ctx.stroke()
  ctx.fillStyle = muted ? '#d08c8c' : THEME.brass
  ctx.font = `${h >= 48 ? Math.round(h * 0.34) : h >= 28 ? 13 : 10}px "IBM Plex Sans", system-ui, sans-serif`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(muted ? 'M*' : 'M', x + w / 2, y + h / 2 + 1)
}

function drawSelectedTowerPanel(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  tower: GameState['towers'][number],
  def: (typeof TOWERS)[TowerId],
  pathLabel: string | null | undefined,
): void {
  const stats = towerStats(def, tower.level, tower.upgradePath)
  ctx.fillStyle = THEME.slate750
  ctx.strokeStyle = THEME.brassLine
  roundRect(ctx, x, y, w, h, 6)
  ctx.fill()
  ctx.stroke()
  ctx.fillStyle = def.color
  ctx.fillRect(x + 1, y + 4, 2.5, h - 8)
  ctx.textAlign = 'left'
  ctx.textBaseline = 'middle'
  ctx.fillStyle = '#e9edf5'
  const twoLine = h >= 40
  const pathTxt = pathLabel
    ? ` · ${pathLabel}`
    : tower.level === 1
      ? ` · ${def.pathA.label}/${def.pathB.label}`
      : ''
  const hpTxt = tower.maxHp > 0 ? ` · HP ${Math.ceil(Math.max(0, tower.hp))}/${tower.maxHp}` : ''
  const statTxt =
    def.kind === 'support'
      ? `Aura ${towerAuraSummary(stats, true)}`
      : `DPS ${formatDps(towerDps(stats))} · Range ${Math.round(stats.range)}`
  if (twoLine) {
    const big = h >= 64
    const titlePx = big ? Math.max(22, Math.round(h * 0.26)) : 17
    const statPx = big ? Math.max(18, Math.round(h * 0.2)) : 15
    ctx.font = `bold ${titlePx}px "IBM Plex Sans", system-ui, sans-serif`
    ctx.fillText(`${def.name} Lv${tower.level}${pathTxt}`, x + 14, y + h * 0.32, w - 28)
    ctx.fillStyle = '#a8b3c6'
    ctx.font = `${statPx}px "IBM Plex Sans", system-ui, sans-serif`
    ctx.fillText(`${statTxt}${hpTxt}`, x + 14, y + h * 0.68, w - 28)
  } else {
    ctx.font = '11px "IBM Plex Sans", system-ui, sans-serif'
    ctx.fillText(
      `${def.name} L${tower.level}${pathTxt} · ${statTxt}${hpTxt}`,
      x + 10,
      y + h / 2,
      Math.max(40, w - 20),
    )
  }
}

function drawBtn(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  label: string,
  enabled: boolean,
  tint?: string,
): void {
  ctx.fillStyle = tint ?? (enabled ? THEME.slate700 : THEME.slate850)
  ctx.strokeStyle = enabled ? THEME.brassLine : THEME.border
  roundRect(ctx, x, y, w, h, 6)
  ctx.fill()
  ctx.stroke()
  ctx.fillStyle = enabled ? THEME.text : THEME.textDim
  ctx.font = `${Math.max(11, Math.round(h * 0.34))}px "IBM Plex Sans", system-ui, sans-serif`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(label, x + w / 2, y + h / 2, Math.max(16, w - 8))
}

function drawPanelTab(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  label: string,
  active: boolean,
): void {
  ctx.fillStyle = active ? THEME.slate700 : THEME.slate850
  ctx.strokeStyle = active ? THEME.brass : THEME.border
  ctx.lineWidth = active ? 2 : 1
  roundRect(ctx, x, y, w, h, 5)
  ctx.fill()
  ctx.stroke()
  ctx.fillStyle = active ? THEME.brassHi : THEME.textMuted
  ctx.font = `bold ${Math.max(10, Math.round(h * 0.36))}px "IBM Plex Sans", system-ui, sans-serif`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(label, x + w / 2, y + h / 2)
}
