import {
  CTF_CAPTURE_SCORE,
  CTF_DROP_RETURN_SECONDS,
  CTF_PICKUP_RADIUS,
} from '../content/ctf'
import type { FlagState, GameState, MapDef, SideId } from '../core/types'
import { assignEnemyWaypoints, findSpawnExit, tileCenter, towerBlockSet } from './pathfind'
import { showToast, spawnGoldFloater } from './juice'
import {
  isAudioMuted,
  sfxFlagConceded,
  sfxFlagGrab,
  sfxFlagReturn,
  sfxFlagScore,
  sfxFlagStolen,
} from './audio'
import { isCtf, oppositeSide } from './duel'

// Note: duel.ts must not import this module (avoid cycles).

export function createFlags(map: MapDef): FlagState[] {
  const ends = findSpawnExit(map)
  const midY = (map.rows / 2) * map.tileSize
  const playerHome = ends
    ? tileCenter(map, ends.spawn.col, ends.spawn.row)
    : { x: map.tileSize / 2, y: midY }
  const aiHome = ends
    ? tileCenter(map, ends.exit.col, ends.exit.row)
    : { x: (map.cols - 0.5) * map.tileSize, y: midY }
  return [
    {
      home: 'player',
      status: 'home',
      carrierId: null,
      x: playerHome.x,
      y: playerHome.y,
      returnTimer: 0,
    },
    {
      home: 'ai',
      status: 'home',
      carrierId: null,
      x: aiHome.x,
      y: aiHome.y,
      returnTimer: 0,
    },
  ]
}

export function flagForHome(state: GameState, home: SideId): FlagState | null {
  return state.flags.find((f) => f.home === home) ?? null
}

function homePosition(map: MapDef, home: SideId): { x: number; y: number } {
  const ends = findSpawnExit(map)
  if (!ends) return { x: 0, y: 0 }
  const cell = home === 'player' ? ends.spawn : ends.exit
  return tileCenter(map, cell.col, cell.row)
}

function resetFlagHome(flag: FlagState, map: MapDef): void {
  const pos = homePosition(map, flag.home)
  flag.status = 'home'
  flag.carrierId = null
  flag.x = pos.x
  flag.y = pos.y
  flag.returnTimer = 0
}

function clearCarrierFlag(state: GameState, carrierId: number | null): void {
  if (carrierId == null) return
  const carrier = state.enemies.find((e) => e.id === carrierId)
  if (carrier) carrier.carryingFlag = false
}

/** Drop any flag a dying troop was carrying. */
export function dropFlagFromEnemy(state: GameState, _map: MapDef, enemyId: number): void {
  void _map
  if (!isCtf(state)) return
  for (const flag of state.flags) {
    if (flag.status !== 'carried' || flag.carrierId !== enemyId) continue
    const enemy = state.enemies.find((e) => e.id === enemyId)
    flag.status = 'dropped'
    flag.carrierId = null
    flag.x = enemy?.x ?? flag.x
    flag.y = enemy?.y ?? flag.y
    flag.returnTimer = CTF_DROP_RETURN_SECONDS
    if (enemy) enemy.carryingFlag = false
    showToast(state, `${flag.home === 'player' ? 'Your' : 'AI'} flag dropped!`, 'info', 1.4)
  }
}

function tryPickupOrReturn(
  state: GameState,
  map: MapDef,
  flag: FlagState,
): void {
  if (flag.status === 'carried') return

  for (const e of state.enemies) {
    if (e.hp <= 0 || e.carryingFlag) continue
    const dist = Math.hypot(e.x - flag.x, e.y - flag.y)
    if (dist > CTF_PICKUP_RADIUS) continue

    // Friendly troop returns a dropped / contested flag to the stand.
    if (e.owner === flag.home) {
      if (flag.status === 'dropped') {
        resetFlagHome(flag, map)
        showToast(
          state,
          `${flag.home === 'player' ? 'Your' : 'AI'} flag returned`,
          flag.home === 'player' ? 'success' : 'error',
          1.3,
        )
        if (flag.home === 'player' && !isAudioMuted()) sfxFlagReturn()
      }
      continue
    }

    // Enemy picks up the flag and paths home — skip if the unit would be stranded.
    const blocked = towerBlockSet(state)
    e.carryingFlag = true
    assignEnemyWaypoints(e, map, blocked, true)
    if (carrierIsStranded(e)) {
      e.carryingFlag = false
      assignEnemyWaypoints(e, map, blocked, true)
      continue
    }
    flag.status = 'carried'
    flag.carrierId = e.id
    flag.returnTimer = 0
    showToast(
      state,
      e.owner === 'player' ? 'You grabbed their flag!' : 'AI stole your flag!',
      e.owner === 'player' ? 'success' : 'error',
      1.6,
    )
    if (!isAudioMuted()) {
      if (e.owner === 'player') sfxFlagGrab()
      else sfxFlagStolen()
    }
    return
  }
}

