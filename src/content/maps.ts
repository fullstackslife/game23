import type { MapDef, ModeId, TileType } from '../core/types'

const B: TileType = 'build'
const X: TileType = 'blocked'
const S: TileType = 'spawn'
const E: TileType = 'exit'

const COLS = 16
const ROWS = 12
const TILE = 48

/** Open yard — Classic: spawn west, exit east, roomy build grid */
const openYardTiles: TileType[] = [
  X,X,X,X,X,X,X,X,X,X,X,X,X,X,X,X,
  B,B,B,B,B,B,B,B,B,B,B,B,B,B,B,B,
  B,B,B,B,B,B,B,B,B,B,B,B,B,B,B,B,
  B,B,B,B,B,B,B,B,B,B,B,B,B,B,B,B,
  B,B,B,B,B,B,B,B,B,B,B,B,B,B,B,B,
  S,B,B,B,B,B,B,B,B,B,B,B,B,B,B,E,
  B,B,B,B,B,B,B,B,B,B,B,B,B,B,B,B,
  B,B,B,B,B,B,B,B,B,B,B,B,B,B,B,B,
  B,B,B,B,B,B,B,B,B,B,B,B,B,B,B,B,
  B,B,B,B,B,B,B,B,B,B,B,B,B,B,B,B,
  B,B,B,B,B,B,B,B,B,B,B,B,B,B,B,B,
  X,X,X,X,X,X,X,X,X,X,X,X,X,X,X,X,
]

/** Citadel — Survival: central rock mass, wider detours possible with maze building */
const citadelTiles: TileType[] = [
  X,X,X,X,X,X,X,X,X,X,X,X,X,X,X,X,
  B,B,B,B,B,B,B,B,B,B,B,B,B,B,B,B,
  B,B,B,B,B,X,X,X,B,B,B,B,B,B,B,B,
  B,B,B,B,B,X,X,X,B,B,B,B,B,B,B,B,
  B,B,B,B,B,X,X,X,B,B,B,B,B,B,B,B,
  S,B,B,B,B,B,B,B,B,B,B,B,B,B,B,E,
  B,B,B,B,B,X,X,X,B,B,B,B,B,B,B,B,
  B,B,B,B,B,X,X,X,B,B,B,B,B,B,B,B,
  B,B,B,B,B,X,X,X,B,B,B,B,B,B,B,B,
  B,B,B,B,B,B,B,B,B,B,B,B,B,B,B,B,
  B,B,B,B,B,B,B,B,B,B,B,B,B,B,B,B,
  X,X,X,X,X,X,X,X,X,X,X,X,X,X,X,X,
]

/** Gauntlet — Boss Rush: corner pillars, more choke-friendly arena */
const gauntletTiles: TileType[] = [
  X,X,X,X,X,X,X,X,X,X,X,X,X,X,X,X,
  B,B,B,B,B,B,B,B,B,B,B,B,B,B,B,B,
  B,X,X,B,B,B,B,B,B,B,B,B,X,X,B,B,
  B,X,X,B,B,B,B,B,B,B,B,B,X,X,B,B,
  B,B,B,B,B,B,B,B,B,B,B,B,B,B,B,B,
  S,B,B,B,B,B,B,B,B,B,B,B,B,B,B,E,
  B,B,B,B,B,B,B,B,B,B,B,B,B,B,B,B,
  B,X,X,B,B,B,B,B,B,B,B,B,X,X,B,B,
  B,X,X,B,B,B,B,B,B,B,B,B,X,X,B,B,
  B,B,B,B,B,B,B,B,B,B,B,B,B,B,B,B,
  B,B,B,B,B,B,B,B,B,B,B,B,B,B,B,B,
  X,X,X,X,X,X,X,X,X,X,X,X,X,X,X,X,
]

export const MAPS: Record<string, MapDef> = {
  openYard: {
    id: 'openYard',
    name: 'Open Yard',
    cols: COLS,
    rows: ROWS,
    tileSize: TILE,
    tiles: openYardTiles,
  },
  citadel: {
    id: 'citadel',
    name: 'Citadel',
    cols: COLS,
    rows: ROWS,
    tileSize: TILE,
    tiles: citadelTiles,
  },
  gauntlet: {
    id: 'gauntlet',
    name: 'Gauntlet',
    cols: COLS,
    rows: ROWS,
    tileSize: TILE,
    tiles: gauntletTiles,
  },
}

export const DEFAULT_MAP_ID = 'openYard'

export const MAP_FOR_MODE: Record<ModeId, string> = {
  classic: 'openYard',
  survival: 'citadel',
  bossRush: 'gauntlet',
}

export function tileAt(map: MapDef, col: number, row: number): TileType | null {
  if (col < 0 || row < 0 || col >= map.cols || row >= map.rows) return null
  return map.tiles[row * map.cols + col]
}

export function canBuild(map: MapDef, col: number, row: number, occupied: Set<string>): boolean {
  return tileAt(map, col, row) === 'build' && !occupied.has(`${col},${row}`)
}