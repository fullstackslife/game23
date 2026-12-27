import './style.css'
import { GameLoop } from './core/loop'
import { Input } from './core/input'
import { canvasPixelRatio } from './core/dpr'
import type { Scene, SceneContext, SceneData, SceneId } from './core/types'
import { MAPS } from './content/maps'
import { canvasHeight, canvasWidth } from './ui/hud'
import { compactOverlaySize, isCompactLayout, viewSize } from './ui/layout'
import { initAudio, primeAudio } from './systems/audio'
import { initPortal, portalGameplay, portalScreenReady, wantsDirectGameplay } from './portal/portal'
import { loadSettings } from './ui/settings'
import { MenuScene } from './scenes/MenuScene'
import { GameScene } from './scenes/GameScene'
import { ResultsScene } from './scenes/ResultsScene'

function gameCanvasSize(): { width: number; height: number } {
  let width = 0
  let height = 0
  for (const map of Object.values(MAPS)) {
    width = Math.max(width, canvasWidth(map))
    height = Math.max(height, canvasHeight(map))
  }
  return { width, height }
}

function canvasSizeFor(sceneId: SceneId): { width: number; height: number } {
  if (sceneId === 'menu' || sceneId === 'results') {
    if (isCompactLayout()) return compactOverlaySize()
    // Desktop menu and results fill the viewport edge-to-edge, so 1440x900 uses the whole frame.
    return viewSize()
  }
  return gameCanvasSize()
}

const app = document.querySelector<HTMLDivElement>('#app')!
app.innerHTML = ''
const canvas = document.createElement('canvas')
const initial = canvasSizeFor('menu')
let pixelRatio = canvasPixelRatio()
let renderRatio = pixelRatio
canvas.width = Math.round(initial.width * pixelRatio)
canvas.height = Math.round(initial.height * pixelRatio)
canvas.setAttribute('tabindex', '0')
canvas.setAttribute('aria-label', 'Lane Defense game')
app.appendChild(canvas)

const gameCtx = canvas.getContext('2d')!
gameCtx.imageSmoothingEnabled = true
gameCtx.imageSmoothingQuality = 'high'

const sceneCtx: SceneContext = {
  canvas,
  ctx: gameCtx,
  width: initial.width,
  height: initial.height,
  goto: () => {},
}

let activeSceneId: SceneId = 'menu'

/** Fit the canvas in the viewport, and grow it on large screens so the board is not a small island. */
function displayScale(): number {
  const vv = window.visualViewport
  const viewW = vv?.width ?? window.innerWidth
  const viewH = vv?.height ?? window.innerHeight
  const compact = isCompactLayout()
  const overlay = activeSceneId === 'menu' || activeSceneId === 'results'
  const padX = compact || overlay ? 0 : 24
  const padY = compact || overlay ? 0 : 24
  const maxW = Math.max(240, viewW - padX)
  const maxH = Math.max(240, viewH - padY)
  const raw = Math.min(maxW / sceneCtx.width, maxH / sceneCtx.height)
  return Math.max(0.25, Math.min(raw, 2.2))
}

function fitCanvas(): void {
  const compact = isCompactLayout()
  const scale = displayScale()
  const cssW = Math.floor(sceneCtx.width * scale)
  const cssH = Math.floor(sceneCtx.height * scale)
  canvas.style.width = `${cssW}px`
  canvas.style.height = `${cssH}px`
  app.classList.toggle('compact', compact)
  app.classList.toggle('overlay', activeSceneId === 'menu' || activeSceneId === 'results' ? !compact : false)
}

/**
 * Canvas buffer = logical size * devicePixelRatio. Scenes and Input keep working in
 * logical coordinates: draw() applies a dpr transform and Input maps CSS px to logical px.
 */
