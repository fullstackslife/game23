import { getSettings, loadSettings } from '../ui/settings'

const MUTE_KEY = 'laneDefenseMute'

let ctx: AudioContext | null = null
let muted = false
loadSettings()

function loadMute(): boolean {
  try {
    return localStorage.getItem(MUTE_KEY) === '1'
  } catch {
    return false
  }
}

function saveMute(): void {
  try {
    localStorage.setItem(MUTE_KEY, muted ? '1' : '0')
  } catch {
    /* ignore */
  }
}

export function initAudio(): void {
  muted = loadMute()
}

export function isAudioMuted(): boolean {
  return muted
}

export function setAudioMuted(value: boolean): void {
  muted = value
  saveMute()
}

export function toggleAudioMuted(): boolean {
  muted = !muted
  saveMute()
  return muted
}

export function primeAudio(): void {
  try {
    if (!ctx) ctx = new AudioContext()
    if (ctx.state === 'suspended') void ctx.resume()
  } catch {
    ctx = null
  }
}

function playTone(
  freq: number,
  duration: number,
  type: OscillatorType = 'square',
  gain = 0.06,
  when = 0,
  glideTo?: number,
): void {
  if (muted || !ctx) return
  if (ctx.state === 'suspended') void ctx.resume()
  const t0 = ctx.currentTime + when
  const osc = ctx.createOscillator()
  const g = ctx.createGain()
  osc.type = type
  osc.frequency.setValueAtTime(freq, t0)
  if (glideTo != null) osc.frequency.exponentialRampToValueAtTime(Math.max(20, glideTo), t0 + duration)
  const vol = getSettings().masterVolume
  const amp = gain * vol
  g.gain.setValueAtTime(0, t0)
  g.gain.linearRampToValueAtTime(amp, t0 + 0.008)
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + duration)
  osc.connect(g)
  g.connect(ctx.destination)
  osc.start(t0)
  osc.stop(t0 + duration + 0.02)
}

export function sfxPlace(): void {
  primeAudio()
  playTone(520, 0.06, 'sine', 0.05)
  playTone(780, 0.08, 'sine', 0.04, 0.03)
}

export function sfxShoot(): void {
  primeAudio()
  playTone(180 + Math.random() * 40, 0.04, 'square', 0.025)
}

export function sfxKill(): void {
  primeAudio()
  playTone(280, 0.05, 'triangle', 0.035)
  playTone(420, 0.07, 'triangle', 0.025, 0.02)
}

export function sfxWaveStart(): void {
  primeAudio()
  playTone(330, 0.1, 'sawtooth', 0.045)
  playTone(440, 0.12, 'sawtooth', 0.04, 0.08)
  playTone(554, 0.14, 'sawtooth', 0.035, 0.16)
}

export function sfxWin(): void {
  primeAudio()
  ;[523, 659, 784, 1047].forEach((f, i) => playTone(f, 0.22, 'sine', 0.05, i * 0.1))
}

export function sfxLose(): void {
  primeAudio()
  playTone(220, 0.25, 'sawtooth', 0.05)
  playTone(165, 0.35, 'sawtooth', 0.045, 0.12)
}

export function sfxSell(): void {
  primeAudio()
  playTone(400, 0.06, 'triangle', 0.03)
  playTone(260, 0.1, 'triangle', 0.025, 0.04)
}

export function sfxLowLives(): void {
  primeAudio()
  playTone(160, 0.12, 'sawtooth', 0.04)
  playTone(120, 0.18, 'sawtooth', 0.035, 0.08)
}

export function sfxAchievement(): void {
  primeAudio()
  ;[660, 880, 990].forEach((f, i) => playTone(f, 0.12, 'sine', 0.045, i * 0.07))
}

export function sfxUndo(): void {
  primeAudio()
  playTone(360, 0.05, 'triangle', 0.03)
  playTone(300, 0.08, 'triangle', 0.025, 0.03)
}

const lastPlayed = new Map<string, number>()

/** Drops repeats inside `minGap` seconds so mass events (leaks, dispatch spam) don't stack into noise. */
function throttled(key: string, minGap: number): boolean {
  const now = typeof performance !== 'undefined' ? performance.now() / 1000 : Date.now() / 1000
  const last = lastPlayed.get(key) ?? -Infinity
  if (now - last < minGap) return true
  lastPlayed.set(key, now)
  return false
}

/** Level-up shimmer; level 3 adds a top note. */
export function sfxUpgrade(level: number): void {
  primeAudio()
  playTone(440, 0.07, 'sine', 0.04)
  playTone(587, 0.08, 'sine', 0.04, 0.05)
  playTone(740, 0.12, 'sine', 0.035, 0.1)
  if (level >= 3) playTone(988, 0.16, 'sine', 0.035, 0.16)
}

export function sfxDispatch(): void {
  if (throttled('dispatch', 0.08)) return
  primeAudio()
  playTone(260, 0.07, 'square', 0.03, 0, 390)
  playTone(520, 0.05, 'triangle', 0.025, 0.05)
}

/** Creep reached your base — low thud with a falling tail. */
export function sfxLeak(lives = 1): void {
  if (throttled('leak', 0.12)) return
  primeAudio()
  const heavy = lives >= 2
  playTone(heavy ? 140 : 180, heavy ? 0.22 : 0.16, 'sawtooth', heavy ? 0.05 : 0.04, 0, heavy ? 55 : 80)
  playTone(90, 0.18, 'sine', 0.05, 0.02, 50)
}

/** Your troop hit the enemy base (Duel). */
export function sfxBaseHit(): void {
  if (throttled('baseHit', 0.12)) return
  primeAudio()
  playTone(330, 0.06, 'square', 0.03)
  playTone(494, 0.09, 'triangle', 0.03, 0.04)
}

export function sfxFlagGrab(): void {
  primeAudio()
  playTone(523, 0.07, 'triangle', 0.045)
  playTone(784, 0.1, 'triangle', 0.04, 0.06)
  playTone(1047, 0.12, 'sine', 0.03, 0.12)
}

export function sfxFlagStolen(): void {
  primeAudio()
  playTone(440, 0.1, 'sawtooth', 0.04, 0, 330)
  playTone(440, 0.1, 'sawtooth', 0.04, 0.14, 330)
}

export function sfxFlagReturn(): void {
  primeAudio()
  playTone(660, 0.06, 'sine', 0.035)
  playTone(523, 0.1, 'sine', 0.035, 0.05)
}

export function sfxFlagScore(): void {
  primeAudio()
  ;[523, 659, 784, 1047, 1319].forEach((f, i) => playTone(f, 0.16, 'triangle', 0.045, i * 0.07))
}

export function sfxFlagConceded(): void {
  primeAudio()
  playTone(392, 0.14, 'sawtooth', 0.045)
  playTone(311, 0.16, 'sawtooth', 0.04, 0.1)
  playTone(233, 0.26, 'sawtooth', 0.04, 0.2)
}