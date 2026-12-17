import './style.css'
import { GameLoop } from './core/loop'
import { Input } from './core/input'
import type { Scene, SceneContext, SceneData, SceneId } from './core/types'
import { MAPS } from './content/maps'
import { canvasHeight, canvasWidth } from './ui/hud'
import { compactOverlaySize, isCompactLayout } from './ui/layout'
import { initAudio, primeAudio } from './systems/audio'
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
  if (isCompactLayout() && (sceneId === 'menu' || sceneId === 'results')) {
    return compactOverlaySize()
  }
  return gameCanvasSize()
}

const app = document.querySelector<HTMLDivElement>('#app')!
app.innerHTML = ''
const canvas = document.createElement('canvas')
const initial = canvasSizeFor('menu')
canvas.width = initial.width
canvas.height = initial.height
canvas.setAttribute('tabindex', '0')
canvas.setAttribute('aria-label', 'Lane Defense game')
app.appendChild(canvas)

const sceneCtx: SceneContext = {
  canvas,
  ctx: canvas.getContext('2d')!,
  width: initial.width,
  height: initial.height,
  goto: () => {},
}

let activeSceneId: SceneId = 'menu'

function fitCanvas(): void {
  const vv = window.visualViewport
  const viewW = vv?.width ?? window.innerWidth
  const viewH = vv?.height ?? window.innerHeight
  const compact = isCompactLayout()
  const padX = compact ? 0 : 24
  const padY = compact ? 0 : 24
  const maxW = Math.max(240, viewW - padX)
  const maxH = Math.max(240, viewH - padY)
  const scale = Math.min(1, maxW / sceneCtx.width, maxH / sceneCtx.height)
  const cssW = Math.floor(sceneCtx.width * scale)
  const cssH = Math.floor(sceneCtx.height * scale)
  canvas.style.width = `${cssW}px`
  canvas.style.height = `${cssH}px`
  app.classList.toggle('compact', compact)
}

function syncCanvasBuffer(sceneId: SceneId = activeSceneId): void {
  const { width, height } = canvasSizeFor(sceneId)
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width
    canvas.height = height
    sceneCtx.width = width
    sceneCtx.height = height
  }
  fitCanvas()
}

syncCanvasBuffer('menu')
window.addEventListener('resize', () => syncCanvasBuffer())
window.visualViewport?.addEventListener('resize', () => syncCanvasBuffer())
window.visualViewport?.addEventListener('scroll', fitCanvas)

const input = new Input(canvas)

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

input.onKeyDown = (key) => active.onKeyDown?.(key)
input.onPointerDown = (x, y, b, type) => {
  primeAudio()
  active.onPointerDown?.(x, y, b, type)
}
input.onPointerMove = (x, y) => active.onPointerMove?.(x, y)
input.onPointerUp = (x, y, b, type) => active.onPointerUp?.(x, y, b, type)
input.onPointerCancel = (x, y, b) => active.onPointerCancel?.(x, y, b)
input.onWheel = (dy, x, y) => active.onWheel?.(dy, x, y)

goto('menu')

const loop = new GameLoop(
  (dt) => active.update(dt),
  () => active.draw(),
)

loop.start()

window.addEventListener('beforeunload', () => {
  loop.stop()
  input.dispose()
})