function syncCanvasBuffer(sceneId: SceneId = activeSceneId): void {
  const { width, height } = canvasSizeFor(sceneId)
  sceneCtx.width = width
  sceneCtx.height = height
  pixelRatio = canvasPixelRatio()
  // Keep at least the old DPR sharpness, and raise the buffer when the canvas is drawn larger than logical size.
  renderRatio = pixelRatio * Math.max(1, displayScale())
  const bufW = Math.round(width * renderRatio)
  const bufH = Math.round(height * renderRatio)
  if (canvas.width !== bufW || canvas.height !== bufH) {
    canvas.width = bufW
    canvas.height = bufH
    gameCtx.imageSmoothingEnabled = true
    gameCtx.imageSmoothingQuality = 'high'
  }
  input?.setLogicalSize(width, height)
  fitCanvas()
}

let input: Input | null = null
syncCanvasBuffer('menu')
window.addEventListener('resize', () => syncCanvasBuffer())
window.visualViewport?.addEventListener('resize', () => syncCanvasBuffer())
window.visualViewport?.addEventListener('scroll', fitCanvas)

const inputHandler = new Input(canvas)
input = inputHandler
inputHandler.setLogicalSize(sceneCtx.width, sceneCtx.height)

const menuScene = new MenuScene()
const gameScene = new GameScene()
const resultsScene = new ResultsScene()

interface BoundScene extends Scene {
  bind(context: SceneContext): void
}

const scenes: Record<SceneId, BoundScene> = {
  menu: menuScene,
  game: gameScene,
  results: resultsScene,
}

let active: BoundScene = menuScene

function goto(sceneId: SceneId, data?: SceneData): void {
  active.exit()
  activeSceneId = sceneId
  active = scenes[sceneId]
  syncCanvasBuffer(sceneId)
  active.bind(sceneCtx)
  active.enter(data)
  canvas.focus()
}

sceneCtx.goto = goto

loadSettings()
initAudio()
initPortal()

// Canvas text only picks up web fonts that are already requested; kick them off early.
void Promise.all([
  document.fonts?.load('600 16px "IBM Plex Sans"'),
  document.fonts?.load('700 16px "Barlow Condensed"'),
]).catch(() => undefined)

inputHandler.onKeyDown = (key) => {
  primeAudio()
  active.onKeyDown?.(key)
}
inputHandler.onPointerDown = (x, y, b, type) => {
  primeAudio()
  active.onPointerDown?.(x, y, b, type)
}
inputHandler.onPointerMove = (x, y) => active.onPointerMove?.(x, y)
inputHandler.onPointerUp = (x, y, b, type) => active.onPointerUp?.(x, y, b, type)
inputHandler.onPointerCancel = (x, y, b) => active.onPointerCancel?.(x, y, b)
inputHandler.onPointerLeave = () => active.onPointerLeave?.()
inputHandler.onWheel = (dy, x, y) => active.onWheel?.(dy, x, y)

// Portals can request direct-to-gameplay entry so new players skip the menu.
if (wantsDirectGameplay(window.location.search)) {
  goto('game', { mode: 'classic', difficulty: 'normal' })
} else {
  goto('menu')
}

const loop = new GameLoop(
  (dt) => {
    active.update(dt)
    portalGameplay(activeSceneId === 'game' && gameScene.isGameplayActive())
  },
  () => {
    // DPR can change without a window resize (monitor move, browser zoom).
    if (canvasPixelRatio() !== pixelRatio || Math.abs(pixelRatio * Math.max(1, displayScale()) - renderRatio) > 0.01) {
      syncCanvasBuffer()
    }
    gameCtx.setTransform(renderRatio, 0, 0, renderRatio, 0, 0)
    active.draw()
  },
)

loop.start()

// The first screen is on the canvas after this frame; Poki needs this event.
requestAnimationFrame(() => portalScreenReady())

function persistActiveRun(): void {
  if (activeSceneId === 'game') gameScene.persistForLeave()
}

// Save the run when the player leaves or hides the page. Safe to call repeatedly.
window.addEventListener('pagehide', persistActiveRun)
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') persistActiveRun()
})
window.addEventListener('beforeunload', () => {
  persistActiveRun()
  loop.stop()
  inputHandler.dispose()
})
