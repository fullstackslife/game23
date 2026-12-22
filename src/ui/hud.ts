import { DIFFICULTIES } from '../content/difficulty'
import { effectiveComboMul } from '../content/duel'
import { MODES } from '../content/modes'
import { troopOrderForMode, troopsForMode, troopCost } from '../content/troops'
import { ENEMIES } from '../content/enemies'
import { isTowerUnlocked } from '../content/unlocks'
import { TOWERS, TOWER_ORDER, towerStats } from '../content/towers'
import { sellValueFor } from '../systems/economy'
import { isCtf, isVersus } from '../systems/duel'
import { tutorialTip } from '../content/tutorial'
import { ctfCapturesLabel } from '../systems/ctf'
import { extraPathTiles, isBuildPhase, isDefendPhase } from '../systems/mazing'
import { drawTowerIcon } from '../systems/silhouettes'
import type { GameState, MapDef, TowerId, UpgradePath } from '../core/types'
import { compactViewportFill, getHudLayout, hudHeight, touchCanvasPx } from './layout'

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

const UPGRADE_BOX_W = 380
const UPGRADE_BOX_H = 152
const UPGRADE_BOX_W_COMPACT = 520
const UPGRADE_BOX_H_COMPACT = 220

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
  upgradeX: number
  sellX: number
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

  const upW = hideHints ? 160 : 82
  const sellW = hideHints ? 148 : 74
  const btnGap = hideHints ? 12 : 12
  const sellX = w - pad - sellW
  const upgradeX = sellX - btnGap - upW

  const undoW = hideHints ? Math.max(140, Math.round(finger * 1.4)) : 64
  const startW = hideHints ? Math.max(180, Math.round(finger * 1.8)) : 88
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
    upgradeX,
    sellX,
    undoX,
    undoW,
    startX,
    startW,
    showUtilityRow,
  }
}

function upgradeModalBox(map: MapDef): { boxW: number; boxH: number; bx: number; by: number } {
  const mapH = mapPixelHeight(map)
  const w = canvasWidth(map)
  const compact = getHudLayout(mapH, w).hideHints
  const boxW = compact ? UPGRADE_BOX_W_COMPACT : UPGRADE_BOX_W
  const boxH = compact ? UPGRADE_BOX_H_COMPACT : UPGRADE_BOX_H
  return { boxW, boxH, bx: (w - boxW) / 2, by: mapH / 2 - boxH / 2 }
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
  if (
    tower.level < 3 &&
    x >= m.upgradeX &&
    x <= m.upgradeX + m.upW &&
    y >= m.actionY &&
    y <= m.actionY + m.actionBtnH
  ) {
    if (state.gold >= stats.upgradeCost) return { kind: 'upgrade' }
  }
  if (
    x >= m.sellX &&
    x <= m.sellX + m.sellW &&
    y >= m.actionY &&
    y <= m.actionY + m.actionBtnH
  ) {
    return { kind: 'sell' }
  }
  return null
}

