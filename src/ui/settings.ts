export type ParticleDensity = 'off' | 'low' | 'high'
export type PathStyle = 'default' | 'colorblind'

export interface GameSettings {
  /** Background music loop volume, 0–1. */
  musicVolume: number
  /** Gameplay sound effect volume, 0–1. */
  soundVolume: number
  /** When off (default), BUILD/PREP waits for the player to start the wave. */
  autoStartWaves: boolean
  particleDensity: ParticleDensity
  pathStyle: PathStyle
  showHeatmap: boolean
}

const KEY = 'game23-settings-v1'

const DEFAULTS: GameSettings = {
  musicVolume: 0.4,
  soundVolume: 0.7,
  autoStartWaves: false,
  particleDensity: 'high',
  pathStyle: 'default',
  showHeatmap: false,
}

let settings: GameSettings = { ...DEFAULTS }

export function loadSettings(): GameSettings {
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return { ...settings }
    const parsed = JSON.parse(raw) as Partial<GameSettings> & { masterVolume?: number }
    // Older saves stored one masterVolume: carry it over to gameplay sound.
    const legacySound = parsed.masterVolume
    settings = {
      musicVolume: clamp01(parsed.musicVolume ?? DEFAULTS.musicVolume),
      soundVolume: clamp01(parsed.soundVolume ?? legacySound ?? DEFAULTS.soundVolume),
      autoStartWaves: parsed.autoStartWaves ?? DEFAULTS.autoStartWaves,
      particleDensity: parsed.particleDensity ?? DEFAULTS.particleDensity,
      pathStyle: parsed.pathStyle ?? DEFAULTS.pathStyle,
      showHeatmap: parsed.showHeatmap ?? DEFAULTS.showHeatmap,
    }
  } catch {
    settings = { ...DEFAULTS }
  }
  return { ...settings }
}

export function getSettings(): GameSettings {
  return settings
}

export function updateSettings(patch: Partial<GameSettings>): GameSettings {
  settings = {
    ...settings,
    ...patch,
    musicVolume: clamp01(patch.musicVolume ?? settings.musicVolume),
    soundVolume: clamp01(patch.soundVolume ?? settings.soundVolume),
  }
  try {
    localStorage.setItem(KEY, JSON.stringify(settings))
  } catch {
    /* ignore */
  }
  return { ...settings }
}

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v))
}
