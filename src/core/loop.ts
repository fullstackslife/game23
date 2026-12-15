export class GameLoop {
  private last = 0
  private acc = 0
  private running = false
  private raf = 0
  private readonly step: number
  private readonly update: (dt: number) => void
  private readonly draw: () => void

  constructor(update: (dt: number) => void, draw: () => void, hz = 60) {
    this.update = update
    this.draw = draw
    this.step = 1 / hz
  }

  start() {
    if (this.running) return
    this.running = true
    this.last = performance.now()
    this.acc = 0
    const frame = (now: number) => {
      if (!this.running) return
      let dt = (now - this.last) / 1000
      this.last = now
      if (dt > 0.25) dt = 0.25
      this.acc += dt
      while (this.acc >= this.step) {
        this.update(this.step)
        this.acc -= this.step
      }
      this.draw()
      this.raf = requestAnimationFrame(frame)
    }
    this.raf = requestAnimationFrame(frame)
  }

  stop() {
    this.running = false
    cancelAnimationFrame(this.raf)
  }
}
