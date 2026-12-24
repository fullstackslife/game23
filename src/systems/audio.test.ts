import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

class FakeParam {
  value = 0
  setValueAtTime = vi.fn()
  linearRampToValueAtTime = vi.fn()
  exponentialRampToValueAtTime = vi.fn()
  setTargetAtTime = vi.fn()
}

class FakeNode {
  connect = vi.fn()
  disconnect = vi.fn()
}

class FakeGain extends FakeNode {
  gain = new FakeParam()
}

class FakeOscillator extends FakeNode {
  type = 'sine'
  frequency = new FakeParam()
  start = vi.fn()
  stop = vi.fn()
}

class FakeFilter extends FakeNode {
  type = 'lowpass'
  frequency = new FakeParam()
}

class FakeSource extends FakeNode {
  buffer: AudioBuffer | null = null
  playbackRate = new FakeParam()
  onended: (() => void) | null = null
  start = vi.fn()
  stop = vi.fn()
}

let decodeCalls = 0
const sources: FakeSource[] = []

class FakeAudioContext {
  currentTime = 0
  state = 'running'
  destination = new FakeNode()
  createGain(): FakeGain {
    return new FakeGain()
  }
  createOscillator(): FakeOscillator {
    return new FakeOscillator()
  }
  createBiquadFilter(): FakeFilter {
    return new FakeFilter()
  }
  createBufferSource(): FakeSource {
    const source = new FakeSource()
    sources.push(source)
    return source
  }
  decodeAudioData = vi.fn(async () => {
    decodeCalls += 1
    return { duration: 1.5 } as AudioBuffer
  })
  resume = vi.fn(async () => undefined)
}

type Listener = () => void

interface FakeDocument {
  baseURI: string
  hidden: boolean
  addEventListener: (type: string, cb: Listener) => void
}

const originalFetch = globalThis.fetch
const originalDocument = (globalThis as { document?: unknown }).document
const originalAudioContext = (globalThis as { AudioContext?: unknown }).AudioContext

let fakeDocument: FakeDocument
let listeners: Record<string, Listener>

function installDocument(): void {
  listeners = {}
  fakeDocument = {
    baseURI: 'https://portal.example/game23/',
    hidden: false,
    addEventListener: (type, cb) => {
      listeners[type] = cb
    },
  }
  Object.defineProperty(globalThis, 'document', { value: fakeDocument as unknown as Document, configurable: true })
}

function installAudioContext(): void {
  Object.defineProperty(globalThis, 'AudioContext', { value: FakeAudioContext, configurable: true })
}

function installFetch(handler: (url: string) => Promise<Response>): ReturnType<typeof vi.fn> {
  const fetchMock = vi.fn(async (input: RequestInfo | URL) => handler(String(input)))
  Object.defineProperty(globalThis, 'fetch', { value: fetchMock, configurable: true })
  return fetchMock
}

function okResponse(): Response {
  return {
    ok: true,
    status: 200,
    arrayBuffer: async () => new Uint8Array(128).buffer,
  } as unknown as Response
}

function missingResponse(): Response {
  return {
    ok: false,
    status: 404,
    arrayBuffer: async () => new ArrayBuffer(0),
  } as unknown as Response
}

async function settleAudio(): Promise<void> {
  for (let i = 0; i < 20; i++) await Promise.resolve()
  await new Promise((resolve) => setTimeout(resolve, 0))
  for (let i = 0; i < 20; i++) await Promise.resolve()
}

function fireAllSfx(audio: typeof import('./audio')): void {
  for (const tower of ['basic', 'splash', 'laser', 'flame'] as const) audio.sfxShoot(tower)
  audio.sfxKill()
  audio.sfxHit()
  audio.sfxLeak(1)
  audio.sfxWaveStart()
  audio.sfxWaveClear()
  audio.sfxWin()
  audio.sfxLose()
  audio.sfxClick()
  audio.sfxConfirm()
  audio.sfxBack()
}

async function loadDecodedAudio(): Promise<typeof import('./audio')> {
  installDocument()
  installAudioContext()
  const fetchMock = installFetch(async () => okResponse())
  const audio = await import('./audio')
  audio.initAudio()
  await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(14))
  await settleAudio()
  audio.primeAudio()
  await settleAudio()
  return audio
}

beforeEach(() => {
  vi.resetModules()
  decodeCalls = 0
  sources.length = 0
})

