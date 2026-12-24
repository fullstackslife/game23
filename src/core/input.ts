export class Input {
  keys = new Set<string>()
  mouse = { x: 0, y: 0, down: false, button: 0 }
  private canvas: HTMLCanvasElement
  private activePointerId: number | null = null
  /** Logical (draw-space) size; the backing buffer may be larger on HiDPI screens. */
  private logicalW = 0
  private logicalH = 0
  private listeners: {
    keydown: (e: KeyboardEvent) => void
    keyup: (e: KeyboardEvent) => void
    pointerdown: (e: PointerEvent) => void
    pointermove: (e: PointerEvent) => void
    pointerup: (e: PointerEvent) => void
    pointercancel: (e: PointerEvent) => void
    pointerleave: () => void
  }

  onKeyDown: ((key: string) => void) | null = null
  onPointerDown: ((x: number, y: number, button: number, pointerType: string) => void) | null = null
  onPointerMove: ((x: number, y: number) => void) | null = null
  onPointerUp: ((x: number, y: number, button: number, pointerType: string) => void) | null = null
  onPointerCancel: ((x: number, y: number, button: number) => void) | null = null
  onPointerLeave: (() => void) | null = null
  onWheel: ((deltaY: number, x: number, y: number) => void) | null = null

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas
    this.listeners = {
      keydown: (e) => {
        this.keys.add(e.key)
        // Ignore OS key-repeat so held Space/Enter cannot skip results instantly.
        if (e.repeat) return
        this.onKeyDown?.(e.key)
      },
      keyup: (e) => {
        this.keys.delete(e.key)
      },
      pointerdown: (e) => {
        if (this.activePointerId != null && e.pointerId !== this.activePointerId) return
        if (e.pointerType === 'touch') e.preventDefault()
        this.activePointerId = e.pointerId
        try {
          this.canvas.setPointerCapture(e.pointerId)
        } catch {
          /* ignore */
        }
        const p = this.toLocal(e)
        this.mouse.x = p.x
        this.mouse.y = p.y
        this.mouse.down = true
        this.mouse.button = e.button
        this.onPointerDown?.(p.x, p.y, e.button, e.pointerType)
      },
      pointermove: (e) => {
        if (this.activePointerId != null && e.pointerId !== this.activePointerId) return
        if (e.pointerType === 'touch' && this.mouse.down) e.preventDefault()
        const p = this.toLocal(e)
        this.mouse.x = p.x
        this.mouse.y = p.y
        this.onPointerMove?.(p.x, p.y)
      },
      pointerup: (e) => {
        if (this.activePointerId != null && e.pointerId !== this.activePointerId) return
        this.releasePointer(e.pointerId)
        const p = this.toLocal(e)
        this.mouse.down = false
        this.onPointerUp?.(p.x, p.y, e.button, e.pointerType)
      },
      pointercancel: (e) => {
        if (this.activePointerId != null && e.pointerId !== this.activePointerId) return
        this.releasePointer(e.pointerId)
        const p = this.toLocal(e)
        this.mouse.down = false
        this.onPointerCancel?.(p.x, p.y, e.button)
      },
      pointerleave: () => {
        this.onPointerLeave?.()
      },
    }
    window.addEventListener('keydown', this.listeners.keydown)
    window.addEventListener('keyup', this.listeners.keyup)
    canvas.addEventListener('pointerdown', this.listeners.pointerdown, { passive: false })
    canvas.addEventListener('pointermove', this.listeners.pointermove, { passive: false })
    window.addEventListener('pointerup', this.listeners.pointerup)
    window.addEventListener('pointercancel', this.listeners.pointercancel)
    canvas.addEventListener('pointerleave', this.listeners.pointerleave)
    canvas.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault()
        const p = this.toLocal(e as unknown as PointerEvent)
        this.onWheel?.(e.deltaY, p.x, p.y)
      },
      { passive: false },
    )
  }

  setLogicalSize(width: number, height: number): void {
    this.logicalW = width
    this.logicalH = height
  }

  private releasePointer(pointerId: number): void {
    this.activePointerId = null
    try {
      if (this.canvas.hasPointerCapture(pointerId)) {
        this.canvas.releasePointerCapture(pointerId)
      }
    } catch {
      /* ignore */
    }
  }

  private toLocal(e: PointerEvent) {
    const rect = this.canvas.getBoundingClientRect()
    const scaleX = (this.logicalW || this.canvas.width) / rect.width
    const scaleY = (this.logicalH || this.canvas.height) / rect.height
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY,
    }
  }

  dispose() {
    window.removeEventListener('keydown', this.listeners.keydown)
    window.removeEventListener('keyup', this.listeners.keyup)
    this.canvas.removeEventListener('pointerdown', this.listeners.pointerdown)
    this.canvas.removeEventListener('pointermove', this.listeners.pointermove)
    window.removeEventListener('pointerup', this.listeners.pointerup)
    window.removeEventListener('pointercancel', this.listeners.pointercancel)
    this.canvas.removeEventListener('pointerleave', this.listeners.pointerleave)
  }
}
