import type { AbilityId, TowerId } from '../core/types'
import { getSettings, loadSettings } from '../ui/settings'

const MUTE_KEY = 'laneDefenseMute'

let ctx: AudioContext | null = null
let muted = false
loadSettings()

// ——— Background music: quiet procedural slate-brass ambient loop, no asset download. ———
let musicBus: GainNode | null = null
let musicTimer: ReturnType<typeof setInterval> | null = null
let musicStarted = false
let musicStep = 0
let musicNextAt = 0

const MUSIC_STEP_SECONDS = 0.42
const MUSIC_LOOP: (number | null)[] = [
  293.66, null, 440, null, 349.23, null, 329.63, null,
  293.66, null, 261.63, 220, null, 174.61, 196, null,
]
const MUSIC_BASS: (number | null)[] = [146.83, null, null, null, null, null, null, null, 110, null, null, null, null, null, null, null]
const MUSIC_AIR = [587.33, null, null, null, null, 659.25, null, null, null, null, 523.25, null, null, null, null, null]

function musicGainValue(): number {
  return muted ? 0 : getSettings().musicVolume * 0.5
}

function syncMusicGain(): void {
  if (!ctx || !musicBus) return
  try {
    musicBus.gain.setTargetAtTime(Math.max(0.0001, musicGainValue()), ctx.currentTime, 0.08)
  } catch {
    musicBus.gain.value = musicGainValue()
  }
}

/** Call after changing music/sound volume in settings. */
export function syncAudioSettings(): void {
  syncMusicGain()
}

function ensureMusic(): void {
  if (!ctx || musicStarted) return
  try {
    const bus = ctx.createGain()
    bus.gain.value = 0.0001
    bus.connect(ctx.destination)
    musicBus = bus
    musicStarted = true
    musicStep = 0
    musicNextAt = ctx.currentTime + 0.15
    syncMusicGain()

    // Low drone pad (D2 + A2) that carries the loop without drawing attention.
    const pad = ctx.createBiquadFilter()
    pad.type = 'lowpass'
    pad.frequency.value = 420
    const padGain = ctx.createGain()
    padGain.gain.value = 0.045
    pad.connect(padGain)
    padGain.connect(bus)
    for (const [freq, gain] of [
      [73.42, 0.5],
      [110, 0.3],
      [146.83, 0.16],
    ] as const) {
      const osc = ctx.createOscillator()
      osc.type = 'triangle'
      osc.frequency.value = freq
      const g = ctx.createGain()
      g.gain.value = gain
      osc.connect(g)
      g.connect(pad)
      osc.start()
    }

    musicTimer = setInterval(scheduleMusic, 220)
    scheduleMusic()
  } catch {
    musicStarted = false
    musicBus = null
  }
}

function scheduleMusicNote(freq: number, when: number, duration: number, gain: number, type: OscillatorType): void {
  if (!ctx || !musicBus) return
  const t0 = Math.max(when, ctx.currentTime + 0.02)
  const osc = ctx.createOscillator()
  osc.type = type
  osc.frequency.setValueAtTime(freq, t0)
  const g = ctx.createGain()
  g.gain.setValueAtTime(0.0001, t0)
  g.gain.linearRampToValueAtTime(gain, t0 + 0.12)
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + duration)
  osc.connect(g)
  g.connect(musicBus)
  osc.start(t0)
  osc.stop(t0 + duration + 0.05)
}

function scheduleMusic(): void {
  if (!ctx || muted) return
  if (ctx.state === 'suspended') return
  if (musicNextAt < ctx.currentTime - 0.2) musicNextAt = ctx.currentTime + 0.08
  while (musicNextAt < ctx.currentTime + 0.9) {
    const i = musicStep % MUSIC_LOOP.length
    const when = musicNextAt
    const lead = MUSIC_LOOP[i]
    if (lead != null) scheduleMusicNote(lead, when, 1.7, 0.11, 'sine')
    const bass = MUSIC_BASS[i]
    if (bass != null) scheduleMusicNote(bass, when, 1.9, 0.1, 'triangle')
    const air = MUSIC_AIR[i]
    if (air != null) scheduleMusicNote(air, when + 0.04, 1.5, 0.035, 'sine')
    musicNextAt += MUSIC_STEP_SECONDS
    musicStep += 1
  }
}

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
  syncMusicGain()
}

export function toggleAudioMuted(): boolean {
  muted = !muted
  saveMute()
  syncMusicGain()
  return muted
}

export function primeAudio(): void {
  try {
    if (!ctx) ctx = new AudioContext()
    if (ctx.state === 'suspended') void ctx.resume()
    ensureMusic()
  } catch {
    ctx = null
  }
}

/** Stop the music scheduler when the page is hidden; resume cleanly on the next gesture. */
function handleVisibility(): void {
  if (!ctx) return
  if (typeof document !== 'undefined' && document.hidden) {
    if (musicTimer != null) {
      clearInterval(musicTimer)
      musicTimer = null
    }
  } else {
    if (ctx.state === 'suspended') void ctx.resume()
    if (musicStarted && musicTimer == null) {
      musicNextAt = ctx.currentTime + 0.1
      musicTimer = setInterval(scheduleMusic, 220)
      scheduleMusic()
    }
  }
}
if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', handleVisibility)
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

