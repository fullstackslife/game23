import type { AbilityId, TowerId } from '../core/types'
import { getSettings, loadSettings } from '../ui/settings'

const MUTE_KEY = 'laneDefenseMute'

let ctx: AudioContext | null = null
let muted = false
let sdkMuted = false
let adMuted = false
loadSettings()

/** True when the player mute, the portal SDK mute, or an ad break blocks sound. */
function audioBlocked(): boolean {
  return muted || sdkMuted || adMuted
}

// --- Background music: quiet procedural slate-brass ambient loop, no asset download. ---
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
  return audioBlocked() ? 0 : getSettings().musicVolume * 0.5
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
  syncSfxGain()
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
  if (!ctx || audioBlocked()) return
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

// --- Sound effects: vendored sound-kit MP3 files (see public/sounds/LICENSE.md). ---

/** Sound files shipped from fullstackslife/sound-kit (tower_defense + ui groups). */
export const SOUND_FILES = {
  shot: 'tower_defense/shot.mp3',
  cannon: 'tower_defense/cannon.mp3',
  laser: 'tower_defense/laser.mp3',
  flame: 'tower_defense/flame.mp3',
  explosion: 'tower_defense/explosion.mp3',
  hit: 'tower_defense/hit.mp3',
  leak: 'tower_defense/leak.mp3',
  wave_start: 'tower_defense/wave_start.mp3',
  wave_clear: 'tower_defense/wave_clear.mp3',
  victory: 'tower_defense/victory.mp3',
  defeat: 'tower_defense/defeat.mp3',
  click: 'ui/click.mp3',
  confirm: 'ui/confirm.mp3',
  back: 'ui/back.mp3',
} as const

export type SoundId = keyof typeof SOUND_FILES
export const SOUND_IDS = Object.keys(SOUND_FILES) as SoundId[]

let sfxBus: GainNode | null = null
const rawBuffers = new Map<SoundId, ArrayBuffer>()
const decodedBuffers = new Map<SoundId, AudioBuffer>()
const decodingIds = new Set<SoundId>()
const failedIds = new Set<SoundId>()
/** First cue per sample while it is decoding, played as soon as the buffer is ready. */
const pendingCues = new Map<SoundId, Partial<SampleStyle>>()
let preloadPromise: Promise<void> | null = null

function sfxGainValue(): number {
  return audioBlocked() ? 0 : getSettings().soundVolume
}

function syncSfxGain(): void {
  if (!ctx || !sfxBus) return
  try {
    sfxBus.gain.setTargetAtTime(Math.max(0.0001, sfxGainValue()), ctx.currentTime, 0.03)
  } catch {
    sfxBus.gain.value = sfxGainValue()
  }
}

function ensureSfxBus(): void {
  if (!ctx || sfxBus) return
  try {
    const bus = ctx.createGain()
    bus.gain.value = sfxGainValue()
    bus.connect(ctx.destination)
    sfxBus = bus
  } catch {
    sfxBus = null
  }
}

function soundUrl(file: string): string {
  const base = typeof document !== 'undefined' ? document.baseURI : 'http://localhost/'
  try {
    return new URL(`sounds/${file}`, base).toString()
  } catch {
    return `sounds/${file}`
  }
}

/** Decode a fetched file once the AudioContext exists; failures are remembered and ignored. */
function startDecode(id: SoundId, raw: ArrayBuffer): void {
  if (!ctx) {
    rawBuffers.set(id, raw)
    return
  }
  if (decodedBuffers.has(id) || decodingIds.has(id) || failedIds.has(id)) return
  decodingIds.add(id)
  try {
    void ctx
      .decodeAudioData(raw)
      .then((buffer) => {
        decodingIds.delete(id)
        decodedBuffers.set(id, buffer)
        const pending = pendingCues.get(id)
        if (pending) {
          pendingCues.delete(id)
          playSample(id, pending)
        }
      })
      .catch(() => {
        decodingIds.delete(id)
        failedIds.add(id)
        pendingCues.delete(id)
      })
  } catch {
    decodingIds.delete(id)
    failedIds.add(id)
    pendingCues.delete(id)
  }
}

function decodePending(): void {
  if (!ctx || rawBuffers.size === 0) return
  for (const [id, raw] of [...rawBuffers]) {
    rawBuffers.delete(id)
    startDecode(id, raw)
  }
}

