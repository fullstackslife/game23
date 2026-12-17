import type { ModeConfig, ModeId, WaveDef } from '../core/types'
import { MAP_FOR_MODE } from './maps'

function wave(...spawns: WaveDef['spawns']): WaveDef {
  return { spawns }
}

const classicWaves: WaveDef[] = [
  wave({ enemy: 'grunt', count: 8, interval: 0.7 }),
  wave(
    { enemy: 'grunt', count: 6, interval: 0.55 },
    { enemy: 'fast', count: 4, interval: 0.45, delay: 2 },
    { enemy: 'runner', count: 3, interval: 0.5, delay: 3.5 },
  ),
  wave(
    { enemy: 'swarm', count: 16, interval: 0.25 },
    { enemy: 'flyer', count: 4, interval: 0.5, delay: 1.5 },
    { enemy: 'hauler', count: 2, interval: 0.9, delay: 3 },
  ),
  wave(
    { enemy: 'tank', count: 3, interval: 1.2 },
    { enemy: 'armored', count: 3, interval: 0.9, delay: 0.5 },
    { enemy: 'breacher', count: 1, interval: 1.2, delay: 2 },
    { enemy: 'wagon', count: 2, interval: 1.1, delay: 3.5 },
  ),
  wave(
    { enemy: 'fast', count: 10, interval: 0.35 },
    { enemy: 'healer', count: 2, interval: 1.2, delay: 2 },
    { enemy: 'drone', count: 5, interval: 0.45, delay: 2.5 },
  ),
  wave(
    { enemy: 'splitter', count: 4, interval: 1.0 },
    { enemy: 'grunt', count: 10, interval: 0.45, delay: 1 },
    { enemy: 'hauler', count: 4, interval: 0.8, delay: 2 },
  ),
  wave(
    { enemy: 'tank', count: 4, interval: 1.0 },
    { enemy: 'regenerator', count: 3, interval: 1.1, delay: 2 },
    { enemy: 'swarm', count: 18, interval: 0.18, delay: 3 },
    { enemy: 'wagon', count: 3, interval: 1.0, delay: 4 },
  ),
  wave(
    { enemy: 'boss', count: 1, interval: 1 },
    { enemy: 'armored', count: 6, interval: 0.65, delay: 3 },
    { enemy: 'flyer', count: 6, interval: 0.4, delay: 4 },
    { enemy: 'drone', count: 6, interval: 0.35, delay: 5 },
    { enemy: 'skimmer', count: 2, interval: 1.2, delay: 7 },
  ),
  wave(
    { enemy: 'healer', count: 3, interval: 1 },
    { enemy: 'splitter', count: 5, interval: 0.9 },
    { enemy: 'fast', count: 14, interval: 0.28, delay: 2 },
    { enemy: 'hauler', count: 5, interval: 0.7, delay: 3 },
    { enemy: 'wagon', count: 3, interval: 1.0, delay: 4 },
  ),
  wave(
    { enemy: 'boss', count: 1, interval: 1 },
    { enemy: 'tank', count: 4, interval: 1, delay: 4 },
    { enemy: 'skimmer', count: 4, interval: 0.8, delay: 5 },
    { enemy: 'boss', count: 1, interval: 1, delay: 12 },
  ),
]

function survivalWaveTemplate(n: number): WaveDef {
  const tier = Math.floor(n / 3)
  if (n % 7 === 0) {
    return wave(
      { enemy: 'boss', count: 1, interval: 1 },
      { enemy: 'healer', count: 2 + tier, interval: 1.2, delay: 2 },
      { enemy: 'armored', count: 4 + tier, interval: 0.7, delay: 3 },
      { enemy: 'wagon', count: 2 + Math.floor(tier / 2), interval: 1.0, delay: 4 },
    )
  }
  if (n % 5 === 0) {
    return wave(
      { enemy: 'splitter', count: 3 + tier, interval: 0.9 },
      { enemy: 'swarm', count: 14 + tier * 4, interval: 0.16, delay: 1.5 },
      { enemy: 'flyer', count: 4 + tier, interval: 0.35, delay: 3 },
      { enemy: 'drone', count: 4 + tier * 2, interval: 0.32, delay: 3.5 },
      { enemy: 'skimmer', count: 1 + Math.floor(tier / 2), interval: 1.0, delay: 5 },
    )
  }
  if (n % 4 === 0) {
    return wave(
      { enemy: 'hauler', count: 3 + tier, interval: 0.75 },
      { enemy: 'wagon', count: 2 + tier, interval: 1.0, delay: 1.5 },
      { enemy: 'grunt', count: 8 + tier * 2, interval: 0.4, delay: 2 },
    )
  }
  if (n % 3 === 0) {
    return wave(
      { enemy: 'tank', count: 2 + tier, interval: 1.0 },
      { enemy: 'regenerator', count: 2 + tier, interval: 1, delay: 1 },
      { enemy: 'grunt', count: 10 + tier * 2, interval: 0.42, delay: 2 },
    )
  }
  if (n % 2 === 0) {
    return wave(
      { enemy: 'fast', count: 8 + tier * 2, interval: 0.35 },
      { enemy: 'runner', count: 4 + tier, interval: 0.42, delay: 1.5 },
      { enemy: 'healer', count: 1 + tier, interval: 1.3, delay: 2 },
      { enemy: 'swarm', count: 12 + tier * 3, interval: 0.2, delay: 1.5 },
    )
  }
  const spawns: WaveDef['spawns'] = [
    { enemy: 'grunt', count: 10 + tier * 2, interval: 0.5 },
    { enemy: 'armored', count: 2 + tier, interval: 0.85, delay: 3 },
  ]
  if (tier >= 2) {
    spawns.push({ enemy: 'breacher', count: 1 + Math.floor(tier / 3), interval: 1.1, delay: 4 })
  }
  if (tier >= 3) {
    spawns.push({ enemy: 'drone', count: 3 + tier, interval: 0.4, delay: 2.5 })
  }
  return wave(...spawns)
}

