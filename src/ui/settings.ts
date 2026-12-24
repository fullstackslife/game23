export type ParticleDensity = 'off' | 'low' | 'high'
export type PathStyle = 'default' | 'colorblind'

export interface GameSettings {
  masterVolume: number
  /** When off (default), BUILD/PREP waits for the player to start the wave. */
  autoStartWaves: boolean
  particleDensity: ParticleDensity
  pathStyle: PathStyle
  showHeatmap: boolean
}

const KEY = 'game23-settings-v1'

const DEFAULTS: GameSettings = {
  masterVolume: 0.7,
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
    const parsed = JSON.parse(raw) as Partial<GameSettings>
    settings = {
      masterVolume: clamp01(parsed.masterVolume ?? DEFAULTS.masterVolume),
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
    masterVolume: clamp01(patch.masterVolume ?? settings.masterVolume),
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