/** True when a living carrier has no usable route home (stranded by a tower). */
export function carrierIsStranded(carrier: { waypoints: { x: number; y: number }[]; pathIndex: number }): boolean {
  return carrier.waypoints.length < 2
}

export function updateCtf(state: GameState, map: MapDef, dt: number): void {
  if (!isCtf(state)) return
  if (state.phase === 'won' || state.phase === 'lost' || state.paused) return
  if (state.phase === 'betweenWaves') return

  // Phase 1: timers + strand drops (no scoring yet).
  for (const flag of state.flags) {
    if (flag.status === 'dropped') {
      flag.returnTimer -= dt
      if (flag.returnTimer <= 0) {
        resetFlagHome(flag, map)
        showToast(
          state,
          `${flag.home === 'player' ? 'Your' : 'AI'} flag auto-returned`,
          'info',
          1.2,
        )
      }
    }

    if (flag.status === 'carried' && flag.carrierId != null) {
      const carrier = state.enemies.find((e) => e.id === flag.carrierId && e.hp > 0)
      if (!carrier || carrierIsStranded(carrier)) {
        const id = flag.carrierId
        if (carrier) {
          carrier.carryingFlag = false
          assignEnemyWaypoints(carrier, map, towerBlockSet(state), true)
        } else {
          clearCarrierFlag(state, id)
        }
        flag.status = 'dropped'
        flag.carrierId = null
        flag.x = carrier?.x ?? flag.x
        flag.y = carrier?.y ?? flag.y
        flag.returnTimer = CTF_DROP_RETURN_SECONDS
        showToast(
          state,
          !carrier
            ? `${flag.home === 'player' ? 'Your' : 'AI'} flag dropped!`
            : `${flag.home === 'player' ? 'Your' : 'AI'} flag dropped — path blocked`,
          'info',
          1.4,
        )
      }
    }
  }

  // Phase 2: pickups (after all drops resolved).
  for (const flag of state.flags) {
    if (flag.status !== 'carried') tryPickupOrReturn(state, map, flag)
  }

  // Phase 3: collect every legal capture this frame, then reset once.
  // Avoids the AI flag (index 0 walk order) wiping a simultaneous player score.
  const pendingScores: { flag: FlagState; carrierId: number; scorer: SideId; x: number; y: number }[] =
    []
  for (const flag of state.flags) {
    if (flag.status !== 'carried' || flag.carrierId == null) continue
    const carrier = state.enemies.find((e) => e.id === flag.carrierId && e.hp > 0)
    if (!carrier) {
      dropFlagFromEnemy(state, map, flag.carrierId)
      continue
    }
    flag.x = carrier.x
    flag.y = carrier.y
    const home = homePosition(map, carrier.owner)
    if (Math.hypot(carrier.x - home.x, carrier.y - home.y) > CTF_PICKUP_RADIUS) continue
    pendingScores.push({
      flag,
      carrierId: carrier.id,
      scorer: carrier.owner,
      x: carrier.x,
      y: carrier.y,
    })
  }

  if (pendingScores.length === 0) return

  for (const score of pendingScores) {
    if (score.scorer === 'player') {
      state.playerCaptures += 1
      state.score += CTF_CAPTURE_SCORE
      spawnGoldFloater(state, score.x, score.y, CTF_CAPTURE_SCORE)
    } else {
      state.aiCaptures += 1
    }
    const tally = `${state.playerCaptures}–${state.aiCaptures}`
    const scorerCaps = score.scorer === 'player' ? state.playerCaptures : state.aiCaptures
    const matchPoint = scorerCaps === state.capturesToWin - 1 ? ' · Match point' : ''
    showToast(
      state,
      score.scorer === 'player'
        ? `FLAG CAPTURED! ${tally}${matchPoint}`
        : `AI captured your flag! ${tally}${matchPoint}`,
      score.scorer === 'player' ? 'success' : 'error',
      2.4,
    )
    if (!isAudioMuted()) {
      if (score.scorer === 'player') sfxFlagScore()
      else sfxFlagConceded()
    }
    const carrier = state.enemies.find((e) => e.id === score.carrierId)
    if (carrier) {
      carrier.carryingFlag = false
      carrier.hp = 0
    }
  }

  for (const f of state.flags) {
    clearCarrierFlag(state, f.carrierId)
    resetFlagHome(f, map)
  }

  if (state.playerCaptures >= state.capturesToWin) state.phase = 'won'
  else if (state.aiCaptures >= state.capturesToWin) state.phase = 'lost'
}

export function ctfCapturesLabel(state: GameState, side: SideId): string {
  const n = side === 'player' ? state.playerCaptures : state.aiCaptures
  return `${n}/${state.capturesToWin}`
}

/** True when this side currently holds the enemy banner. */
export function sideCarryingEnemyFlag(state: GameState, side: SideId): boolean {
  const enemyFlag = flagForHome(state, oppositeSide(side))
  return !!enemyFlag && enemyFlag.status === 'carried' && enemyFlag.carrierId != null
}
