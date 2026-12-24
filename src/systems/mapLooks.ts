/** Per-map art direction: floor palette, masonry colours, lighting, sky and landmark motif. */
export type MapStyle = 'training' | 'crossroads' | 'switchback' | 'citadel' | 'gauntlet' | 'duel' | 'flag'
export type BlockedKind = 'rock' | 'ridge' | 'ashlar' | 'trench' | 'pylon'

export interface MapLook {
  style: MapStyle
  tagline: string
  blockedKind: BlockedKind
  buildA: string
  buildB: string
  buildJoint: string
  buildTop: string
  buildEdge: string
  buildTuft: string
  buildBracket: string
  ground: string
  groundShade: string
  blockHi: string
  blockTop: string
  blockFace: string
  blockAccent: string
  skyTop: string
  skyMid: string
  skyLow: string
  sun: string
  sunX: number
  sunY: number
  light: string
  lightAlpha: number
  shade: string
  shadeAlpha: number
  accent: string
  accentHi: string
}

export const MAP_LOOKS: Record<string, MapLook> = {
  openYard: {
    style: 'training',
    tagline: 'Warm daylight drill yard with rock cover and training posts',
    blockedKind: 'rock',
    buildA: '#303b2c',
    buildB: '#35412f',
    buildJoint: '#121910',
    buildTop: '#4b5a40',
    buildEdge: 'rgba(224, 230, 184, 0.26)',
    buildTuft: 'rgba(180, 204, 140, 0.28)',
    buildBracket: 'rgba(214, 190, 124, 0.4)',
    ground: '#131a11',
    groundShade: 'rgba(0, 0, 0, 0.34)',
    blockHi: '#a6a081',
    blockTop: '#77725a',
    blockFace: '#484538',
    blockAccent: '#c9a45c',
    skyTop: '#314e5c',
    skyMid: '#7f9b86',
    skyLow: '#d9c28e',
    sun: '#ffe2a3',
    sunX: 0.17,
    sunY: 0.2,
    light: '#ffe9b5',
    lightAlpha: 0.09,
    shade: '#071018',
    shadeAlpha: 0.28,
    accent: '#c9a45c',
    accentHi: '#ecd08f',
  },
  crossroads: {
    style: 'crossroads',
    tagline: 'Amber trade post where four sandstone blocks meet at a signpost',
    blockedKind: 'rock',
    buildA: '#3b342b',
    buildB: '#40392f',
    buildJoint: '#18130f',
    buildTop: '#594d3c',
    buildEdge: 'rgba(240, 220, 184, 0.26)',
    buildTuft: 'rgba(210, 178, 120, 0.22)',
    buildBracket: 'rgba(226, 176, 104, 0.44)',
    ground: '#17120f',
    groundShade: 'rgba(0, 0, 0, 0.36)',
    blockHi: '#c7a172',
    blockTop: '#8d6d4a',
    blockFace: '#573f2d',
    blockAccent: '#e0ad62',
    skyTop: '#2a3954',
    skyMid: '#a8614a',
    skyLow: '#f2c27c',
    sun: '#ffd28e',
    sunX: 0.16,
    sunY: 0.22,
    light: '#ffd7a0',
    lightAlpha: 0.1,
    shade: '#120c14',
    shadeAlpha: 0.3,
    accent: '#dba45e',
    accentHi: '#ffd898',
  },
  switchback: {
    style: 'switchback',
    tagline: 'Cold alpine ridges and pine posts bent into a winding pass',
    blockedKind: 'ridge',
    buildA: '#293440',
    buildB: '#2d3946',
    buildJoint: '#0f151d',
    buildTop: '#45566a',
    buildEdge: 'rgba(214, 228, 244, 0.26)',
    buildTuft: 'rgba(190, 214, 232, 0.18)',
    buildBracket: 'rgba(188, 210, 232, 0.42)',
    ground: '#0e141c',
    groundShade: 'rgba(0, 0, 0, 0.38)',
    blockHi: '#c2d0dc',
    blockTop: '#788b9f',
    blockFace: '#3d4d60',
    blockAccent: '#e6f1fa',
    skyTop: '#1c2f49',
    skyMid: '#507596',
    skyLow: '#c3d7e0',
    sun: '#e4f0ff',
    sunX: 0.16,
    sunY: 0.18,
    light: '#dcecff',
    lightAlpha: 0.09,
    shade: '#081220',
    shadeAlpha: 0.32,
    accent: '#9fc4e0',
    accentHi: '#e8f3fb',
  },
  citadel: {
    style: 'citadel',
    tagline: 'Moonlit stone keep with brass braziers and blue banners',
    blockedKind: 'ashlar',
    buildA: '#232d3a',
    buildB: '#273240',
    buildJoint: '#0c1119',
    buildTop: '#3b4b63',
    buildEdge: 'rgba(208, 220, 240, 0.24)',
    buildTuft: 'rgba(150, 178, 208, 0.14)',
    buildBracket: 'rgba(210, 182, 116, 0.42)',
    ground: '#0d121b',
    groundShade: 'rgba(0, 0, 0, 0.4)',
    blockHi: '#b6c5d8',
    blockTop: '#6c7e95',
    blockFace: '#394759',
    blockAccent: '#e3c17a',
    skyTop: '#0d1729',
    skyMid: '#243853',
    skyLow: '#566b82',
    sun: '#e2ecff',
    sunX: 0.2,
    sunY: 0.16,
    light: '#d8e4ff',
    lightAlpha: 0.08,
    shade: '#050a14',
    shadeAlpha: 0.36,
    accent: '#e0bf76',
    accentHi: '#f5dfa6',
  },
  gauntlet: {
    style: 'gauntlet',
    tagline: 'Dark forge walls, iron grates and glowing ember seams',
    blockedKind: 'trench',
    buildA: '#2a2527',
    buildB: '#2f292b',
    buildJoint: '#110e0f',
    buildTop: '#493b36',
    buildEdge: 'rgba(236, 190, 150, 0.24)',
    buildTuft: 'rgba(240, 138, 62, 0.2)',
    buildBracket: 'rgba(240, 150, 76, 0.44)',
    ground: '#130e0e',
    groundShade: 'rgba(0, 0, 0, 0.4)',
    blockHi: '#93715e',
    blockTop: '#523c33',
    blockFace: '#281d1c',
    blockAccent: '#f08a3e',
    skyTop: '#180d11',
    skyMid: '#431e1a',
    skyLow: '#a8522a',
    sun: '#ff9d58',
    sunX: 0.18,
    sunY: 0.22,
    light: '#ff9d63',
    lightAlpha: 0.09,
    shade: '#09050b',
    shadeAlpha: 0.38,
    accent: '#f08a3e',
    accentHi: '#ffc27a',
  },
  duelArena: {
    style: 'duel',
    tagline: 'Sand arena with brass braziers, rival banners and a rune line',
    blockedKind: 'rock',
    buildA: '#3d362d',
    buildB: '#433b31',
    buildJoint: '#191510',
    buildTop: '#62543e',
    buildEdge: 'rgba(242, 224, 190, 0.26)',
    buildTuft: 'rgba(224, 188, 130, 0.18)',
    buildBracket: 'rgba(230, 184, 92, 0.46)',
    ground: '#19140f',
    groundShade: 'rgba(0, 0, 0, 0.36)',
    blockHi: '#dcc292',
    blockTop: '#a68a5d',
    blockFace: '#5b4932',
    blockAccent: '#e6b85c',
    skyTop: '#182a44',
    skyMid: '#775d56',
    skyLow: '#e4b272',
    sun: '#ffe1a5',
    sunX: 0.17,
    sunY: 0.2,
    light: '#ffe0a8',
    lightAlpha: 0.1,
    shade: '#0c0b16',
    shadeAlpha: 0.32,
    accent: '#e6b85c',
    accentHi: '#ffe0a1',
  },
  flagField: {
    style: 'flag',
    tagline: 'Dusk field with brass-trimmed relay pylons and lantern posts',
    blockedKind: 'pylon',
    buildA: '#24352e',
    buildB: '#283b34',
    buildJoint: '#0c1512',
    buildTop: '#3c574a',
    buildEdge: 'rgba(206, 232, 216, 0.24)',
    buildTuft: 'rgba(150, 208, 170, 0.22)',
    buildBracket: 'rgba(216, 180, 94, 0.42)',
    ground: '#0d1512',
    groundShade: 'rgba(0, 0, 0, 0.38)',
    blockHi: '#b6cac1',
    blockTop: '#617b72',
    blockFace: '#33473f',
    blockAccent: '#d8b45e',
    skyTop: '#0f242c',
    skyMid: '#26515a',
    skyLow: '#a4c6a6',
    sun: '#e9f6da',
    sunX: 0.18,
    sunY: 0.2,
    light: '#d6f2d9',
    lightAlpha: 0.08,
    shade: '#051018',
    shadeAlpha: 0.34,
    accent: '#d8b45e',
    accentHi: '#f4dc9a',
  },
}

export const DEFAULT_LOOK = MAP_LOOKS.openYard!

export function mapLook(mapId: string): MapLook {
  return MAP_LOOKS[mapId] ?? DEFAULT_LOOK
}
