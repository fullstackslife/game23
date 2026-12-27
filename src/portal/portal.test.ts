import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

interface FakeScript {
  async?: boolean
  src?: string
  onload?: (() => void) | null
  onerror?: (() => void) | null
}

interface FakeWindow {
  location: { search: string; hostname: string }
  PokiSDK?: unknown
  CrazyGames?: unknown
}

const originalWindow = (globalThis as { window?: unknown }).window
const originalDocument = (globalThis as { document?: unknown }).document

let appended: FakeScript[] = []
let scriptOutcome: 'load' | 'error' = 'load'
let fakeWindow: FakeWindow

function installEnv(search: string, hostname: string, outcome: 'load' | 'error' = 'load'): void {
  appended = []
  scriptOutcome = outcome
  fakeWindow = { location: { search, hostname } }
  const fakeDocument = {
    baseURI: 'https://portal.example/game23/',
    hidden: false,
    addEventListener: () => undefined,
    createElement: () => ({} as FakeScript),
    head: {
      appendChild: (script: FakeScript) => {
        appended.push(script)
        queueMicrotask(() => {
          if (scriptOutcome === 'load') script.onload?.()
          else script.onerror?.()
        })
      },
    },
  }
  Object.defineProperty(globalThis, 'window', { value: fakeWindow, configurable: true })
  Object.defineProperty(globalThis, 'document', { value: fakeDocument, configurable: true })
}

async function flush(): Promise<void> {
  for (let i = 0; i < 10; i++) await Promise.resolve()
  await new Promise((resolve) => setTimeout(resolve, 0))
  for (let i = 0; i < 10; i++) await Promise.resolve()
}

function makePoki() {
  return {
    init: vi.fn(async (): Promise<void> => undefined),
    gameLoadingFinished: vi.fn(),
    gameplayStart: vi.fn(),
    gameplayStop: vi.fn(),
    commercialBreak: vi.fn((): Promise<void> => Promise.resolve()),
  }
}

function makeCrazy() {
  const listeners: ((settings: { muteAudio?: boolean }) => void)[] = []
  const callbacks: {
    adStarted?: () => void
    adFinished?: () => void
    adError?: (error: unknown) => void
  } = {}
  const sdk = {
    init: vi.fn(async () => undefined),
    environment: 'crazygames',
    game: {
      settings: { muteAudio: true },
      addSettingsChangeListener: vi.fn((listener: (settings: { muteAudio?: boolean }) => void) => {
        listeners.push(listener)
      }),
      gameplayStart: vi.fn(),
      gameplayStop: vi.fn(),
    },
    ad: {
      requestAd: vi.fn(
        (
          _type: 'midgame' | 'rewarded',
          handlers: {
            adStarted: () => void
            adFinished: () => void
            adError: (error: unknown) => void
          },
        ) => {
          callbacks.adStarted = handlers.adStarted
          callbacks.adFinished = handlers.adFinished
          callbacks.adError = handlers.adError
        },
      ),
    },
  }
  return { sdk, listeners, callbacks }
}

beforeEach(() => {
  vi.resetModules()
})

afterEach(() => {
  if (originalWindow === undefined) Reflect.deleteProperty(globalThis, 'window')
  else Object.defineProperty(globalThis, 'window', { value: originalWindow, configurable: true })
  if (originalDocument === undefined) Reflect.deleteProperty(globalThis, 'document')
  else Object.defineProperty(globalThis, 'document', { value: originalDocument, configurable: true })
})

describe('portal detection', () => {
  it('detects portal hosts and query overrides', async () => {
    const portal = await import('./portal')
    expect(portal.detectPortal('', 'crazygames.com')).toBe('crazygames')
    expect(portal.detectPortal('', 'games.crazygames.com')).toBe('crazygames')
    expect(portal.detectPortal('?isCrazyGames=true', 'example.com')).toBe('crazygames')
    expect(portal.detectPortal('?useLocalSdk=true', 'localhost')).toBe('crazygames')
    expect(portal.detectPortal('', 'games.poki.com')).toBe('poki')
    expect(portal.detectPortal('', 'games.poki-gdn.com')).toBe('poki')
    expect(portal.detectPortal('?poki_url=https://poki.com/', 'example.com')).toBe('poki')
    expect(portal.detectPortal('?portal=poki', 'example.com')).toBe('poki')
    expect(portal.detectPortal('?portal=crazygames&portal=poki', 'example.com')).toBe('crazygames')
    expect(portal.detectPortal('?portal=none', 'games.poki.com')).toBeNull()
    expect(portal.detectPortal('', 'fullstackslife.github.io')).toBeNull()
  })

  it('reads the direct-to-gameplay flag', async () => {
    const portal = await import('./portal')
    expect(portal.wantsDirectGameplay('?direct=1')).toBe(true)
    expect(portal.wantsDirectGameplay('?directToGameplay=true')).toBe(true)
    expect(portal.wantsDirectGameplay('?autostart=yes')).toBe(true)
    expect(portal.wantsDirectGameplay('?portal=poki')).toBe(false)
    expect(portal.wantsDirectGameplay('')).toBe(false)
  })
})

