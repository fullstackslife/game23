/** Backing-store scale for crisp Canvas 2D on HiDPI screens (capped to bound fill cost). */
export const MAX_CANVAS_DPR = 2

export function canvasPixelRatio(): number {
  if (typeof window === 'undefined') return 1
  const dpr = window.devicePixelRatio || 1
  return Math.max(1, Math.min(MAX_CANVAS_DPR, dpr))
}
