import { DIFFICULTIES } from '../content/difficulty'
import { effectiveComboMul } from '../content/duel'
import { MODES } from '../content/modes'
import { troopOrderForMode, troopsForMode, troopCost } from '../content/troops'
import { ENEMIES } from '../content/enemies'
import { isTowerUnlocked } from '../content/unlocks'
import { TOWERS, TOWER_ORDER, towerStats } from '../content/towers'
import { sellValueFor } from '../systems/economy'
import { isCtf, isVersus } from '../systems/duel'
import { ctfCapturesLabel } from '../systems/ctf'
import { extraPathTiles, isBuildPhase, isDefendPhase } from '../systems/mazing'
import { drawTowerIcon } from '../systems/silhouettes'
import type { GameState, MapDef, TowerId, UpgradePath } from '../core/types'

export const HUD_HEIGHT = 108
const VISIBLE_TOWER_SLOTS = 5
const SLOT_W = 64
const SLOT_GAP = 6

export function mapPixelHeight(map: MapDef): number {
  return map.rows * map.tileSize
}

export function canvasHeight(map: MapDef): number {
  return mapPixelHeight(map) + HUD_HEIGHT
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

  const pad = 10
  const barTop = top + pad + 28
  const slotH = 44
  const versus = isVersus(state)
  const troopOrder = troopOrderForMode(state.mode)

  const muteX = w - 38
  if (x >= muteX && x <= muteX + 28 && y >= top + 4 && y <= top + 22) {
    return { kind: 'mute' }
  }
  const settingsX = w - 72
  if (x >= settingsX && x <= settingsX + 28 && y >= top + 4 && y <= top + 22) {
    return { kind: 'settings' }
  }

  if (versus) {
    const tabY = top + 4
    if (y >= tabY && y <= tabY + 20) {
      if (x >= 8 && x <= 78) return { kind: 'panelTowers' }
      if (x >= 84 && x <= 154) return { kind: 'panelTroops' }
    }
  }

  if (y >= barTop && y <= barTop + slotH) {
    if (x >= pad && x <= pad + 22) return { kind: 'scrollLeft' }
    const listStart = pad + 26
    const listW = VISIBLE_TOWER_SLOTS * SLOT_W + (VISIBLE_TOWER_SLOTS - 1) * SLOT_GAP
    if (x >= listStart + listW + 4 && x <= listStart + listW + 26) return { kind: 'scrollRight' }

    if (versus && state.hudPanel === 'troops') {
      for (let i = 0; i < VISIBLE_TOWER_SLOTS; i++) {
        const idx = state.hudTroopScroll + i
        if (idx >= troopOrder.length) break
        const sx = listStart + i * (SLOT_W + SLOT_GAP)
        if (x >= sx && x <= sx + SLOT_W) {
          return { kind: 'troopType', troopType: troopOrder[idx] }
        }
      }
      const sendX = listStart + listW + 34
      if (x >= sendX && x <= sendX + 72) return { kind: 'dispatch' }
    } else {
      for (let i = 0; i < VISIBLE_TOWER_SLOTS; i++) {
        const idx = state.hudTowerScroll + i
        if (idx >= TOWER_ORDER.length) break
        const sx = listStart + i * (SLOT_W + SLOT_GAP)
        if (x >= sx && x <= sx + SLOT_W) {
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
  const btnY = barTop + 2
  const btnH = 40
  const upgradeX = w - pad - 176
  const sellX = w - pad - 86
  if (tower.level < 3 && x >= upgradeX && x <= upgradeX + 82 && y >= btnY && y <= btnY + btnH) {
    if (state.gold >= stats.upgradeCost) return { kind: 'upgrade' }
  }
  if (x >= sellX && x <= sellX + 74 && y >= btnY && y <= btnY + btnH) {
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

  const grad = ctx.createLinearGradient(0, top, 0, top + HUD_HEIGHT)
  grad.addColorStop(0, '#151820')
  grad.addColorStop(1, '#0e1016')
  ctx.fillStyle = grad
  ctx.fillRect(0, top, w, HUD_HEIGHT)
  ctx.strokeStyle = '#2a3040'
  ctx.beginPath()
  ctx.moveTo(0, top)
  ctx.lineTo(w, top)
  ctx.stroke()

  const versus = isVersus(state)
  if (versus) {
    if (isCtf(state)) {
      drawStatPill(ctx, 160, top + 4, 'Caps', ctfCapturesLabel(state, 'player'), '#5dade2', '#142028')
      drawStatPill(ctx, 250, top + 4, 'AI', ctfCapturesLabel(state, 'ai'), '#e67e22', '#281810')
    } else {
      drawStatPill(ctx, 160, top + 4, 'You', String(state.lives), state.lives <= 5 ? '#e74c3c' : '#5dade2', '#142028')
      drawStatPill(ctx, 250, top + 4, 'AI', String(state.aiLives), state.aiLives <= 5 ? '#e74c3c' : '#e67e22', '#281810')
    }
    drawStatPill(ctx, 340, top + 4, 'Gold', String(state.gold), '#f1c40f', '#2a2410')
    drawStatPill(ctx, 450, top + 4, 'AI$', String(state.aiGold), '#bdc3c7', '#1c1e28')
    drawStatPill(ctx, 560, top + 4, 'Score', String(state.score), '#c5cad6', '#1c1e28')
    drawPanelTab(ctx, 8, top + 4, 66, 18, 'Towers', state.hudPanel === 'towers')
    drawPanelTab(ctx, 78, top + 4, 66, 18, 'Troops', state.hudPanel === 'troops')
  } else {
    const waveLabel = mode.endless
      ? `Wave ${state.wave + 1}`
      : `Wave ${Math.min(state.wave + 1, mode.waves.length)}/${mode.waves.length}`
    drawStatPill(ctx, 8, top + 4, 'Gold', String(state.gold), '#f1c40f', '#2a2410')
    drawStatPill(ctx, 118, top + 4, 'Lives', String(state.lives), state.lives <= 5 ? '#e74c3c' : '#2ecc71', '#1a2820')
    drawStatPill(ctx, 218, top + 4, 'Wave', waveLabel.replace('Wave ', ''), '#5dade2', '#142028')
    drawStatPill(ctx, 328, top + 4, 'Score', String(state.score), '#c5cad6', '#1c1e28')
    const extra = extraPathTiles(state)
    const routeVal = extra > 0 ? `${state.routeTileCount} (+${extra})` : `${state.routeTileCount}`
    drawStatPill(ctx, 438, top + 4, 'Route', routeVal, extra > 0 ? '#2ecc71' : '#8b93a8', '#172018')
    const diff = DIFFICULTIES[state.difficulty]
    drawStatPill(ctx, 568, top + 4, 'Diff', diff.name, '#b8a0e8', '#221830')
  }

  ctx.fillStyle = '#6a738a'
  ctx.font = '11px system-ui, sans-serif'
  ctx.textAlign = 'left'
  ctx.textBaseline = 'top'
  const phaseHint = isDefendPhase(state) ? 'DEFEND' : isBuildPhase(state) ? 'BUILD' : ''
  const phaseSuffix = phaseHint ? ` · ${phaseHint}` : ''
  const hint = versus
    ? isCtf(state)
      ? `${phaseHint || 'CTF'} · T/R · 1–9`
      : `${map.name}${phaseSuffix} · T/R · 1–9`
    : `${map.name}${phaseSuffix} · 1–${TOWER_ORDER.length} · ‹›`
  ctx.fillText(hint, versus ? 670 : 678, top + 10)
  ctx.fillStyle = state.speed === 2 ? '#f1c40f' : '#6a738a'
  ctx.fillText(`×${state.speed} Space`, w - 118, top + 10)

  drawSettingsChip(ctx, w - 70, top + 5)
  drawMuteChip(ctx, w - 36, top + 5, state.audioMuted)
  const comboShown = effectiveComboMul(state.comboMul, state.mode)
  if (comboShown > 1) {
    ctx.fillStyle = '#f39c12'
    ctx.font = 'bold 11px system-ui, sans-serif'
    ctx.textAlign = 'right'
    ctx.fillText(`x${comboShown} streak ${state.killStreak}`, w - 80, top + 28)
  }

  const pad = 10
  const barTop = top + pad + 28
  const slotH = 44
  const listStart = pad + 26
  const troopOrder = troopOrderForMode(state.mode)
  const troopRoster = troopsForMode(state.mode)
  const showingTroops = versus && state.hudPanel === 'troops'
  const scroll = showingTroops ? state.hudTroopScroll : state.hudTowerScroll
  const orderLen = showingTroops ? troopOrder.length : TOWER_ORDER.length
  const maxScroll = Math.max(0, orderLen - VISIBLE_TOWER_SLOTS)

  drawBtn(ctx, pad, barTop + 8, 20, 28, '‹', scroll > 0)
  drawBtn(ctx, listStart + VISIBLE_TOWER_SLOTS * (SLOT_W + SLOT_GAP) + 4, barTop + 8, 20, 28, '›', scroll < maxScroll)

  if (showingTroops) {
    for (let i = 0; i < VISIBLE_TOWER_SLOTS; i++) {
      const idx = state.hudTroopScroll + i
      if (idx >= troopOrder.length) break
      const id = troopOrder[idx]!
      const troop = troopRoster.find((t) => t.id === id)!
      const cost = troopCost(id, state.mode)
      const sx = listStart + i * (SLOT_W + SLOT_GAP)
      const selected = state.selectedTroop === id
      const canAfford = state.gold >= cost && state.playerDispatchCd <= 0
      ctx.fillStyle = selected ? '#2d3a52' : '#1a1f2e'
      ctx.strokeStyle = selected ? ENEMIES[id].color : '#3a4256'
      ctx.lineWidth = selected ? 2 : 1
      roundRect(ctx, sx, barTop, SLOT_W, slotH, 6)
      ctx.fill()
      ctx.stroke()
      ctx.fillStyle = ENEMIES[id].color
      ctx.beginPath()
      ctx.arc(sx + 14, barTop + slotH / 2, 7, 0, Math.PI * 2)
      ctx.fill()
      ctx.fillStyle = '#c5cad6'
      ctx.font = '10px system-ui, sans-serif'
      ctx.textAlign = 'left'
      ctx.fillText(`${idx + 1}`, sx + 26, barTop + 6)
      ctx.fillText(troop.name.slice(0, 6), sx + 26, barTop + 18)
      ctx.fillStyle = canAfford ? '#9aa3b5' : '#e74c3c'
      ctx.fillText(`$${cost}`, sx + 26, barTop + 30)
    }
    const listW = VISIBLE_TOWER_SLOTS * SLOT_W + (VISIBLE_TOWER_SLOTS - 1) * SLOT_GAP
    const sendX = listStart + listW + 34
    const canSend =
      !!state.selectedTroop &&
      state.gold >= troopCost(state.selectedTroop, state.mode) &&
      state.playerDispatchCd <= 0
    drawBtn(ctx, sendX, barTop + 2, 72, 40, 'Send', canSend && state.phase === 'playing')
  } else {
    for (let i = 0; i < VISIBLE_TOWER_SLOTS; i++) {
      const idx = state.hudTowerScroll + i
      if (idx >= TOWER_ORDER.length) break
      const id = TOWER_ORDER[idx]
      const def = TOWERS[id]
      const unlocked = isTowerUnlocked(state.unlockedTowers, id)
      const sx = listStart + i * (SLOT_W + SLOT_GAP)
      const selected = unlocked && state.selectedTower === id && state.selectedTowerId == null
      ctx.fillStyle = !unlocked ? '#12151c' : selected ? '#2d3a52' : '#1a1f2e'
      ctx.strokeStyle = !unlocked ? '#2a2e38' : selected ? def.color : '#3a4256'
      ctx.lineWidth = selected ? 2 : 1
      roundRect(ctx, sx, barTop, SLOT_W, slotH, 6)
      ctx.fill()
      ctx.stroke()
      ctx.globalAlpha = unlocked ? 1 : 0.35
      drawTowerIcon(ctx, id, sx + 14, barTop + slotH / 2, 18, def.color, def.accentColor)
      ctx.globalAlpha = 1
      ctx.fillStyle = unlocked ? '#c5cad6' : '#5a6278'
      ctx.font = '10px system-ui, sans-serif'
      ctx.textAlign = 'left'
      ctx.fillText(`${idx + 1}`, sx + 26, barTop + 6)
      ctx.fillText(unlocked ? def.name.slice(0, 6) : 'Locked', sx + 26, barTop + 18)
      ctx.fillStyle = !unlocked ? '#5a6278' : state.gold >= def.cost ? '#9aa3b5' : '#e74c3c'
      ctx.fillText(unlocked ? `$${def.cost}` : '—', sx + 26, barTop + 30)
    }
  }

  if (state.selectedTowerId != null) {
    const tower = state.towers.find((t) => t.id === state.selectedTowerId)
    if (tower) {
      const def = TOWERS[tower.type]
      const stats = towerStats(def, tower.level, tower.upgradePath)
      const btnY = barTop + 2
      const upgradeX = w - pad - 176
      const sellX = w - pad - 86
      const upLabel =
        tower.level >= 3 ? 'MAX' : tower.level === 1 ? `Up $${stats.upgradeCost}` : `Up $${stats.upgradeCost}`
      drawBtn(ctx, upgradeX, btnY, 82, 40, upLabel, tower.level < 3 && state.gold >= stats.upgradeCost)
      const sellAmt = sellValueFor(state, tower.id)
      const sellLabel = isBuildPhase(state) ? `Sell $${sellAmt}*` : `Sell $${sellAmt}`
      drawBtn(ctx, sellX, btnY, 74, 40, sellLabel, true)
      ctx.fillStyle = '#9aa3b5'
      ctx.font = '11px system-ui, sans-serif'
      ctx.textAlign = 'center'
      drawSelectedTowerPanel(ctx, w / 2 - 140, barTop + 48, 280, tower, def, stats.pathLabel)
    }
  }

  if (state.upgradeChoiceTowerId != null) {
    drawUpgradeChoiceModal(ctx, map, state)
  }

  if (state.paused) drawPauseOverlay(ctx, w, top)
  else if (state.phase === 'betweenWaves') drawBetweenWaves(ctx, w, top, state)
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
  if (isVersus(state)) {
    ctx.fillText('PREP', w / 2, top / 2 - 22)
    ctx.fillStyle = isCtf(state) ? '#27ae60' : '#9b59b6'
    ctx.font = 'bold 20px system-ui, sans-serif'
    ctx.fillText(`Bout starts in ${state.waveTimer.toFixed(1)}s`, w / 2, top / 2 + 4)
    ctx.fillStyle = '#9aa3b5'
    ctx.font = '13px system-ui, sans-serif'
    ctx.fillText(
      isCtf(state)
        ? 'Build left · steal their flag · return it home to win'
        : 'Build on your half (left) · switch to Troops to dispatch',
      w / 2,
      top / 2 + 28,
    )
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
): void {
  const pw = 102
  const ph = 22
  ctx.fillStyle = bg
  ctx.strokeStyle = accent + '55'
  roundRect(ctx, x, y, pw, ph, 6)
  ctx.fill()
  ctx.stroke()
  ctx.fillStyle = '#7f8c9a'
  ctx.font = '9px system-ui, sans-serif'
  ctx.textAlign = 'left'
  ctx.textBaseline = 'middle'
  ctx.fillText(label.toUpperCase(), x + 8, y + ph / 2)
  ctx.fillStyle = accent
  ctx.font = 'bold 12px system-ui, sans-serif'
  ctx.textAlign = 'right'
  ctx.fillText(value, x + pw - 8, y + ph / 2)
}

function drawSettingsChip(ctx: CanvasRenderingContext2D, x: number, y: number): void {
  ctx.fillStyle = '#1a2030'
  ctx.strokeStyle = '#3a4558'
  roundRect(ctx, x, y, 28, 18, 5)
  ctx.fill()
  ctx.stroke()
  ctx.fillStyle = '#9aa3b5'
  ctx.font = '10px system-ui, sans-serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText('⚙', x + 14, y + 10)
}

function drawMuteChip(ctx: CanvasRenderingContext2D, x: number, y: number, muted: boolean): void {
  ctx.fillStyle = muted ? '#2a1e1e' : '#1a2428'
  ctx.strokeStyle = muted ? '#6a4040' : '#3a5560'
  roundRect(ctx, x, y, 28, 18, 5)
  ctx.fill()
  ctx.stroke()
  ctx.fillStyle = muted ? '#a07070' : '#5dade2'
  ctx.font = '10px system-ui, sans-serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(muted ? 'M*' : 'M', x + 14, y + 10)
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
  ctx.font = '11px system-ui, sans-serif'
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