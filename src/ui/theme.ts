/** Shared visual system: dark slate surfaces, brass accents, bright colours only for cues. */
export const THEME = {
  slate950: '#06090f',
  slate900: '#0a0f17',
  slate850: '#0f1621',
  slate800: '#141d2b',
  slate750: '#192435',
  slate700: '#202e43',
  slate650: '#273850',
  slate600: '#30445f',
  border: '#26364d',
  borderHi: '#3c5272',
  brass: '#c9a45c',
  brassHi: '#ecd08f',
  brassLo: '#8d6d3c',
  brassSoft: 'rgba(201, 164, 92, 0.14)',
  brassLine: 'rgba(201, 164, 92, 0.46)',
  text: '#e9edf5',
  textSoft: '#a8b3c6',
  textMuted: '#7a879c',
  textDim: '#566378',
  good: '#62c27d',
  bad: '#dc5b52',
  info: '#5da9d6',
  orange: '#e3863f',
  gold: '#e8bd52',
} as const

export const FONT_DISPLAY = '"Barlow Condensed", "IBM Plex Sans", system-ui, sans-serif'
export const FONT_UI = '"IBM Plex Sans", system-ui, sans-serif'

/** One light direction for every unit, block and menu card: light from top-left, shadows to bottom-right. */
export const LIGHT = { x: -0.55, y: -0.83, shadowDx: 0.34, shadowDy: 0.58 } as const