const bossRushWaves: WaveDef[] = [
  wave({ enemy: 'boss', count: 1, interval: 1 }),
  wave({ enemy: 'grunt', count: 8, interval: 0.35 }, { enemy: 'boss', count: 1, interval: 1, delay: 4 }),
  wave(
    { enemy: 'boss', count: 1, interval: 1 },
    { enemy: 'runner', count: 6, interval: 0.32, delay: 2 },
    { enemy: 'flyer', count: 6, interval: 0.28, delay: 2 },
    { enemy: 'drone', count: 6, interval: 0.3, delay: 3 },
  ),
  wave(
    { enemy: 'armored', count: 6, interval: 0.7 },
    { enemy: 'healer', count: 2, interval: 1.1, delay: 2 },
    { enemy: 'wagon', count: 3, interval: 1.0, delay: 3 },
    { enemy: 'boss', count: 1, interval: 1, delay: 5 },
  ),
  wave({ enemy: 'boss', count: 2, interval: 4 }, { enemy: 'hauler', count: 6, interval: 0.6, delay: 2 }),
  wave(
    { enemy: 'splitter', count: 5, interval: 0.8 },
    { enemy: 'skimmer', count: 3, interval: 0.9, delay: 2 },
    { enemy: 'boss', count: 1, interval: 1, delay: 3 },
    { enemy: 'boss', count: 1, interval: 1, delay: 10 },
  ),
  wave(
    { enemy: 'breacher', count: 2, interval: 1.1 },
    { enemy: 'regenerator', count: 4, interval: 0.9, delay: 1 },
    { enemy: 'tank', count: 5, interval: 0.7, delay: 1 },
    { enemy: 'wagon', count: 4, interval: 0.9, delay: 3 },
    { enemy: 'boss', count: 2, interval: 5, delay: 6 },
  ),
  wave(
    { enemy: 'boss', count: 3, interval: 3 },
    { enemy: 'skimmer', count: 5, interval: 0.7, delay: 2 },
    { enemy: 'drone', count: 8, interval: 0.28, delay: 1 },
  ),
]

export const MODES: Record<ModeId, ModeConfig> = {
  classic: {
    id: 'classic',
    name: 'Classic',
    description: '10 waves. Learn maze bonuses — lengthen the path between fights.',
    mapId: MAP_FOR_MODE.classic,
    startingGold: 300,
    startingLives: 20,
    waves: classicWaves,
    winOnClearWaves: true,
  },
  survival: {
    id: 'survival',
    name: 'Survival',
    description: 'Endless waves — maze gold bonus scales as you survive.',
    mapId: MAP_FOR_MODE.survival,
    startingGold: 265,
    startingLives: 15,
    waves: Array.from({ length: 50 }, (_, i) => survivalWaveTemplate(i + 1)),
    endless: true,
  },
  bossRush: {
    id: 'bossRush',
    name: 'Boss Rush',
    description: 'Long BUILD phases; bosses pay a fat maze bonus chunk.',
    mapId: MAP_FOR_MODE.bossRush,
    startingGold: 340,
    startingLives: 12,
    waves: bossRushWaves,
    winOnClearWaves: true,
  },
  duel: {
    id: 'duel',
    name: 'Duel',
    description: 'Mirrored maze vs AI — build, dispatch ground & air, smash their base.',
    mapId: MAP_FOR_MODE.duel,
    startingGold: 280,
    startingLives: 20,
    waves: [],
  },
  ctf: {
    id: 'ctf',
    name: 'Capture the Flag',
    description: 'Steal their flag with tougher troops — first to 3 captures wins.',
    mapId: MAP_FOR_MODE.ctf,
    startingGold: 320,
    startingLives: 1,
    waves: [],
  },
}

export const MODE_ORDER: ModeId[] = ['classic', 'survival', 'bossRush', 'duel', 'ctf']

export function getWave(mode: ModeConfig, waveIndex: number): WaveDef | null {
  if (mode.endless) {
    return survivalWaveTemplate(waveIndex + 1)
  }
  return mode.waves[waveIndex] ?? null
}
