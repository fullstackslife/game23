import type { MapDef, ModeId, TileType } from '../core/types'

/** Playfield grid size shared by all maps (cols × rows). */
export const COLS = 20
export const ROWS = 14
export const TILE = 42

const MID_ROW = Math.floor(ROWS / 2)

function blankField(): TileType[] {
  return Array(COLS * ROWS).fill('build')
}

function fillRect(
  tiles: TileType[],
  col0: number,
  row0: number,
  w: number,
  h: number,
  tile: TileType,
): void {
  for (let row = row0; row < row0 + h; row++) {
    for (let col = col0; col < col0 + w; col++) {
      tiles[row * COLS + col] = tile
    }
  }
}

function portals(tiles: TileType[], row = MID_ROW): void {
  tiles[row * COLS + 0] = 'spawn'
  tiles[row * COLS + (COLS - 1)] = 'exit'
}

/**
 * Training Ground — Classic: full fair field; central rock splits north vs south lanes.
 */
function buildOpenYard(): TileType[] {
  const tiles = blankField()
  fillRect(tiles, 9, 5, 2, 4, 'blocked')
  portals(tiles)
  return tiles
}

/**
 * Crossroads — Classic alt: four corner blocks + a centre pillar leave a plus-shaped
 * open cross; north/south bypasses around the pillar invite a double choke.
 */
function buildCrossroads(): TileType[] {
  const tiles = blankField()
  fillRect(tiles, 3, 1, 5, 4, 'blocked')
  fillRect(tiles, 12, 1, 5, 4, 'blocked')
  fillRect(tiles, 3, ROWS - 5, 5, 4, 'blocked')
  fillRect(tiles, 12, ROWS - 5, 5, 4, 'blocked')
  fillRect(tiles, 9, 6, 2, 2, 'blocked')
  portals(tiles)
  return tiles
}

/**
 * Switchback — Classic alt: three staggered ridges (top / bottom / top) pre-bend the
 * route into an S; build inside each bend to stretch it further.
 */
function buildSwitchback(): TileType[] {
  const tiles = blankField()
  fillRect(tiles, 5, 0, 1, 9, 'blocked')
  fillRect(tiles, 10, 5, 1, 9, 'blocked')
  fillRect(tiles, 15, 0, 1, 9, 'blocked')
  portals(tiles)
  return tiles
}

/**
 * Citadel — Survival: corner bastions + central keep wall force long north/south flanks.
 */
function buildCitadel(): TileType[] {
  const tiles = blankField()
  fillRect(tiles, 2, 2, 2, 2, 'blocked')
  fillRect(tiles, COLS - 4, 2, 2, 2, 'blocked')
  fillRect(tiles, 2, ROWS - 4, 2, 2, 'blocked')
  fillRect(tiles, COLS - 4, ROWS - 4, 2, 2, 'blocked')
  fillRect(tiles, 9, 2, 2, 10, 'blocked')
  portals(tiles)
  return tiles
}

/**
 * Gauntlet — Boss Rush: full-height arena; staggered interior walls create chambers (no north/south water band).
 */
function buildGauntlet(): TileType[] {
  const tiles = blankField()
  fillRect(tiles, 7, 3, 7, 1, 'blocked')
  fillRect(tiles, 6, 4, 1, 3, 'blocked')
  fillRect(tiles, 4, 6, 4, 1, 'blocked')
  fillRect(tiles, 11, 5, 1, 3, 'blocked')
  fillRect(tiles, 12, 8, 6, 1, 'blocked')
  fillRect(tiles, 6, 10, 9, 1, 'blocked')
  fillRect(tiles, 14, 4, 1, 2, 'blocked')
  fillRect(tiles, 3, 9, 1, 2, 'blocked')
  portals(tiles)
  return tiles
}

/**
 * Duel Arena — blank mirrored field. Left = player base (IN), right = AI base (OUT).
 * Players build mazes on their half and dispatch troops toward the opposite base.
 */
function buildDuelArena(): TileType[] {
  const tiles = blankField()
  portals(tiles)
  return tiles
}

/**
 * Flag Field — mirrored CTF arena with a mid pylon so lanes split north/south of the flag run.
 */
function buildFlagField(): TileType[] {
  const tiles = blankField()
  fillRect(tiles, 9, 5, 2, 4, 'blocked')
  portals(tiles)
  return tiles
}

/** Midline column — player builds left of this, AI builds on/at or right of this. */
export const DUEL_MID_COL = Math.floor(COLS / 2)

export const MAPS: Record<string, MapDef> = {
  openYard: {
    id: 'openYard',
    name: 'Training Ground',
    cols: COLS,
    rows: ROWS,
    tileSize: TILE,
    tiles: buildOpenYard(),
  },
  crossroads: {
    id: 'crossroads',
    name: 'Crossroads',
    cols: COLS,
    rows: ROWS,
    tileSize: TILE,
    tiles: buildCrossroads(),
  },
  switchback: {
    id: 'switchback',
    name: 'Switchback',
    cols: COLS,
    rows: ROWS,
    tileSize: TILE,
    tiles: buildSwitchback(),
  },
  citadel: {
    id: 'citadel',
    name: 'Citadel',
    cols: COLS,
    rows: ROWS,
    tileSize: TILE,
    tiles: buildCitadel(),
  },
  gauntlet: {
    id: 'gauntlet',
    name: 'Gauntlet',
    cols: COLS,
    rows: ROWS,
    tileSize: TILE,
    tiles: buildGauntlet(),
  },
  duelArena: {
    id: 'duelArena',
    name: 'Duel Arena',
    cols: COLS,
    rows: ROWS,
    tileSize: TILE,
    tiles: buildDuelArena(),
  },
  flagField: {
    id: 'flagField',
    name: 'Flag Field',
    cols: COLS,
    rows: ROWS,
    tileSize: TILE,
    tiles: buildFlagField(),
  },
}

export const DEFAULT_MAP_ID = 'openYard'

export const MAP_FOR_MODE: Record<ModeId, string> = {
  classic: 'openYard',
  survival: 'citadel',
  bossRush: 'gauntlet',
  duel: 'duelArena',
  ctf: 'flagField',
}

/** Maps selectable for Classic on the menu; index 0 is the default `MAP_FOR_MODE.classic`. */
export const CLASSIC_MAP_IDS: string[] = [MAP_FOR_MODE.classic, 'crossroads', 'switchback']

/** Resolve the map for a run: Classic honors a valid pick, every other mode keeps its default. */
export function resolveRunMapId(mode: ModeId, requested?: string): string {
  if (mode === 'classic' && requested && CLASSIC_MAP_IDS.includes(requested)) return requested
  return MAP_FOR_MODE[mode]
}

export function tileAt(map: MapDef, col: number, row: number): TileType | null {
  if (col < 0 || row < 0 || col >= map.cols || row >= map.rows) return null
  return map.tiles[row * map.cols + col]
}

export function canBuild(map: MapDef, col: number, row: number, occupied: Set<string>): boolean {
  return tileAt(map, col, row) === 'build' && !occupied.has(`${col},${row}`)
}