/**
 * Fetch the 14 sound files in the background without blocking the menu.
 * Blocked storage, CSP, offline or missing files only mark that sound unavailable.
 */
function preloadSounds(): void {
  if (preloadPromise) return
  if (typeof fetch !== 'function' || typeof document === 'undefined') return
  preloadPromise = Promise.all(
    SOUND_IDS.map(async (id) => {
      if (decodedBuffers.has(id) || rawBuffers.has(id) || decodingIds.has(id) || failedIds.has(id)) return
      try {
        const response = await fetch(soundUrl(SOUND_FILES[id]))
        if (!response.ok) throw new Error(`sound ${id}: HTTP ${response.status}`)
        const raw = await response.arrayBuffer()
        if (raw.byteLength < 32) throw new Error(`sound ${id}: empty file`)
        startDecode(id, raw)
      } catch {
        failedIds.add(id)
        pendingCues.delete(id)
      }
    }),
  ).then(() => undefined)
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
  preloadSounds()
}

export function isAudioMuted(): boolean {
  return audioBlocked()
}

export function setAudioMuted(value: boolean): void {
  muted = value
  saveMute()
  syncMusicGain()
  syncSfxGain()
}

export function toggleAudioMuted(): boolean {
  muted = !muted
  saveMute()
  syncMusicGain()
  syncSfxGain()
  return audioBlocked()
}

/** Portal SDK mute setting. Takes priority over the in-game mute toggle. */
export function setSdkAudioMuted(value: boolean): void {
  if (sdkMuted === value) return
  sdkMuted = value
  syncMusicGain()
  syncSfxGain()
}

/** Mute while a portal video ad or commercial break plays. */
export function setAdAudioMuted(value: boolean): void {
  if (adMuted === value) return
  adMuted = value
  syncMusicGain()
  syncSfxGain()
}