describe('portal SDK behavior', () => {
  it('runs Poki init, loading, gameplay events and commercialBreak', async () => {
    installEnv('?portal=poki', 'localhost')
    const poki = makePoki()
    let resolveBreak: (() => void) | null = null
    poki.commercialBreak.mockImplementation(
      () =>
        new Promise<void>((resolve) => {
          resolveBreak = resolve
        }),
    )
    fakeWindow.PokiSDK = poki
    const portal = await import('./portal')
    const audio = await import('../systems/audio')

    expect(portal.initPortal()).toBe('poki')
    await flush()
    expect(appended).toHaveLength(1)
    expect(appended[0]!.src).toBe(portal.POKI_SDK_URL)
    expect(poki.init).toHaveBeenCalledTimes(1)

    portal.portalScreenReady()
    portal.portalScreenReady()
    expect(poki.gameLoadingFinished).toHaveBeenCalledTimes(1)

    portal.portalGameplay(true)
    portal.portalGameplay(true)
    expect(poki.gameplayStart).toHaveBeenCalledTimes(1)

    portal.portalGameplay(false)
    portal.portalGameplay(false)
    expect(poki.gameplayStop).toHaveBeenCalledTimes(1)

    portal.portalGameplay(true)
    expect(poki.gameplayStart).toHaveBeenCalledTimes(2)
    const breakPromise = portal.portalAdBreak()
    expect(poki.commercialBreak).toHaveBeenCalledTimes(1)
    expect(poki.gameplayStop).toHaveBeenCalledTimes(2)
    expect(audio.isAudioMuted()).toBe(true)
    // No SDK events are allowed during the break.
    portal.portalGameplay(false)
    portal.portalGameplay(true)
    expect(poki.gameplayStart).toHaveBeenCalledTimes(2)
    expect(poki.gameplayStop).toHaveBeenCalledTimes(2)
    resolveBreak!()
    await breakPromise
    await flush()
    expect(audio.isAudioMuted()).toBe(false)
    expect(poki.gameplayStart).toHaveBeenCalledTimes(3)
  })

  it('runs CrazyGames init, SDK mute, gameplay events and ad mute state', async () => {
    installEnv('?portal=crazygames', 'localhost')
    const crazy = makeCrazy()
    fakeWindow.CrazyGames = { SDK: crazy.sdk }
    const portal = await import('./portal')
    const audio = await import('../systems/audio')

    expect(portal.initPortal()).toBe('crazygames')
    await flush()
    expect(appended).toHaveLength(1)
    expect(appended[0]!.src).toBe(portal.CRAZYGAMES_SDK_URL)
    expect(crazy.sdk.init).toHaveBeenCalledTimes(1)
    expect(audio.isAudioMuted()).toBe(true)

    crazy.listeners[0]!({ muteAudio: false })
    expect(audio.isAudioMuted()).toBe(false)
    crazy.listeners[0]!({ muteAudio: true })
    expect(audio.isAudioMuted()).toBe(true)
    crazy.listeners[0]!({ muteAudio: false })

    portal.portalGameplay(true)
    portal.portalGameplay(true)
    expect(crazy.sdk.game.gameplayStart).toHaveBeenCalledTimes(1)
    portal.portalGameplay(false)
    expect(crazy.sdk.game.gameplayStop).toHaveBeenCalledTimes(1)

    const breakPromise = portal.portalAdBreak()
    expect(crazy.sdk.ad.requestAd).toHaveBeenCalledTimes(1)
    expect(crazy.sdk.ad.requestAd.mock.calls[0]![0]).toBe('midgame')
    expect(audio.isAudioMuted()).toBe(false)
    crazy.callbacks.adStarted!()
    expect(audio.isAudioMuted()).toBe(true)
    crazy.callbacks.adFinished!()
    await breakPromise
    expect(audio.isAudioMuted()).toBe(false)
  })

  it('stays clean when the SDK script is blocked or absent', async () => {
    installEnv('?portal=poki', 'localhost', 'error')
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    const portal = await import('./portal')
    const audio = await import('../systems/audio')

    expect(portal.initPortal()).toBe('poki')
    await flush()
    expect(appended).toHaveLength(1)
    expect(() => {
      portal.portalScreenReady()
      portal.portalGameplay(true)
      portal.portalGameplay(false)
    }).not.toThrow()
    await expect(portal.portalAdBreak()).resolves.toBeUndefined()
    expect(audio.isAudioMuted()).toBe(false)
    expect(errorSpy).not.toHaveBeenCalled()
    expect(warnSpy).not.toHaveBeenCalled()
    errorSpy.mockRestore()
    warnSpy.mockRestore()
  })

  it('makes no external requests on local play, GitHub Pages or a plain iframe', async () => {
    installEnv('', 'fullstackslife.github.io', 'error')
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const portal = await import('./portal')

    expect(portal.initPortal()).toBeNull()
    await flush()
    expect(appended).toHaveLength(0)
    portal.portalScreenReady()
    portal.portalGameplay(true)
    await expect(portal.portalAdBreak()).resolves.toBeUndefined()
    expect(errorSpy).not.toHaveBeenCalled()
    errorSpy.mockRestore()
  })

  it('does not load an SDK when a portal host has no SDK global', async () => {
    installEnv('?portal=crazygames', 'localhost')
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const portal = await import('./portal')

    expect(portal.initPortal()).toBe('crazygames')
    await flush()
    expect(appended).toHaveLength(1)
    expect(() => {
      portal.portalGameplay(true)
      portal.portalGameplay(false)
    }).not.toThrow()
    await expect(portal.portalAdBreak()).resolves.toBeUndefined()
    expect(errorSpy).not.toHaveBeenCalled()
    errorSpy.mockRestore()
  })
})
