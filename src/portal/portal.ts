import { setAdAudioMuted, setSdkAudioMuted } from '../systems/audio'

export type PortalId = 'crazygames' | 'poki'

export const CRAZYGAMES_SDK_URL = 'https://sdk.crazygames.com/crazygames-sdk-v3.js'
export const POKI_SDK_URL = 'https://game-cdn.poki.com/scripts/v2/poki-sdk.js'

interface CrazyGamesSettings {
  muteAudio?: boolean
  disableChat?: boolean
}

interface CrazyGamesSdk {
  init: () => Promise<void>
  environment?: string
  game?: {
    gameplayStart?: () => void
    gameplayStop?: () => void
    loadingStart?: () => void
    loadingStop?: () => void
    settings?: CrazyGamesSettings
    addSettingsChangeListener?: (listener: (settings: CrazyGamesSettings) => void) => void
  }
  ad?: {
    requestAd?: (
      type: 'midgame' | 'rewarded',
      callbacks: { adStarted: () => void; adFinished: () => void; adError: (error: unknown) => void },
    ) => void
  }
}

interface PokiSdk {
  init: () => Promise<void>
  gameLoadingFinished: () => void
  gameplayStart: () => void
  gameplayStop: () => void
  commercialBreak: () => Promise<void>
}

/**
 * Pick the portal SDK only when the game is running on a portal host or an
 * explicit portal query parameter is present. Local play, GitHub Pages and a
 * plain iframe get no portal and make no external requests.
 */
export function detectPortal(search: string, hostname: string): PortalId | null {
  const params = new URLSearchParams(search)
  const explicit = (params.get('portal') ?? '').trim().toLowerCase()
  if (explicit === 'crazygames' || explicit === 'poki') return explicit
  if (explicit === 'none' || explicit === 'off') return null

  const host = hostname.toLowerCase()
  if (host === 'crazygames.com' || host.endsWith('.crazygames.com')) return 'crazygames'
  if (params.get('isCrazyGames') === 'true' || params.get('useLocalSdk') === 'true') {
    return 'crazygames'
  }
  if (host === 'poki.com' || host.endsWith('.poki.com') || host.endsWith('.poki-gdn.com')) {
    return 'poki'
  }
  if (params.has('poki_url')) return 'poki'
  return null
}

/** Direct-to-gameplay entry for portals that ask the game to skip the menu. */
export function wantsDirectGameplay(search: string): boolean {
  const params = new URLSearchParams(search)
  for (const key of ['direct', 'directToGameplay', 'autostart']) {
    const value = (params.get(key) ?? '').toLowerCase()
    if (value === '1' || value === 'true' || value === 'yes') return true
  }
  return false
}

let portal: PortalId | null = null
let screenReady = false
let desiredGameplay = false
let reportedGameplay = false
let adActive = false
let adBreak: Promise<void> | null = null
let crazySdk: CrazyGamesSdk | null = null
let pokiSdk: PokiSdk | null = null
let pokiLoadingReported = false

function safeCall(fn: () => void): void {
  try {
    fn()
  } catch {
    /* SDK blocked or unavailable: keep the game running */
  }
}

function loadScript(src: string): Promise<boolean> {
  if (typeof document === 'undefined') return Promise.resolve(false)
  return new Promise((resolve) => {
    try {
      const script = document.createElement('script')
      script.async = true
      script.src = src
      script.onload = () => resolve(true)
      script.onerror = () => resolve(false)
      document.head.appendChild(script)
    } catch {
      resolve(false)
    }
  })
}

async function initCrazyGames(): Promise<void> {
  const sdk = (window as unknown as { CrazyGames?: { SDK?: CrazyGamesSdk } }).CrazyGames?.SDK
  if (!sdk || typeof sdk.init !== 'function') return
  try {
    await sdk.init()
  } catch {
    return
  }
  if (sdk.environment === 'disabled') return
  crazySdk = sdk
  const listener = (settings?: CrazyGamesSettings) => setSdkAudioMuted(settings?.muteAudio === true)
  try {
    listener(sdk.game?.settings)
    sdk.game?.addSettingsChangeListener?.(listener)
  } catch {
    /* settings unavailable: keep playing */
  }
  syncGameplay()
}

