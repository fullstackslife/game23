import { afterEach, describe, expect, it } from 'vitest'
import { loadSettings, updateSettings } from './settings'

class MemoryStorage {
  private data = new Map<string, string>()
  getItem(key: string): string | null {
    return this.data.get(key) ?? null
  }
  setItem(key: string, value: string): void {
    this.data.set(key, value)
  }
  removeItem(key: string): void {
    this.data.delete(key)
  }
  clear(): void {
    this.data.clear()
  }
}

const original = globalThis.localStorage

function useStorage(): MemoryStorage {
  const store = new MemoryStorage()
  Object.defineProperty(globalThis, 'localStorage', { value: store, configurable: true })
  return store
}

afterEach(() => {
  if (original === undefined) {
    Reflect.deleteProperty(globalThis, 'localStorage')
  } else {
    Object.defineProperty(globalThis, 'localStorage', { value: original, configurable: true })
  }
})

describe('audio settings', () => {
  it('starts with separate music and sound defaults', () => {
    useStorage()
    const s = loadSettings()
    expect(s.musicVolume).toBe(0.4)
    expect(s.soundVolume).toBe(0.7)
    expect(s.autoStartWaves).toBe(false)
  })

  it('carries an old single masterVolume save into soundVolume', () => {
    const store = useStorage()
    store.setItem('game23-settings-v1', JSON.stringify({ masterVolume: 0.3, autoStartWaves: true, particleDensity: 'low' }))
    const s = loadSettings()
    expect(s.soundVolume).toBe(0.3)
    expect(s.musicVolume).toBe(0.4)
    expect(s.autoStartWaves).toBe(true)
    expect(s.particleDensity).toBe('low')
  })

  it('clamps both volumes to 0–1 and persists them independently', () => {
    const store = useStorage()
    loadSettings()
    updateSettings({ musicVolume: 1.8, soundVolume: -0.4 })
    const saved = JSON.parse(store.getItem('game23-settings-v1')!) as { musicVolume: number; soundVolume: number }
    expect(saved.musicVolume).toBe(1)
    expect(saved.soundVolume).toBe(0)
    updateSettings({ musicVolume: 0.2 })
    expect(loadSettings().musicVolume).toBe(0.2)
    expect(loadSettings().soundVolume).toBe(0)
  })
})
