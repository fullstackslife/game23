import type { EnemyDef, EnemyId, ModeId } from '../core/types'

export const ENEMIES: Record<EnemyId, EnemyDef> = {
  grunt: {
    id: 'grunt',
    name: 'Grunt',
    hp: 40,
    speed: 55,
    gold: 14,
    radius: 10,
    color: '#e74c3c',
  },
  fast: {
    id: 'fast',
    name: 'Fast',
    hp: 22,
    speed: 105,
    gold: 17,
    radius: 8,
    color: '#f1c40f',
  },
  tank: {
    id: 'tank',
    name: 'Tank',
    hp: 180,
    speed: 32,
    gold: 38,
    radius: 14,
    color: '#7f8c8d',
  },
  swarm: {
    id: 'swarm',
    name: 'Swarm',
    hp: 14,
    speed: 80,
    gold: 8,
    radius: 7,
    color: '#e91e63',
  },
  boss: {
    id: 'boss',
    name: 'Boss',
    hp: 900,
    speed: 28,
    gold: 210,
    radius: 22,
    color: '#c0392b',
    isBoss: true,
  },
  healer: {
    id: 'healer',
    name: 'Healer',
    hp: 55,
    speed: 48,
    gold: 25,
    radius: 11,
    color: '#2ecc71',
    traits: { healRadius: 90, healAmount: 6, healInterval: 1.1 },
  },
  armored: {
    id: 'armored',
    name: 'Armored',
    hp: 70,
    speed: 42,
    gold: 28,
    radius: 12,
    color: '#95a5a6',
    traits: { armor: 45 },
  },
  flyer: {
    id: 'flyer',
    name: 'Flyer',
    hp: 35,
    speed: 88,
    gold: 20,
    radius: 9,
    color: '#9b59b6',
    traits: { flying: true, slowResist: 0.55 },
  },
  splitter: {
    id: 'splitter',
    name: 'Splitter',
    hp: 65,
    speed: 50,
    gold: 32,
    radius: 13,
    color: '#e67e22',
    traits: { splitInto: 'swarm', splitCount: 4 },
  },
  regenerator: {
    id: 'regenerator',
    name: 'Regen',
    hp: 95,
    speed: 38,
    gold: 35,
    radius: 12,
    color: '#1abc9c',
    traits: { regenPerSec: 7 },
  },
  runner: {
    id: 'runner',
    name: 'Runner',
    hp: 28,
    speed: 72,
    gold: 19,
    radius: 9,
    color: '#f39c12',
    traits: { runner: true },
  },
  breacher: {
    id: 'breacher',
    name: 'Breacher',
    hp: 240,
    speed: 26,
    gold: 44,
    radius: 15,
    color: '#5d6d7e',
    traits: { breacher: true, slowResist: 0.25, armor: 20 },
  },
}

export function scaledEnemy(
  base: EnemyDef,
  wave: number,
  mode: ModeId,
  endless = false,
  difficultyMul: { hpMul: number; goldMul: number; speedMul: number } = {
    hpMul: 1,
    goldMul: 1,
    speedMul: 1,
  },
): EnemyDef {
  const t = endless ? wave : Math.max(0, wave - 1)
  let hpMul = 1 + t * 0.18
  let goldMul = 1 + t * 0.08
  let speedMul = 1 + Math.min(0.35, t * 0.02)
  let countHint = 1

  if (mode === 'survival') {
    hpMul = 1 + t * 0.22
    speedMul = 1 + Math.min(0.45, t * 0.025)
    countHint = 1 + Math.floor(t * 0.04)
  }
  if (mode === 'bossRush' && base.isBoss) {
    hpMul = 1 + t * 0.28
    goldMul = 1 + t * 0.1
  }

  void countHint
  return {
    ...base,
    hp: Math.floor(base.hp * hpMul * difficultyMul.hpMul),
    gold: Math.floor(base.gold * goldMul * difficultyMul.goldMul),
    speed: base.speed * speedMul * difficultyMul.speedMul,
  }
}

export function waveCountScale(mode: ModeId, wave: number, count: number): number {
  if (mode === 'survival') {
    return count + Math.floor(wave * 0.15)
  }
  return count
}