function hitTestUpgradeModalAt(x: number, y: number, map: MapDef, state: GameState): HudHit | null {
  if (state.upgradeChoiceTowerId == null) return null
  const { boxW, boxH, bx, by } = upgradeModalBox(map)
  if (y < by || y > by + boxH || x < bx || x > bx + boxW) return null
  const tower = state.towers.find((t) => t.id === state.upgradeChoiceTowerId)
  if (!tower) return null
  const compact = getHudLayout(mapPixelHeight(map), canvasWidth(map)).hideHints
  const btnW = compact ? 220 : 158
  const btnH = compact ? 56 : 38
  const btnY = by + (compact ? 88 : 66)
  const leftX = bx + 18
  const rightX = bx + boxW - btnW - 18
  if (x >= leftX && x <= leftX + btnW && y >= btnY && y <= btnY + btnH) return { kind: 'pathA', path: 'a' }
  if (x >= rightX && x <= rightX + btnW && y >= btnY && y <= btnY + btnH) return { kind: 'pathB', path: 'b' }
  const closeSize = compact ? 36 : 20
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
  grad.addColorStop(0, '#151820')
  grad.addColorStop(1, '#0e1016')
  ctx.fillStyle = grad
  ctx.fillRect(0, top, w, hudH)
  ctx.strokeStyle = '#2a3040'
  ctx.beginPath()
  ctx.moveTo(0, top)
  ctx.lineTo(w, top)
  ctx.stroke()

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
    const versusPills: [string, string, string, string][] = isCtf(state)
      ? [
          ['Caps', ctfCapturesLabel(state, 'player'), '#5dade2', '#142028'],
          ['AI', ctfCapturesLabel(state, 'ai'), '#e67e22', '#281810'],
          ['Gold', String(state.gold), '#f1c40f', '#2a2410'],
          ['AI$', String(state.aiGold), '#bdc3c7', '#1c1e28'],
          ['Score', String(state.score), '#c5cad6', '#1c1e28'],
        ]
      : [
          ['You', String(state.lives), state.lives <= 5 ? '#e74c3c' : '#5dade2', '#142028'],
          ['AI', String(state.aiLives), state.aiLives <= 5 ? '#e74c3c' : '#e67e22', '#281810'],
          ['Gold', String(state.gold), '#f1c40f', '#2a2410'],
          ['AI$', String(state.aiGold), '#bdc3c7', '#1c1e28'],
          ['Score', String(state.score), '#c5cad6', '#1c1e28'],
        ]
    const vStartX = hideHints ? pad : 154
    const vStartY = hideHints ? m.chipY : top + 4
    const vPillW = hideHints ? pillW : 94
    const vGap = hideHints ? slotGap : 6
    drawPillRow(ctx, vStartX, vStartY, versusPills, vPillW, pillH, vGap, m.statsRight, hideHints)
  } else {
    const waveLabel = mode.endless
      ? `Wave ${state.wave + 1}`
      : `Wave ${Math.min(state.wave + 1, mode.waves.length)}/${mode.waves.length}`
    const extra = extraPathTiles(state)
    const routeVal = extra > 0 ? `${state.routeTileCount} (+${extra})` : `${state.routeTileCount}`
    const diff = DIFFICULTIES[state.difficulty]
    const pvePills: [string, string, string, string][] = [
      ['Gold', String(state.gold), '#f1c40f', '#2a2410'],
      ['Lives', String(state.lives), state.lives <= 5 ? '#e74c3c' : '#2ecc71', '#1a2820'],
      ['Wave', waveLabel.replace('Wave ', ''), '#5dade2', '#142028'],
      ['Score', String(state.score), '#c5cad6', '#1c1e28'],
      ['Route', routeVal, extra > 0 ? '#2ecc71' : '#8b93a8', '#172018'],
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
    ctx.fillStyle = '#6a738a'
    ctx.font = '11px "IBM Plex Sans", system-ui, sans-serif'
    ctx.textAlign = 'left'
    ctx.textBaseline = 'top'
    const phaseHint = isDefendPhase(state) ? 'DEFEND' : isBuildPhase(state) ? 'BUILD' : ''
    const phaseSuffix = phaseHint ? ` · ${phaseHint}` : ''
    const hint = versus
      ? isCtf(state)
        ? `${phaseHint || 'CTF'} · T/R · 1–9`
        : `${map.name}${phaseSuffix} · T/R · 1–9`
      : `${map.name}${phaseSuffix} · 1–${TOWER_ORDER.length} · ‹›`
    const hintW = w - 160 - (versus ? 656 : 670)
    if (hintW >= 60) ctx.fillText(hint, versus ? 656 : 670, top + 10, hintW)
    ctx.fillStyle = state.speed === 2 ? '#f1c40f' : '#6a738a'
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
      ctx.fillStyle = selected ? '#2d3a52' : '#1a1f2e'
      ctx.strokeStyle = selected ? ENEMIES[id].color : '#3a4256'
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
      ctx.fillStyle = '#c5cad6'
      ctx.font = `${slotFont}px "IBM Plex Sans", system-ui, sans-serif`
      ctx.textAlign = 'left'
      ctx.textBaseline = 'top'
      const textX = sx + (hideHints ? dotR * 2 + 22 : 26)
      const textMaxW = Math.max(24, sx + slotW - textX - 6)
      ctx.fillText(`${idx + 1}`, textX, m.barTop + Math.round(slotH * 0.12), textMaxW)
      ctx.fillText(troop.name, textX, m.barTop + Math.round(slotH * 0.39), textMaxW)
      ctx.fillStyle = canAfford ? '#9aa3b5' : '#e74c3c'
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
        '#1a3328',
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
      ctx.fillStyle = !unlocked ? '#12151c' : selected ? '#2d3a52' : '#1a1f2e'
      ctx.strokeStyle = !unlocked ? '#2a2e38' : selected ? def.color : '#3a4256'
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
      ctx.fillStyle = unlocked ? '#c5cad6' : '#5a6278'
      ctx.font = `${slotFont}px "IBM Plex Sans", system-ui, sans-serif`
      ctx.textAlign = 'left'
      ctx.textBaseline = 'top'
      const textX = sx + (hideHints ? Math.round(iconSize * 1.4) + 18 : 26)
      const textMaxW = Math.max(24, sx + slotW - textX - 6)
      ctx.fillText(`${idx + 1}`, textX, m.barTop + Math.round(slotH * 0.12), textMaxW)
      ctx.fillText(unlocked ? def.name : 'Locked', textX, m.barTop + Math.round(slotH * 0.39), textMaxW)
      ctx.fillStyle = !unlocked ? '#5a6278' : state.gold >= def.cost ? '#9aa3b5' : '#e74c3c'
      ctx.fillText(unlocked ? `$${def.cost}` : '—', textX, m.barTop + Math.round(slotH * 0.67), textMaxW)
    }
  }

  if (state.selectedTowerId != null) {
    const tower = state.towers.find((t) => t.id === state.selectedTowerId)
    if (tower) {
      const def = TOWERS[tower.type]
      const stats = towerStats(def, tower.level, tower.upgradePath)
      const upLabel = tower.level >= 3 ? 'MAX' : `Up $${stats.upgradeCost}`
      drawBtn(
        ctx,
        m.upgradeX,
        m.actionY,
        m.upW,
        m.actionBtnH,
        upLabel,
        tower.level < 3 && state.gold >= stats.upgradeCost,
      )
      const sellAmt = sellValueFor(state, tower.id)
      const sellLabel = isBuildPhase(state) ? `Sell $${sellAmt}*` : `Sell $${sellAmt}`
      drawBtn(ctx, m.sellX, m.actionY, m.sellW, m.actionBtnH, sellLabel, true)
      if (!hideHints) {
        drawSelectedTowerPanel(ctx, w / 2 - 140, m.barTop + 48, 280, 22, tower, def, stats.pathLabel)
      } else {
        const panelW = Math.max(180, m.upgradeX - pad - 12)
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
          ? 'Start'
          : 'Start ⏎',
      canStart,
      canStart ? '#1a3328' : undefined,
    )
  }

  if (state.upgradeChoiceTowerId != null) {
    drawUpgradeChoiceModal(ctx, map, state)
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
  const compact = getHudLayout(mapH, w).hideHints
  ctx.fillStyle = 'rgba(0,0,0,0.55)'
  ctx.fillRect(0, 0, w, mapH)

  const { boxW, boxH, bx, by } = upgradeModalBox(map)
  ctx.fillStyle = 'rgba(14, 18, 28, 0.96)'
  ctx.strokeStyle = def.color
  ctx.lineWidth = 2
  roundRect(ctx, bx, by, boxW, boxH, 12)
  ctx.fill()
  ctx.stroke()
  ctx.fillStyle = def.color + '22'
  roundRect(ctx, bx + 2, by + 2, boxW - 4, compact ? 48 : 36, 10)
  ctx.fill()

  ctx.fillStyle = '#e8eaef'
  ctx.font = compact ? 'bold 22px "IBM Plex Sans", system-ui, sans-serif' : 'bold 16px "IBM Plex Sans", system-ui, sans-serif'
  ctx.textAlign = 'center'
  ctx.fillText(`Upgrade path — ${def.name}`, w / 2, by + (compact ? 32 : 24))
  ctx.font = compact ? '15px "IBM Plex Sans", system-ui, sans-serif' : '12px "IBM Plex Sans", system-ui, sans-serif'
  ctx.fillStyle = '#aab2c4'

  const cost = towerStats(def, 1, null).upgradeCost
  ctx.fillText(`Level 2 · $${cost}`, w / 2, by + (compact ? 64 : 50))

  const btnW = compact ? 220 : 158
  const btnH = compact ? 56 : 38
  const btnY = by + (compact ? 88 : 66)
  drawBtn(
    ctx,
    bx + 18,
    btnY,
    btnW,
    btnH,
    `A · ${def.pathA.label}`,
    state.gold >= cost,
    def.pathA.label === 'Rapid' ? '#f1c40f44' : undefined,
  )
  drawBtn(
    ctx,
    bx + boxW - btnW - 18,
    btnY,
    btnW,
    btnH,
    `B · ${def.pathB.label}`,
    state.gold >= cost,
    '#5dade244',
  )
  ctx.fillStyle = '#8b93a8'
  ctx.font = compact ? '13px "IBM Plex Sans", system-ui, sans-serif' : '10px "IBM Plex Sans", system-ui, sans-serif'
  ctx.fillText(def.pathA.description, bx + 18 + btnW / 2, btnY + btnH + (compact ? 22 : 16))
  ctx.fillText(def.pathB.description, bx + boxW - 18 - btnW / 2, btnY + btnH + (compact ? 22 : 16))
  ctx.fillStyle = '#666'
  ctx.font = compact ? '12px "IBM Plex Sans", system-ui, sans-serif' : '10px "IBM Plex Sans", system-ui, sans-serif'
  ctx.fillText(compact ? 'Tap a path · X to cancel' : 'Esc cancel · A / B keys', w / 2, by + boxH - 12)

  const closeSize = compact ? 36 : 20
  ctx.fillStyle = '#3a4256'
  roundRect(ctx, bx + boxW - closeSize - 10, by + 10, closeSize, closeSize, 6)
  ctx.fill()
  ctx.fillStyle = '#c5cad6'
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
  ctx.fillStyle = 'rgba(0,0,0,0.6)'
  ctx.fillRect(0, 0, w, top)
  ctx.fillStyle = '#fff'
  ctx.font = `700 ${Math.round(p.titleSize * 1.25)}px "Barlow Condensed", "IBM Plex Sans", system-ui, sans-serif`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText('PAUSED', w / 2, p.titleY)
  drawBtn(ctx, p.resumeX, p.btnY, p.btnW, p.btnH, compact ? 'Resume' : 'Resume (Esc)', true, '#1f3a2c')
  drawBtn(ctx, p.menuX, p.btnY, p.btnW, p.btnH, compact ? 'Menu' : 'Menu (Q)', true, '#3a1f24')
}

function drawBetweenWaves(ctx: CanvasRenderingContext2D, w: number, top: number, state: GameState): void {
  const compact = getHudLayout(top, w).hideHints
  const versus = isVersus(state)
  const accent = versus ? (isCtf(state) ? '#6bbf74' : '#d9a441') : '#7cc4e8'
  const title = versus ? 'PREP' : 'BUILD'
  const countdown = versus
    ? `Bout starts in ${state.waveTimer.toFixed(1)}s`
    : `Wave ${state.wave + 1} in ${state.waveTimer.toFixed(1)}s`
  const note = versus
    ? isCtf(state)
      ? `Build left · steal their flag · first to ${state.capturesToWin} captures wins`
      : 'Build on your half (left) · switch to Troops to dispatch'
    : isBuildPhase(state)
      ? 'Higher sell refund (*) · lengthen route for wave bonus'
      : 'Rearrange towers · bend the maze route'
  const action = versus ? 'Use Start Bout below when ready' : 'Tap Start Wave below when ready'

  const countFont = compact ? 'bold 16px "IBM Plex Sans", system-ui, sans-serif' : 'bold 15px "IBM Plex Sans", system-ui, sans-serif'
  const noteFont = compact ? '14px "IBM Plex Sans", system-ui, sans-serif' : '13px "IBM Plex Sans", system-ui, sans-serif'
  ctx.save()
  ctx.font = noteFont
  const noteW = ctx.measureText(note).width
  ctx.font = countFont
  const countW = ctx.measureText(countdown).width
  const chipW = Math.min(w - 24, Math.max(280, noteW + 36, countW + 36))
  const chipH = compact ? 78 : 64
  const cx = w / 2
  const x = cx - chipW / 2
  // Leave the strip under the tutorial free for placement toasts.
  const y = tutorialTip(state) ? (compact ? 128 : 122) : 10

  ctx.fillStyle = 'rgba(14, 18, 12, 0.82)'
  ctx.strokeStyle = 'rgba(214, 226, 180, 0.22)'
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
  ctx.fillText(`${title}  ·  ${countdown}`, cx, y + (compact ? 22 : 20), chipW - 20)
  ctx.fillStyle = '#c5cdb8'
  ctx.font = noteFont
  ctx.fillText(note, cx, y + (compact ? 44 : 42), chipW - 24)
  if (compact) {
    ctx.fillStyle = '#8d9684'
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
  ctx.fillStyle = '#7f8c9a'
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
  ctx.fillStyle = '#1a2030'
  ctx.strokeStyle = '#3a4558'
  roundRect(ctx, x, y, w, h, 5)
  ctx.fill()
  ctx.stroke()
  ctx.fillStyle = '#9aa3b5'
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
  ctx.fillStyle = muted ? '#2a1e1e' : '#1a2428'
  ctx.strokeStyle = muted ? '#6a4040' : '#3a5560'
  roundRect(ctx, x, y, w, h, 5)
  ctx.fill()
  ctx.stroke()
  ctx.fillStyle = muted ? '#a07070' : '#5dade2'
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
  ctx.fillStyle = '#1a2030'
  ctx.strokeStyle = def.color + '66'
  roundRect(ctx, x, y, w, h, 6)
  ctx.fill()
  ctx.stroke()
  ctx.font = `${h >= 48 ? 18 : 11}px "IBM Plex Sans", system-ui, sans-serif`
  ctx.textAlign = 'left'
  ctx.textBaseline = 'middle'
  ctx.fillStyle = '#e8eaef'
  const targetTxt = def.targeting === 'air' ? ' · AA' : def.targeting === 'ground' ? ' · ground' : ''
  const pathTxt = pathLabel ? ` · ${pathLabel}` : tower.level === 1 ? ` · paths: ${def.pathA.label} / ${def.pathB.label}` : ''
  const hpTxt = tower.maxHp > 0 ? ` · ${Math.ceil(Math.max(0, tower.hp))}/${tower.maxHp} HP` : ''
  ctx.fillText(
    `${def.name}  Lv${tower.level} · ${def.damageType}${targetTxt}${pathTxt}${hpTxt}`,
    x + 10,
    y + h / 2,
    Math.max(40, w - 20),
  )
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
  ctx.fillStyle = tint ?? (enabled ? '#2a3648' : '#1a1f28')
  ctx.strokeStyle = enabled ? '#4a6080' : '#333'
  roundRect(ctx, x, y, w, h, 6)
  ctx.fill()
  ctx.stroke()
  ctx.fillStyle = enabled ? '#e8eaef' : '#666'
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
  ctx.fillStyle = active ? '#2d3a52' : '#151a24'
  ctx.strokeStyle = active ? '#5dade2' : '#333a4d'
  ctx.lineWidth = active ? 2 : 1
  roundRect(ctx, x, y, w, h, 5)
  ctx.fill()
  ctx.stroke()
  ctx.fillStyle = active ? '#e8eaef' : '#8b93a8'
  ctx.font = `bold ${Math.max(10, Math.round(h * 0.36))}px "IBM Plex Sans", system-ui, sans-serif`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(label, x + w / 2, y + h / 2)
}