export function primeAudio(): void {
  try {
    if (!ctx) ctx = new AudioContext()
    ensureSfxBus()
    if (ctx.state === 'suspended') void ctx.resume().catch(() => undefined)
    ensureMusic()
    preloadSounds()
    decodePending()
    syncSfxGain()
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
    if (ctx.state === 'suspended') void ctx.resume().catch(() => undefined)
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

interface SampleStyle {
  /** Relative gain before the shared sound slider and mute bus. */
  gain: number
  /** Playback-rate multiplier (pitch and speed). */
  rate?: number
  /** Fade the one-shot out after this many seconds so long samples do not overlap. */
  maxDuration?: number
  /** Fade-out time for truncated one-shots. */
  fade?: number
  /** Minimum gap between repeats of the same cue. */
  gap: number
  /** Separate throttle lanes for cues that share a sample file (defaults to the sample id). */
  throttleKey?: string
  /** Important cues may replace the oldest active voice when the voice cap is reached. */
  priority?: boolean
}

/**
 * Short one-shots are faded out early so rapid fire stays clean. Waves, victory,
 * defeat, and UI cues keep their natural tail; leak, wave_clear, and level-up
 * cues use a longer fade cap. Missing or blocked audio is a no-op.
 */
const SAMPLE_STYLES: Record<SoundId, SampleStyle> = {
  shot: { gain: 0.42, maxDuration: 0.24, fade: 0.07, gap: 0.11 },
  cannon: { gain: 0.55, maxDuration: 0.5, fade: 0.12, gap: 0.26 },
  laser: { gain: 0.38, maxDuration: 0.26, fade: 0.07, gap: 0.16 },
  flame: { gain: 0.4, maxDuration: 0.4, fade: 0.12, gap: 0.22 },
  explosion: { gain: 0.34, maxDuration: 0.6, fade: 0.16, gap: 0.11 },
  hit: { gain: 0.22, maxDuration: 0.16, fade: 0.05, gap: 0.055 },
  leak: { gain: 0.72, maxDuration: 1.0, fade: 0.2, gap: 0.22, priority: true },
  wave_start: { gain: 0.62, gap: 0.4, priority: true },
  wave_clear: { gain: 0.62, maxDuration: 0.9, fade: 0.2, gap: 0.4, priority: true },
  victory: { gain: 0.78, gap: 0.5, priority: true },
  defeat: { gain: 0.78, gap: 0.5, priority: true },
  click: { gain: 0.38, maxDuration: 0.16, fade: 0.05, gap: 0.035, priority: true },
  confirm: { gain: 0.46, maxDuration: 0.45, fade: 0.12, gap: 0.06, priority: true },
  back: { gain: 0.42, maxDuration: 0.32, fade: 0.1, gap: 0.06, priority: true },
}

const MAX_VOICES = 8
const activeVoices = new Set<AudioBufferSourceNode>()

function playSample(id: SoundId, overrides: Partial<SampleStyle> = {}): void {
  if (audioBlocked() || !ctx) return
  const style = { ...SAMPLE_STYLES[id], ...overrides }
  const buffer = decodedBuffers.get(id)
  if (!buffer) {
    // A cue fired on the first gesture can arrive while its buffer is decoding.
    // Keep one cue per sample and play it as soon as the decode finishes.
    if ((rawBuffers.has(id) || decodingIds.has(id)) && !pendingCues.has(id)) {
      pendingCues.set(id, { ...overrides })
    }
    return
  }
  if (style.gap > 0 && throttled(`sfx:${style.throttleKey ?? id}`, style.gap)) return
  if (ctx.state === 'suspended') void ctx.resume().catch(() => undefined)

  if (activeVoices.size >= MAX_VOICES) {
    if (!style.priority) return
    const oldest = activeVoices.values().next().value
    if (oldest) {
      activeVoices.delete(oldest)
      try {
        oldest.stop()
      } catch {
        /* already ended */
      }
    }
  }

  try {
    const source = ctx.createBufferSource()
    source.buffer = buffer
    const rate = Math.max(0.25, style.rate ?? 1)
    source.playbackRate.value = rate
    const gainNode = ctx.createGain()
    const level = Math.max(0.0001, style.gain)
    const natural = buffer.duration / rate
    const planned = style.maxDuration != null ? Math.min(style.maxDuration, natural) : natural
    const fade = Math.min(style.fade ?? 0.06, planned * 0.45)
    const t0 = ctx.currentTime + 0.004
    gainNode.gain.setValueAtTime(level, t0)
    if (style.maxDuration != null && planned < natural - 0.01) {
      gainNode.gain.setValueAtTime(level, t0 + Math.max(0, planned - fade))
      gainNode.gain.linearRampToValueAtTime(0.0001, t0 + planned)
    }
    source.connect(gainNode)
    gainNode.connect(sfxBus ?? ctx.destination)
    activeVoices.add(source)
    source.onended = () => {
      activeVoices.delete(source)
      try {
        source.disconnect()
      } catch {
        /* ignore */
      }
      try {
        gainNode.disconnect()
      } catch {
        /* ignore */
      }
    }
    source.start(t0)
    source.stop(t0 + planned + 0.03)
  } catch {
    /* audio blocked or context closed: gameplay continues silently */
  }
}

// --- Sound-kit backed game cues ---

export function sfxClick(): void {
  playSample('click')
}

export function sfxConfirm(): void {
  playSample('confirm')
}

export function sfxBack(): void {
  playSample('back')
}

export function sfxPlace(): void {
  playSample('confirm', { gain: 0.36, rate: 1.05, throttleKey: 'place' })
}

/** Per-weapon fire sounds: shot / cannon / laser / flame from the sound kit. */
export function sfxShoot(tower: TowerId): void {
  switch (tower) {
    case 'support':
      return
    case 'laser':
      playSample('laser')
      return
    case 'flame':
      playSample('flame')
      return
    case 'splash':
      playSample('cannon', { rate: 0.95, throttleKey: 'shoot:splash' })
      return
    case 'bomb':
      playSample('cannon', { rate: 0.84, gain: 0.62, maxDuration: 0.6, throttleKey: 'shoot:bomb' })
      return
    case 'sniper':
      playSample('shot', { rate: 0.82, gain: 0.48, maxDuration: 0.3, gap: 0.16, throttleKey: 'shoot:sniper' })
      return
    case 'multishot':
      playSample('shot', { rate: 1.08, maxDuration: 0.18, throttleKey: 'shoot:multishot' })
      return
    case 'slow':
      playSample('shot', { rate: 1.28, gain: 0.28, maxDuration: 0.18, gap: 0.15, throttleKey: 'shoot:slow' })
      return
    case 'poison':
      playSample('shot', { rate: 0.9, gain: 0.34, maxDuration: 0.2, gap: 0.13, throttleKey: 'shoot:poison' })
      return
    case 'flak':
      playSample('shot', { rate: 1.18, maxDuration: 0.16, gap: 0.1, throttleKey: 'shoot:flak' })
      return
    case 'basic':
    default:
      playSample('shot', { throttleKey: 'shoot:basic' })
  }
}

/** A projectile lands on an enemy, tower or the enemy base. */
export function sfxHit(): void {
  playSample('hit')
}

/** Enemy or tower destroyed. */
export function sfxKill(): void {
  playSample('explosion')
}

export function sfxWaveStart(): void {
  playSample('wave_start')
}

export function sfxWaveClear(): void {
  playSample('wave_clear')
}

export function sfxWin(): void {
  playSample('victory')
}

export function sfxLose(): void {
  playSample('defeat')
}

export function sfxSell(): void {
  playSample('back', { gain: 0.3, rate: 1.1, maxDuration: 0.22, throttleKey: 'sell' })
}

export function sfxLowLives(): void {
  playSample('leak', { gain: 0.5, rate: 0.8, gap: 1.5, throttleKey: 'lowLives' })
}

export function sfxAchievement(): void {
  playSample('confirm', { gain: 0.55, rate: 1.18, maxDuration: 0.8, fade: 0.25, gap: 0.2, throttleKey: 'achievement' })
}

export function sfxUndo(): void {
  playSample('back', { gain: 0.3, rate: 0.95, maxDuration: 0.22, throttleKey: 'undo' })
}

/** Level-up confirm; level 3 adds a higher pitch. */
export function sfxUpgrade(level: number): void {
  playSample('confirm', {
    gain: 0.4,
    rate: 1 + level * 0.04,
    maxDuration: level >= 3 ? 0.7 : 0.5,
    fade: 0.18,
    gap: 0.08,
    throttleKey: 'upgrade',
  })
}

export function sfxDispatch(): void {
  playSample('confirm', {
    gain: 0.34,
    rate: 0.92,
    maxDuration: 0.28,
    fade: 0.08,
    gap: 0.1,
    throttleKey: 'dispatch',
  })
}

/** Creep reached a base - the leak cue is heavier for multi-life leaks. */
export function sfxLeak(lives = 1): void {
  const heavy = lives >= 2
  playSample('leak', { gain: heavy ? 0.85 : 0.68, rate: heavy ? 0.9 : 1 })
}

/** A troop hit the enemy base (Duel). */
export function sfxBaseHit(): void {
  playSample('hit', { gain: 0.4, rate: 0.8, maxDuration: 0.28, gap: 0.12, throttleKey: 'baseHit' })
}

export function sfxFlagGrab(): void {
  playSample('confirm', { gain: 0.4, rate: 1.15, maxDuration: 0.4, fade: 0.14, throttleKey: 'flagGrab' })
}

export function sfxFlagStolen(): void {
  playSample('back', { gain: 0.4, rate: 0.85, maxDuration: 0.35, fade: 0.12, throttleKey: 'flagStolen' })
}

export function sfxFlagReturn(): void {
  playSample('confirm', { gain: 0.38, rate: 1.05, maxDuration: 0.36, fade: 0.12, throttleKey: 'flagReturn' })
}

/** Active DEFEND ability cast: distinct cue per ability. */
export function sfxAbility(id: AbilityId): void {
  if (id === 'rally') {
    playSample('confirm', {
      gain: 0.45,
      rate: 1.2,
      maxDuration: 0.5,
      fade: 0.16,
      gap: 0.12,
      throttleKey: 'ability:rally',
    })
  } else if (id === 'frost') {
    playSample('back', {
      gain: 0.45,
      rate: 1.3,
      maxDuration: 0.45,
      fade: 0.14,
      gap: 0.12,
      throttleKey: 'ability:frost',
    })
  } else {
    playSample('cannon', {
      gain: 0.72,
      rate: 0.8,
      maxDuration: 0.9,
      fade: 0.22,
      gap: 0.2,
      priority: true,
      throttleKey: 'ability:strike',
    })
  }
}

export function sfxFlagScore(): void {
  playSample('confirm', {
    gain: 0.55,
    rate: 1.22,
    maxDuration: 0.8,
    fade: 0.25,
    gap: 0.2,
    throttleKey: 'flagScore',
  })
}

export function sfxFlagConceded(): void {
  playSample('back', { gain: 0.5, rate: 0.8, maxDuration: 0.5, fade: 0.15, gap: 0.2, throttleKey: 'flagConceded' })
}