let noiseBuffer: AudioBuffer | null = null

function getNoiseBuffer(ac: AudioContext): AudioBuffer | null {
  if (noiseBuffer && noiseBuffer.sampleRate === ac.sampleRate) return noiseBuffer
  try {
    const length = Math.floor(ac.sampleRate * 0.6)
    const buf = ac.createBuffer(1, length, ac.sampleRate)
    const data = buf.getChannelData(0)
    for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1
    noiseBuffer = buf
    return buf
  } catch {
    return null
  }
}

/** Filtered noise burst for blasts, flames and metallic cracks. */
function playNoise(
  duration: number,
  gain: number,
  filterType: BiquadFilterType,
  freq: number,
  when = 0,
  freqEnd?: number,
  q = 1,
): void {
  if (muted || !ctx) return
  if (ctx.state === 'suspended') void ctx.resume()
  const buf = getNoiseBuffer(ctx)
  if (!buf) return
  const t0 = ctx.currentTime + when
  const src = ctx.createBufferSource()
  src.buffer = buf
  const filter = ctx.createBiquadFilter()
  filter.type = filterType
  filter.frequency.setValueAtTime(freq, t0)
  filter.Q.value = q
  if (freqEnd != null) {
    filter.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), t0 + duration)
  }
  const g = ctx.createGain()
  const amp = Math.max(0.0002, gain * getSettings().soundVolume)
  g.gain.setValueAtTime(0.0001, t0)
  g.gain.exponentialRampToValueAtTime(amp, t0 + 0.006)
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + duration)
  src.connect(filter)
  filter.connect(g)
  g.connect(ctx.destination)
  src.start(t0)
  src.stop(t0 + duration + 0.02)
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
  const vol = getSettings().soundVolume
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

/** Minimum real-time gap between repeats of each weapon's fire sound. */
const SHOT_GAPS: Record<TowerId, number> = {
  basic: 0.055,
  sniper: 0.085,
  splash: 0.11,
  slow: 0.075,
  laser: 0.12,
  poison: 0.085,
  multishot: 0.06,
  support: 0.2,
  flame: 0.11,
  bomb: 0.12,
  flak: 0.07,
}

/** Per-weapon fire sounds: each tower family gets its own pitch, shape and noise texture. */
export function sfxShoot(tower: TowerId): void {
  if (tower === 'support') return
  if (throttled(`shot:${tower}`, SHOT_GAPS[tower])) return
  primeAudio()
  switch (tower) {
    case 'sniper':
      playNoise(0.06, 0.055, 'highpass', 1700, 0, undefined, 0.8)
      playTone(170, 0.09, 'sine', 0.055, 0, 55)
      playTone(940, 0.03, 'square', 0.018, 0, 300)
      break
    case 'splash':
      playTone(122, 0.14, 'sine', 0.065, 0, 46)
      playNoise(0.08, 0.032, 'lowpass', 420, 0.01, 220)
      break
    case 'slow':
      playTone(1180, 0.07, 'sine', 0.03, 0, 820)
      playTone(1680, 0.09, 'sine', 0.022, 0.025, 1240)
      break
    case 'laser':
      playTone(940, 0.06, 'sawtooth', 0.018, 0, 560)
      playTone(1880, 0.04, 'triangle', 0.012, 0, 1120)
      break
    case 'poison':
      playTone(360, 0.07, 'sine', 0.032, 0, 210)
      playTone(540, 0.06, 'triangle', 0.014, 0.035, 330)
      break
    case 'multishot':
      for (let i = 0; i < 3; i++) playTone(520 + i * 70, 0.028, 'square', 0.015, i * 0.032, 300 + i * 40)
      break
    case 'flame':
      playNoise(0.14, 0.038, 'bandpass', 760, 0, 380, 0.7)
      playNoise(0.08, 0.02, 'lowpass', 300, 0.02, 180)
      break
    case 'bomb':
      playTone(88, 0.18, 'sine', 0.085, 0, 36)
      playNoise(0.12, 0.042, 'lowpass', 260, 0, 120)
      break
    case 'flak':
      playNoise(0.05, 0.042, 'bandpass', 1500, 0, 900, 0.9)
      playTone(250, 0.06, 'square', 0.022, 0, 520)
      break
    case 'basic':
    default:
      playTone(640, 0.035, 'square', 0.018, 0, 300)
      playTone(1040, 0.045, 'sine', 0.012, 0.012, 520)
      break
  }
}

export function sfxKill(): void {
  if (throttled('kill', 0.035)) return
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

/** Active DEFEND ability cast: distinct cue per ability. */
export function sfxAbility(id: AbilityId): void {
  primeAudio()
  if (id === 'rally') {
    playTone(392, 0.09, 'triangle', 0.05)
    playTone(523, 0.09, 'triangle', 0.05, 0.07)
    playTone(784, 0.16, 'triangle', 0.045, 0.14)
  } else if (id === 'frost') {
    playTone(1318, 0.14, 'sine', 0.045, 0, 880)
    playTone(988, 0.18, 'sine', 0.04, 0.08, 660)
  } else {
    playTone(120, 0.22, 'sawtooth', 0.065, 0, 42)
    playNoise(0.16, 0.05, 'lowpass', 520, 0.01, 160)
  }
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