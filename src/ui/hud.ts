import { DIFFICULTIES } from '../content/difficulty'
import { effectiveComboMul } from '../content/duel'
import { MODES } from '../content/modes'
import { TROOP_ORDER, TROOPS, troopCost } from '../content/troops'
import { ENEMIES } from '../content/enemies'
import { isTowerUnlocked } from '../content/unlocks'
import { TOWERS, TOWER_ORDER, towerStats } from '../content/towers'
import { sellValueFor } from '../systems/economy'
import { isDuel } from '../systems/duel'
import { extraPathTiles, isBuildPhase, isDefendPhase } from '../systems/mazing'
import { drawTowerIcon } from '../systems/silhouettes'
import type { GameState, MapDef, TowerId, UpgradePath } from '../core/types'
import { getHudLayout, hudHeight } from './layout'

/** Desktop HUD height; prefer `hudHeight()` for layout-aware sizing. */
export const HUD_HEIGHT = 108

export function mapPixelHeight(map: MapDef): number {
  return map.rows * map.tileSize
}

export function canvasHeight(map: MapDef): number {
  const mapH = mapPixelHeight(map)
  const mapW = canvasWidth(map)
  return mapH + hudHeight(mapH, mapW)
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
  towerType?: TowerId
  troopType?: import('../core/types').EnemyId
  path?: UpgradePath
}

const UPGRADE_BOX_W = 380
const UPGRADE_BOX_H = 152

export function hitTestHud(x: number, y: number, map: MapDef, state: GameState): HudHit | null {
  const top = mapPixelHeight(map)
  const w = canvasWidth(map)
  if (y < top) {
    return hitTestUpgradeModalAt(x, y, map, state)
  }

  const layout = getHudLayout(top, w)
  const { pad, slotW, slotH, slotGap, visibleSlots, chipW, chipH } = layout
  const statsRows = layout.hideHints ? 2 : 1
  const statsBlockH =
    statsRows * (layout.pillH + 4) + 4 + (layout.hideHints ? Math.round(chipH * 0.85) + 14 : 0)
  const barTop = top + pad + statsBlockH
  const duel = isDuel(state)
  const scrollBtnW = layout.hideHints ? 36 : 20

  const muteX = w - pad - chipW
  if (x >= muteX && x <= muteX + chipW && y >= top + 4 && y <= top + 4 + chipH) {
    return { kind: 'mute' }
  }
  const settingsX = muteX - 6 - chipW
  if (x >= settingsX && x <= settingsX + chipW && y >= top + 4 && y <= top + 4 + chipH) {
    return { kind: 'settings' }
  }

  if (duel) {
    const tabW = layout.hideHints ? 78 : 66
    const tabH = layout.hideHints ? 28 : 20
    const tabY = top + 4
    if (y >= tabY && y <= tabY + tabH) {
      if (x >= 8 && x <= 8 + tabW) return { kind: 'panelTowers' }
      if (x >= 8 + tabW + 6 && x <= 8 + tabW * 2 + 6) return { kind: 'panelTroops' }
    }
  }

  if (y >= barTop && y <= barTop + slotH) {
    if (x >= pad && x <= pad + scrollBtnW) return { kind: 'scrollLeft' }
    const listStart = pad + scrollBtnW + 6
    const listW = visibleSlots * slotW + (visibleSlots - 1) * slotGap
    if (x >= listStart + listW + 4 && x <= listStart + listW + 4 + scrollBtnW) {
      return { kind: 'scrollRight' }
    }

    if (duel && state.hudPanel === 'troops') {
      for (let i = 0; i < visibleSlots; i++) {
        const idx = state.hudTroopScroll + i
        if (idx >= TROOP_ORDER.length) break
        const sx = listStart + i * (slotW + slotGap)
        if (x >= sx && x <= sx + slotW) {
          return { kind: 'troopType', troopType: TROOP_ORDER[idx] }
        }
      }
      const sendX = listStart + listW + scrollBtnW + 14
      const sendW = layout.hideHints ? 88 : 72
      if (x >= sendX && x <= sendX + sendW) return { kind: 'dispatch' }
    } else {
      for (let i = 0; i < visibleSlots; i++) {
        const idx = state.hudTowerScroll + i
        if (idx >= TOWER_ORDER.length) break
        const sx = listStart + i * (slotW + slotGap)
        if (x >= sx && x <= sx + slotW) {
          return { kind: 'towerType', towerType: TOWER_ORDER[idx] }
        }
      }
    }
  }

  if (state.selectedTowerId == null) return null
  const tower = state.towers.find((t) => t.id === state.selectedTowerId)
  if (!tower) return null
  const def = TOWERS[tower.type]
  const stats = towerStats(def, tower.level, tower.upgradePath)
  const btnH = layout.hideHints ? 48 : 40
  const btnY = layout.hideHints ? barTop + slotH + 8 : barTop + 2
  const upW = layout.hideHints ? 96 : 82
  const sellW = layout.hideHints ? 88 : 74
  const upgradeX = w - pad - upW - sellW - 8
  const sellX = w - pad - sellW
  if (tower.level < 3 && x >= upgradeX && x <= upgradeX + upW && y >= btnY && y <= btnY + btnH) {
    if (state.gold >= stats.upgradeCost) return { kind: 'upgrade' }
  }
  if (x >= sellX && x <= sellX + sellW && y >= btnY && y <= btnY + btnH) {
    return { kind: 'sell' }
  }
  return null
}

