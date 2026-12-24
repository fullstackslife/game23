import { afterEach, describe, expect, it } from 'vitest'
import { MAPS } from '../content/maps'
import { MODES } from '../content/modes'
import { TOWERS, formatDps, towerDps, towerPathPreview, towerStats } from '../content/towers'
import { troopPreviewStats } from '../content/troops'
import { towerUnlockRequirement } from '../content/unlocks'
import { towerMatchups } from './damage'
import { updateDuelPrep } from './duel'
import { createInitialState, skipPrep, updateBetweenWaves } from './waves'
import { getSettings, loadSettings, updateSettings } from '../ui/settings'
import { hudInfoCardHitTest } from '../ui/hud'

const yard = MAPS.openYard!
const duelArena = MAPS.duelArena!

afterEach(() => {
  updateSettings({ autoStartWaves: false })
})

describe('player-paced wave start', () => {
  it('defaults to manual start and heatmap off', () => {
    expect(loadSettings().autoStartWaves).toBe(false)
    expect(getSettings().showHeatmap).toBe(false)
  })

  it('Classic BUILD waits until the player starts the wave', () => {
    const state = createInitialState('classic', yard.id, yard)
    state.waveTimer = 0.2
    for (let i = 0; i < 20; i++) updateBetweenWaves(state, MODES.classic, 0.5)
    expect(state.phase).toBe('betweenWaves')
    expect(state.waveActive).toBe(false)
    expect(state.spawnQueue).toHaveLength(0)

    expect(skipPrep(state)).toBe(true)
    expect(state.phase).toBe('playing')
    expect(state.waveActive).toBe(true)
    expect(state.spawnQueue.length).toBeGreaterThan(0)
  })

  it('auto-start counts down only when enabled', () => {
    updateSettings({ autoStartWaves: true })
    const state = createInitialState('classic', yard.id, yard)
    expect(state.waveTimer).toBe(8)
    updateBetweenWaves(state, MODES.classic, 7.5)
    expect(state.phase).toBe('betweenWaves')
    updateBetweenWaves(state, MODES.classic, 0.6)
    expect(state.phase).toBe('playing')
    expect(state.waveActive).toBe(true)
  })

  it('Duel PREP waits for Start Bout, then auto-starts when enabled', () => {
    const manual = createInitialState('duel', duelArena.id, duelArena)
    manual.waveTimer = 0.05
    updateDuelPrep(manual, 1)
    expect(manual.phase).toBe('betweenWaves')
    expect(skipPrep(manual)).toBe(true)
    expect(manual.phase).toBe('playing')

    updateSettings({ autoStartWaves: true })
    const auto = createInitialState('duel', duelArena.id, duelArena)
    auto.waveTimer = 0.05
    updateDuelPrep(auto, 0.2)
    expect(auto.phase).toBe('playing')
  })

  it('pauses the countdown and blocks Start while the upgrade picker is open', () => {
    updateSettings({ autoStartWaves: true })
    const state = createInitialState('classic', yard.id, yard)
    state.waveTimer = 0.05
    state.upgradeChoiceTowerId = 99
    updateBetweenWaves(state, MODES.classic, 1)
    expect(state.phase).toBe('betweenWaves')
    expect(skipPrep(state)).toBe(false)
  })
})

describe('shop info helpers', () => {
  it('tower path preview matches the computed level 2 DPS', () => {
    const preview = towerPathPreview(TOWERS.basic, 'a')
    const s1 = towerStats(TOWERS.basic, 1, null)
    const s2 = towerStats(TOWERS.basic, 2, 'a')
    expect(preview.level2Line).toContain(
      `DPS ${formatDps(towerDps(s1))} → ${formatDps(towerDps(s2))}`,
    )
    expect(preview.level3Line).toMatch(/^Level 3: DPS /)
  })

  it('support path preview shows aura percentages and radius', () => {
    const s2b = towerStats(TOWERS.support, 2, 'b')
    const dmg = Math.round((s2b.buffDamageMul - 1) * 100)
    const rate = Math.round((s2b.buffFireRateMul - 1) * 100)
    const war = towerPathPreview(TOWERS.support, 'a')
    const overclock = towerPathPreview(TOWERS.support, 'b')
    expect(war.level2Line).toContain('+35% dmg')
    expect(overclock.level2Line).toContain(`+${dmg}% dmg/+${rate}% rate`)
    expect(overclock.level3Line).toContain(`R${Math.round(towerStats(TOWERS.support, 3, 'b').buffRadius)}`)
  })

  it('path preview notes cover special effects beyond DPS and range', () => {
    const slow = towerPathPreview(TOWERS.slow, 'a')
    expect(slow.level2Note).toContain('Slow 45% → 38%')
    expect(slow.level2Note).toContain('1.6s → 2.7s')
    const toxin = towerPathPreview(TOWERS.poison, 'a')
    expect(toxin.level2Note).toContain('Poison 4 → 10/s')
    expect(toxin.level2Note).toContain('2.5s → 3.5s')
    expect(towerPathPreview(TOWERS.splash, 'a').level2Note).toContain('Splash 48 → 70')
    expect(towerPathPreview(TOWERS.sniper, 'b').level2Note).toContain('Crit 32% ×2.6')
    expect(towerPathPreview(TOWERS.basic, 'a').level2Note).toBe('')
  })

  it('unlock requirements reflect mode and classic wave cadence', () => {
    expect(towerUnlockRequirement('classic', 'basic')).toBe('Available now')
    expect(towerUnlockRequirement('classic', 'sniper')).toBe('Unlocks after wave 1')
    expect(towerUnlockRequirement('classic', 'flame')).toBe('Unlocks after wave 2')
    expect(towerUnlockRequirement('duel', 'flame')).toBe('Available now')
  })

  it('tower matchups respect targeting and include moderate resists', () => {
    const fire = towerMatchups('fire', 'ground')
    expect(fire.strong).toContain('wagon')
    expect(fire.resisted).toContain('hauler')
    expect(towerMatchups('energy', 'ground').strong).toContain('armored')
    const flak = towerMatchups('flak', 'air')
    expect(flak.strong).toContain('drone')
    expect(flak.resisted).not.toContain('wagon')
  })

  it('pinned info card wins over hover and closes by its own rectangle', () => {
    const state = createInitialState('duel', duelArena.id, duelArena)
    state.hudPinnedInfo = { kind: 'troop', id: 'grunt' }
    state.hudHover = { kind: 'tower', id: 'splash' }
    expect(hudInfoCardHitTest(100, 500, duelArena, state)).toBe(true)
    expect(hudInfoCardHitTest(430, 500, duelArena, state)).toBe(false)
    state.hudPinnedInfo = null
    expect(hudInfoCardHitTest(430, 500, duelArena, state)).toBe(true)
  })

  it('troop preview scales with difficulty and shows armor', () => {
    const normal = troopPreviewStats('grunt', 'duel', 0, 'normal')
    const hard = troopPreviewStats('grunt', 'duel', 0, 'hard')
    expect(hard.hp).toBeGreaterThan(normal.hp)
    expect(hard.speed).toBeGreaterThan(normal.speed)
    expect(troopPreviewStats('armored', 'duel', 0, 'normal').armor).toBeGreaterThan(0)
  })
})
