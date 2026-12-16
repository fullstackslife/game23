import './style.css'
import { GameLoop } from './core/loop'
import { Input } from './core/input'
import type { Scene, SceneContext, SceneData, SceneId } from './core/types'
import { MAPS } from './content/maps'
import { canvasHeight, canvasWidth } from './ui/hud'
import { initAudio, primeAudio } from './systems/audio'
import { loadSettings } from './ui/settings'
import { MenuScene } from './scenes/MenuScene'
import { GameScene } from './scenes/GameScene'
import { ResultsScene } from './scenes/ResultsScene'

function maxCanvasSize(): { width: number; height: number } {
  let width = 0
  let height = 0
  for (const map of Object.values(MAPS)) {
    width = Math.max(width, canvasWidth(map))
    height = Math.max(height, canvasHeight(map))
  }
  return { width, height }
}

const { width: WIDTH, height: HEIGHT } = maxCanvasSize()

const app = document.querySelector<HTMLDivElement>('#app')!
app.innerHTML = ''
const canvas = document.createElement('canvas')
canvas.width = WIDTH
canvas.height = HEIGHT
canvas.setAttribute('tabindex', '0')
canvas.setAttribute('aria-label', 'Lane Defense game')
app.appendChild(canvas)

function fitCanvas(): void {
  const pad = 24
  const maxW = Math.max(280, window.innerWidth - pad)
  const maxH = Math.max(280, window.innerHeight - pad)
  const scale = Math.min(1, maxW / WIDTH, maxH / HEIGHT)
  const cssW = Math.floor(WIDTH * scale)
  const cssH = Math.floor(HEIGHT * scale)
  canvas.style.width = `${cssW}px`
  canvas.style.height = `${cssH}px`
}

fitCanvas()
window.addEventListener('resize', fitCanvas)

const ctx = canvas.getContext('2d')!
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
  active = scenes[sceneId]
  const sceneCtx: SceneContext = {
    canvas,
    ctx,
    width: WIDTH,
    height: HEIGHT,
    goto,
  }
  active.bind(sceneCtx)
  active.enter(data)
  canvas.focus()
}

loadSettings()
initAudio()

input.onKeyDown = (key) => active.onKeyDown?.(key)
input.onPointerDown = (x, y, b) => {
  primeAudio()
  active.onPointerDown?.(x, y, b)
}
input.onPointerMove = (x, y) => active.onPointerMove?.(x, y)
input.onPointerUp = (x, y, b) => active.onPointerUp?.(x, y, b)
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