function hitTestUpgradeModalAt(x: number, y: number, map: MapDef, state: GameState): HudHit | null {
  if (state.upgradeChoiceTowerId == null) return null
  const mapH = mapPixelHeight(map)
  const w = canvasWidth(map)
  const boxW = UPGRADE_BOX_W
  const boxH = UPGRADE_BOX_H
  const bx = (w - boxW) / 2
  const by = mapH / 2 - boxH / 2
  if (y < by || y > by + boxH) return null
  const tower = state.towers.find((t) => t.id === state.upgradeChoiceTowerId)
  if (!tower) return null
  const btnW = 158
  const btnH = 38
  const btnY = by + 66
  const leftX = bx + 18
  const rightX = bx + boxW - btnW - 18
  if (x >= leftX && x <= leftX + btnW && y >= btnY && y <= btnY + btnH) return { kind: 'pathA', path: 'a' }
  if (x >= rightX && x <= rightX + btnW && y >= btnY && y <= btnY + btnH) return { kind: 'pathB', path: 'b' }
  if (x >= bx + boxW - 30 && x <= bx + boxW - 10 && y >= by + 10 && y <= by + 30) {
    return { kind: 'cancelChoice' }
  }
  return null
}

export function drawHud(ctx: CanvasRenderingContext2D, map: MapDef, state: GameState): void {
  const w = canvasWidth(map)
  const top = mapPixelHeight(map)
  const mode = MODES[state.mode]
  const layout = getHudLayout(top, w)
  const { pad, slotW, slotH, slotGap, visibleSlots, chipW, chipH, pillW, pillH, hideHints } = layout
  const hudH = layout.height
  const statsRows = hideHints ? 2 : 1
  const statsBlockH = statsRows * (pillH + 4) + 4 + (hideHints ? Math.round(chipH * 0.85) + 14 : 0)
  const barTop = top + pad + statsBlockH
  const scrollBtnW = hideHints ? 36 : 20
  const scrollBtnH = hideHints ? Math.min(slotH - 8, 48) : 28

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

  const duel = isDuel(state)
  const muteX = w - pad - chipW
  const settingsX = muteX - 6 - chipW
  const pillGap = 8
  const statsRight = settingsX - 10

  if (duel) {
    const tabW = hideHints ? 78 : 66
    const tabH = hideHints ? 28 : 20
    drawPanelTab(ctx, 8, top + 4, tabW, tabH, 'Towers', state.hudPanel === 'towers')
    drawPanelTab(ctx, 8 + tabW + 6, top + 4, tabW, tabH, 'Troops', state.hudPanel === 'troops')
    const duelPills: [string, string, string, string][] = [
      ['You', String(state.lives), state.lives <= 5 ? '#e74c3c' : '#5dade2', '#142028'],
      ['AI', String(state.aiLives), state.aiLives <= 5 ? '#e74c3c' : '#e67e22', '#281810'],
      ['Gold', String(state.gold), '#f1c40f', '#2a2410'],
      ['AI$', String(state.aiGold), '#bdc3c7', '#1c1e28'],
      ['Score', String(state.score), '#c5cad6', '#1c1e28'],
    ]
    drawPillRow(ctx, 8 + tabW * 2 + 16, top + 4, duelPills, pillW, pillH, pillGap, statsRight, hideHints)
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
    drawPillRow(ctx, 8, top + 4, pvePills, pillW, pillH, pillGap, statsRight, hideHints)
  }

  if (!hideHints) {
    ctx.fillStyle = '#6a738a'
    ctx.font = '11px system-ui, sans-serif'
    ctx.textAlign = 'left'
    ctx.textBaseline = 'top'
    const phaseHint = isDefendPhase(state) ? 'DEFEND' : isBuildPhase(state) ? 'BUILD' : ''
    const phaseSuffix = phaseHint ? ` · ${phaseHint}` : ''
    const hint = duel
      ? `${map.name}${phaseSuffix} · T/R panels · 1–9`
      : `${map.name}${phaseSuffix} · 1–${TOWER_ORDER.length} · ‹›`
    ctx.fillText(hint, duel ? 670 : 678, top + 10)
    ctx.fillStyle = state.speed === 2 ? '#f1c40f' : '#6a738a'
    ctx.fillText(`×${state.speed} Space`, w - 118, top + 10)
  } else {
    const speedY = top + 4 + chipH + 10
    const speedW = chipW * 2 + 6
    const speedH = Math.round(chipH * 0.85)
    drawBtn(ctx, settingsX, speedY, speedW, speedH, `×${state.speed}`, true, state.speed === 2 ? '#3a3210' : undefined)
  }

  drawSettingsChip(ctx, settingsX, top + 4, chipW, chipH)
  drawMuteChip(ctx, muteX, top + 4, state.audioMuted, chipW, chipH)
  const comboShown = effectiveComboMul(state.comboMul, state.mode)
  if (comboShown > 1) {
    ctx.fillStyle = '#f39c12'
    ctx.font = 'bold 11px system-ui, sans-serif'
    ctx.textAlign = 'right'
    ctx.fillText(`x${comboShown} streak ${state.killStreak}`, settingsX - 8, top + 4 + chipH + 12)
  }

  const listStart = pad + scrollBtnW + 6
  const showingTroops = duel && state.hudPanel === 'troops'
  const scroll = showingTroops ? state.hudTroopScroll : state.hudTowerScroll
  const orderLen = showingTroops ? TROOP_ORDER.length : TOWER_ORDER.length
  const maxScroll = Math.max(0, orderLen - visibleSlots)
  const listW = visibleSlots * slotW + (visibleSlots - 1) * slotGap

  drawBtn(ctx, pad, barTop + (slotH - scrollBtnH) / 2, scrollBtnW, scrollBtnH, '‹', scroll > 0)
  drawBtn(
    ctx,
    listStart + listW + 4,
    barTop + (slotH - scrollBtnH) / 2,
    scrollBtnW,
    scrollBtnH,
    '›',
    scroll < maxScroll,
  )

  if (showingTroops) {
    for (let i = 0; i < visibleSlots; i++) {
      const idx = state.hudTroopScroll + i
      if (idx >= TROOP_ORDER.length) break
      const id = TROOP_ORDER[idx]!
      const troop = TROOPS[idx] ?? TROOPS.find((t) => t.id === id)!
      const cost = troopCost(id)
      const sx = listStart + i * (slotW + slotGap)
      const selected = state.selectedTroop === id
      const canAfford = state.gold >= cost && state.playerDispatchCd <= 0
      ctx.fillStyle = selected ? '#2d3a52' : '#1a1f2e'
      ctx.strokeStyle = selected ? ENEMIES[id].color : '#3a4256'
      ctx.lineWidth = selected ? 2 : 1
      roundRect(ctx, sx, barTop, slotW, slotH, 6)
      ctx.fill()
      ctx.stroke()
      ctx.fillStyle = ENEMIES[id].color
      ctx.beginPath()
      ctx.arc(sx + 14, barTop + slotH / 2, hideHints ? 9 : 7, 0, Math.PI * 2)
      ctx.fill()
      const slotFont = hideHints ? Math.max(22, Math.round(slotH * 0.22)) : 10
      ctx.fillStyle = '#c5cad6'
      ctx.font = `${slotFont}px system-ui, sans-serif`
      ctx.textAlign = 'left'
      const textX = sx + (hideHints ? 36 : 26)
      ctx.fillText(`${idx + 1}`, textX, barTop + Math.round(slotH * 0.18))
      ctx.fillText(troop.name.slice(0, 6), textX, barTop + Math.round(slotH * 0.42))
      ctx.fillStyle = canAfford ? '#9aa3b5' : '#e74c3c'
      ctx.fillText(`$${cost}`, textX, barTop + Math.round(slotH * 0.68))
    }
    const sendX = listStart + listW + scrollBtnW + 14
    const sendW = hideHints ? Math.max(88, scrollBtnW * 2.5) : 72
    const canSend =
      !!state.selectedTroop &&
      state.gold >= troopCost(state.selectedTroop) &&
      state.playerDispatchCd <= 0
    drawBtn(ctx, sendX, barTop + 2, sendW, slotH - 4, 'Send', canSend && state.phase === 'playing')
  } else {
    for (let i = 0; i < visibleSlots; i++) {
      const idx = state.hudTowerScroll + i
      if (idx >= TOWER_ORDER.length) break
      const id = TOWER_ORDER[idx]
      const def = TOWERS[id]
      const unlocked = isTowerUnlocked(state.unlockedTowers, id)
      const sx = listStart + i * (slotW + slotGap)
      const selected = unlocked && state.selectedTower === id && state.selectedTowerId == null
      ctx.fillStyle = !unlocked ? '#12151c' : selected ? '#2d3a52' : '#1a1f2e'
      ctx.strokeStyle = !unlocked ? '#2a2e38' : selected ? def.color : '#3a4256'
      ctx.lineWidth = selected ? 2 : 1
      roundRect(ctx, sx, barTop, slotW, slotH, 6)
      ctx.fill()
      ctx.stroke()
      ctx.globalAlpha = unlocked ? 1 : 0.35
      const iconR = hideHints ? Math.max(22, Math.round(slotH * 0.28)) : 18
      drawTowerIcon(ctx, id, sx + iconR + 4, barTop + slotH / 2, iconR, def.color, def.accentColor)
      ctx.globalAlpha = 1
      const slotFont = hideHints ? Math.max(22, Math.round(slotH * 0.22)) : 10
      ctx.fillStyle = unlocked ? '#c5cad6' : '#5a6278'
      ctx.font = `${slotFont}px system-ui, sans-serif`
      ctx.textAlign = 'left'
      const textX = sx + iconR * 2 + 12
      ctx.fillText(`${idx + 1}`, textX, barTop + Math.round(slotH * 0.18))
      ctx.fillText(unlocked ? def.name.slice(0, 6) : 'Locked', textX, barTop + Math.round(slotH * 0.42))
      ctx.fillStyle = !unlocked ? '#5a6278' : state.gold >= def.cost ? '#9aa3b5' : '#e74c3c'
      ctx.fillText(unlocked ? `$${def.cost}` : '—', textX, barTop + Math.round(slotH * 0.68))
    }
  }

  if (state.selectedTowerId != null) {
    const tower = state.towers.find((t) => t.id === state.selectedTowerId)
    if (tower) {
      const def = TOWERS[tower.type]
      const stats = towerStats(def, tower.level, tower.upgradePath)
      const btnH = hideHints ? 48 : 40
      const btnY = hideHints ? barTop + slotH + 8 : barTop + 2
      const upW = hideHints ? 96 : 82
      const sellW = hideHints ? 88 : 74
      const upgradeX = w - pad - upW - sellW - 8
      const sellX = w - pad - sellW
      const upLabel =
        tower.level >= 3 ? 'MAX' : tower.level === 1 ? `Up $${stats.upgradeCost}` : `Up $${stats.upgradeCost}`
      drawBtn(ctx, upgradeX, btnY, upW, btnH, upLabel, tower.level < 3 && state.gold >= stats.upgradeCost)
      const sellAmt = sellValueFor(state, tower.id)
      const sellLabel = isBuildPhase(state) ? `Sell $${sellAmt}*` : `Sell $${sellAmt}`
      drawBtn(ctx, sellX, btnY, sellW, btnH, sellLabel, true)
      if (!hideHints) {
        drawSelectedTowerPanel(ctx, w / 2 - 140, barTop + 48, 280, tower, def, stats.pathLabel)
      } else {
        drawSelectedTowerPanel(ctx, pad, btnY + 4, Math.max(160, upgradeX - pad - 12), tower, def, stats.pathLabel)
      }
    }
  }

  if (state.upgradeChoiceTowerId != null) {
    drawUpgradeChoiceModal(ctx, map, state)
  }

  if (state.paused) drawPauseOverlay(ctx, w, top)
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
      y += pillH + 4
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
  ctx.fillStyle = 'rgba(0,0,0,0.55)'
  ctx.fillRect(0, 0, w, mapH)

  const boxW = UPGRADE_BOX_W
  const boxH = UPGRADE_BOX_H
  const bx = (w - boxW) / 2
  const by = mapH / 2 - boxH / 2
  ctx.fillStyle = 'rgba(14, 18, 28, 0.96)'
  ctx.strokeStyle = def.color
  ctx.lineWidth = 2
  roundRect(ctx, bx, by, boxW, boxH, 12)
  ctx.fill()
  ctx.stroke()
  ctx.fillStyle = def.color + '22'
  roundRect(ctx, bx + 2, by + 2, boxW - 4, 36, 10)
  ctx.fill()

  ctx.fillStyle = '#e8eaef'
  ctx.font = 'bold 16px system-ui, sans-serif'
  ctx.textAlign = 'center'
  ctx.fillText(`Upgrade path — ${def.name}`, w / 2, by + 24)
  ctx.font = '12px system-ui, sans-serif'
  ctx.fillStyle = '#aab2c4'

  const cost = towerStats(def, 1, null).upgradeCost
  ctx.fillText(`Level 2 · $${cost}`, w / 2, by + 50)

  const btnY = by + 66
  drawBtn(ctx, bx + 18, btnY, 158, 38, `A · ${def.pathA.label}`, state.gold >= cost, def.pathA.label === 'Rapid' ? '#f1c40f44' : undefined)
  drawBtn(ctx, bx + boxW - 176, btnY, 158, 38, `B · ${def.pathB.label}`, state.gold >= cost, '#5dade244')
  ctx.fillStyle = '#8b93a8'
  ctx.font = '10px system-ui, sans-serif'
  ctx.fillText(def.pathA.description, bx + 97, btnY + 48)
  ctx.fillText(def.pathB.description, bx + boxW - 97, btnY + 48)
  ctx.fillStyle = '#666'
  ctx.font = '10px system-ui, sans-serif'
  ctx.fillText('Esc cancel · A / B keys', w / 2, by + boxH - 8)
}