afterEach(() => {
  listeners?.visibilitychange?.()
  if (originalFetch === undefined) Reflect.deleteProperty(globalThis, 'fetch')
  else Object.defineProperty(globalThis, 'fetch', { value: originalFetch, configurable: true })
  if (originalDocument === undefined) Reflect.deleteProperty(globalThis, 'document')
  else Object.defineProperty(globalThis, 'document', { value: originalDocument, configurable: true })
  if (originalAudioContext === undefined) Reflect.deleteProperty(globalThis, 'AudioContext')
  else Object.defineProperty(globalThis, 'AudioContext', { value: originalAudioContext, configurable: true })
})

describe('sound kit audio', () => {
  it('maps all 14 requested kit sounds to local relative files', async () => {
    const audio = await import('./audio')
    expect(audio.SOUND_IDS).toHaveLength(14)
    expect([...audio.SOUND_IDS].sort()).toEqual([
      'back',
      'cannon',
      'click',
      'confirm',
      'defeat',
      'explosion',
      'flame',
      'hit',
      'laser',
      'leak',
      'shot',
      'victory',
      'wave_clear',
      'wave_start',
    ])
    for (const path of Object.values(audio.SOUND_FILES)) {
      expect(path.endsWith('.mp3')).toBe(true)
      expect(path.startsWith('/')).toBe(false)
    }
  })

  it('preloads and decodes all files, plays every cue, and silences SFX when muted', async () => {
    installDocument()
    installAudioContext()
    const fetchMock = installFetch(async () => okResponse())
    const audio = await import('./audio')

    audio.initAudio()
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(14))
    await settleAudio()
    const urls = fetchMock.mock.calls.map((call) => String(call[0]))
    expect(urls.every((url) => url.startsWith('https://portal.example/game23/sounds/'))).toBe(true)
    expect(urls.some((url) => url.endsWith('/sounds/tower_defense/wave_clear.mp3'))).toBe(true)
    expect(urls.some((url) => url.endsWith('/sounds/ui/click.mp3'))).toBe(true)

    audio.primeAudio()
    await settleAudio()
    expect(decodeCalls).toBe(14)

    audio.setAudioMuted(true)
    fireAllSfx(audio)
    expect(sources).toHaveLength(0)

    audio.setAudioMuted(false)
    fireAllSfx(audio)
    expect(sources).toHaveLength(14)
    expect(sources.every((source) => source.start.mock.calls.length === 1)).toBe(true)
  })

  it('keeps running when sound files are missing or blocked', async () => {
    installDocument()
    installAudioContext()
    let call = 0
    installFetch(async () => {
      call += 1
      if (call % 3 === 0) throw new Error('blocked by client')
      return missingResponse()
    })
    const audio = await import('./audio')

    audio.initAudio()
    await settleAudio()
    audio.primeAudio()
    await settleAudio()

    expect(decodeCalls).toBe(0)
    expect(() => fireAllSfx(audio)).not.toThrow()
    expect(sources).toHaveLength(0)
  })

  it('plays a cue that arrives while its sample is still decoding', async () => {
    installDocument()
    installAudioContext()
    const fetchMock = installFetch(async () => okResponse())
    const audio = await import('./audio')

    audio.initAudio()
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(14))
    await settleAudio()
    expect(decodeCalls).toBe(0)

    audio.primeAudio()
    audio.sfxConfirm()
    expect(sources).toHaveLength(0)
    await settleAudio()
    expect(decodeCalls).toBe(14)
    expect(sources).toHaveLength(1)
  })

  it('keeps special cues from throttling the shared sample cues', async () => {
    const audio = await loadDecodedAudio()

    audio.sfxLowLives()
    audio.sfxLeak(1)
    expect(sources).toHaveLength(2)

    audio.sfxAbility('strike')
    audio.sfxShoot('splash')
    expect(sources).toHaveLength(4)

    audio.sfxFlagScore()
    audio.sfxConfirm()
    audio.sfxClick()
    expect(sources).toHaveLength(7)

    // Normal repeat throttling for the same cue still applies.
    audio.sfxLeak(1)
    expect(sources).toHaveLength(7)
  })

  it('does not throw when Web Audio is unavailable', async () => {
    installDocument()
    Reflect.deleteProperty(globalThis, 'AudioContext')
    const fetchMock = installFetch(async () => okResponse())
    const audio = await import('./audio')

    audio.initAudio()
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(14))
    await settleAudio()

    expect(() => {
      audio.primeAudio()
      fireAllSfx(audio)
      audio.toggleAudioMuted()
      audio.syncAudioSettings()
    }).not.toThrow()
    expect(sources).toHaveLength(0)
  })
})