async function initPoki(): Promise<void> {
  const sdk = (window as unknown as { PokiSDK?: PokiSdk }).PokiSDK
  if (!sdk || typeof sdk.init !== 'function') return
  try {
    await sdk.init()
  } catch {
    /* Ad blockers can reject init. Poki asks the game to load anyway. */
  }
  pokiSdk = sdk
  if (screenReady) reportPokiLoadingFinished()
  syncGameplay()
}

function reportPokiLoadingFinished(): void {
  if (!pokiSdk || pokiLoadingReported) return
  pokiLoadingReported = true
  safeCall(() => pokiSdk?.gameLoadingFinished())
}

function callGameplayStart(): boolean {
  if (pokiSdk) {
    safeCall(() => pokiSdk?.gameplayStart())
    return true
  }
  if (crazySdk) {
    safeCall(() => crazySdk?.game?.gameplayStart?.())
    return true
  }
  return false
}

function callGameplayStop(): void {
  if (pokiSdk) safeCall(() => pokiSdk?.gameplayStop())
  else if (crazySdk) safeCall(() => crazySdk?.game?.gameplayStop?.())
}

function syncGameplay(): void {
  if (adActive) return
  if (desiredGameplay && !reportedGameplay) {
    if (callGameplayStart()) reportedGameplay = true
  } else if (!desiredGameplay && reportedGameplay) {
    callGameplayStop()
    reportedGameplay = false
  }
}

function requestCrazyGamesAd(sdk: CrazyGamesSdk): Promise<void> {
  return new Promise((resolve) => {
    let settled = false
    const finish = () => {
      if (settled) return
      settled = true
      setAdAudioMuted(false)
      resolve()
    }
    const request = sdk.ad?.requestAd
    if (typeof request !== 'function') {
      resolve()
      return
    }
    try {
      request.call(sdk.ad, 'midgame', {
        adStarted: () => setAdAudioMuted(true),
        adFinished: finish,
        adError: finish,
      })
    } catch {
      finish()
    }
  })
}

async function runAdBreak(): Promise<void> {
  adActive = true
  if (reportedGameplay) {
    callGameplayStop()
    reportedGameplay = false
  }
  try {
    if (pokiSdk) {
      setAdAudioMuted(true)
      try {
        await pokiSdk.commercialBreak()
      } catch {
        /* No ad was shown or the SDK is blocked */
      }
      setAdAudioMuted(false)
    } else if (crazySdk) {
      await requestCrazyGamesAd(crazySdk)
    }
  } finally {
    adActive = false
    syncGameplay()
  }
}

/** Detect the portal and load its SDK. Safe to call with no SDK available. */
export function initPortal(): PortalId | null {
  if (typeof window === 'undefined') return null
  portal = detectPortal(window.location.search, window.location.hostname)
  if (!portal) return null
  const id = portal
  void loadScript(id === 'crazygames' ? CRAZYGAMES_SDK_URL : POKI_SDK_URL).then((loaded) => {
    if (!loaded) return
    return id === 'crazygames' ? initCrazyGames() : initPoki()
  }).catch(() => undefined)
  return id
}

/** First screen is drawn and ready for the player. */
export function portalScreenReady(): void {
  screenReady = true
  reportPokiLoadingFinished()
}

/** Tell the portal SDK whether real gameplay is active right now. */
export function portalGameplay(active: boolean): void {
  desiredGameplay = active
  syncGameplay()
}

/**
 * Natural break before heading back into gameplay: pauses reporting, mutes the
 * game for the ad, and resolves when the break ends. No-op with no SDK.
 */
export function portalAdBreak(): Promise<void> {
  if (adBreak) return adBreak
  if (!pokiSdk && !crazySdk) return Promise.resolve()
  const run = runAdBreak().finally(() => {
    adBreak = null
  })
  adBreak = run
  return run
}