function drawPauseOverlay(ctx: CanvasRenderingContext2D, w: number, top: number): void {
  ctx.fillStyle = 'rgba(0,0,0,0.55)'
  ctx.fillRect(0, 0, w, top)
  ctx.fillStyle = '#fff'
  ctx.font = 'bold 36px system-ui, sans-serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText('PAUSED', w / 2, top / 2)
}

function drawBetweenWaves(ctx: CanvasRenderingContext2D, w: number, top: number, state: GameState): void {
  ctx.fillStyle = 'rgba(0,0,0,0.4)'
  ctx.fillRect(0, 0, w, top)
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillStyle = '#2ecc71'
  ctx.font = 'bold 28px system-ui, sans-serif'
  if (isDuel(state)) {
    ctx.fillText('PREP', w / 2, top / 2 - 22)
    ctx.fillStyle = '#9b59b6'
    ctx.font = 'bold 20px system-ui, sans-serif'
    ctx.fillText(`Bout starts in ${state.waveTimer.toFixed(1)}s`, w / 2, top / 2 + 4)
    ctx.fillStyle = '#9aa3b5'
    ctx.font = '13px system-ui, sans-serif'
    ctx.fillText('Build on your half (left) · switch to Troops to dispatch', w / 2, top / 2 + 28)
    return
  }
  ctx.fillText('BUILD', w / 2, top / 2 - 22)
  ctx.fillStyle = '#5dade2'
  ctx.font = 'bold 20px system-ui, sans-serif'
  ctx.fillText(`Wave ${state.wave + 1} in ${state.waveTimer.toFixed(1)}s`, w / 2, top / 2 + 4)
  ctx.fillStyle = '#9aa3b5'
  ctx.font = '13px system-ui, sans-serif'
  const sellNote = isBuildPhase(state) ? 'Higher sell refund (*) · lengthen route for wave bonus' : 'Rearrange towers · bend the maze route'
  ctx.fillText(sellNote, w / 2, top / 2 + 28)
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
  const labelSize = ph >= 60 ? 14 : ph >= 30 ? 12 : ph >= 26 ? 10 : 9
  const valueSize = ph >= 60 ? 22 : ph >= 30 ? 16 : ph >= 26 ? 13 : 12
  ctx.fillStyle = '#7f8c9a'
  ctx.font = `${labelSize}px system-ui, sans-serif`
  ctx.textAlign = 'left'
  ctx.textBaseline = 'middle'
  ctx.fillText(label.toUpperCase(), x + 10, y + ph / 2)
  ctx.fillStyle = accent
  ctx.font = `bold ${valueSize}px system-ui, sans-serif`
  ctx.textAlign = 'right'
  ctx.fillText(value, x + pw - 10, y + ph / 2)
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
  ctx.font = h >= 28 ? '14px system-ui, sans-serif' : '10px system-ui, sans-serif'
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
  ctx.font = h >= 28 ? '13px system-ui, sans-serif' : '10px system-ui, sans-serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(muted ? 'M*' : 'M', x + w / 2, y + h / 2 + 1)
}

function drawSelectedTowerPanel(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  tower: GameState['towers'][number],
  def: (typeof TOWERS)[TowerId],
  pathLabel: string | null | undefined,
): void {
  const h = 22
  ctx.fillStyle = '#1a2030'
  ctx.strokeStyle = def.color + '66'
  roundRect(ctx, x, y, w, h, 6)
  ctx.fill()
  ctx.stroke()
  ctx.font = '11px system-ui, sans-serif'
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
  ctx.font = `${Math.max(11, Math.round(h * 0.32))}px system-ui, sans-serif`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(label, x + w / 2, y + h / 2)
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
  ctx.font = 'bold 10px system-ui, sans-serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(label, x + w / 2, y + h / 2)
}