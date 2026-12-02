import { seededRandom } from '../../shared/random'

/** Metres from the start line to the finish line. The door is just beyond it. */
export const LANE_LENGTH = 60
export const ROUND_SECONDS = 60
export const LIVES = 3
export const RUN_SPEED = 6.5

/** Every dark interval ends with a bulb warm-up warning of this length, then the light snaps on. */
export const WARMUP_SECONDS = 0.7
/** Seconds from the light going off until the next one snaps on, warm-up included. */
export const DARK_MIN = 2
export const DARK_MAX = 5
/** How long the light stays on. */
export const ON_MIN = 1.5
export const ON_MAX = 3

/** Time to stop once the light is on, before moving counts against you. */
export const GRACE_SECONDS = 0.25
/** What counts as moving: metres per second of travel, or radians per second of turning. */
export const MOVE_LIMIT = 0.35
export const TURN_LIMIT = 0.6
/** After being caught you are back on the line and can't act for this long, while the alert plays. */
export const RESPAWN_LOCK_SECONDS = 1.5
/** In a room, how long players get to read the briefing before the run begins. */
export const BRIEFING_SECONDS = 20
export const SOLO_COUNTDOWN_SECONDS = 3

/* ------------------------------- The light ------------------------------- */

export interface Cycle {
  /** When the warm-up starts. */
  warmAt: number
  /** When the light snaps on. */
  onAt: number
  /** When it goes dark again. */
  offAt: number
}

/**
 * The whole run's light timetable, from a seed. Everyone with the same seed gets the same one, which is what
 * keeps a room's players under the same light. Times are seconds from the start of the round.
 */
export function buildSchedule(seed: number, horizon = 600): Cycle[] {
  const random = seededRandom(seed)
  const cycles: Cycle[] = []
  let t = 0
  while (t < horizon) {
    const dark = DARK_MIN + random() * (DARK_MAX - DARK_MIN)
    const on = ON_MIN + random() * (ON_MAX - ON_MIN)
    const onAt = t + dark
    cycles.push({ warmAt: onAt - WARMUP_SECONDS, onAt, offAt: onAt + on })
    t = onAt + on
  }
  return cycles
}

export type LightPhase = 'dark' | 'warmup' | 'on'

export interface LightState {
  phase: LightPhase
  /** Seconds since this phase began. */
  since: number
}

/** What the light is doing at time `t`. Before the round, and after the timetable ends, it is dark. */
export function lightAt(schedule: Cycle[], t: number): LightState {
  if (t < 0) return { phase: 'dark', since: 0 }
  // The first cycle that has not finished yet.
  let low = 0
  let high = schedule.length
  while (low < high) {
    const mid = (low + high) >> 1
    if (schedule[mid].offAt > t) high = mid
    else low = mid + 1
  }
  const cycle = schedule[low]
  if (!cycle) return { phase: 'dark', since: 0 }
  if (t >= cycle.onAt) return { phase: 'on', since: t - cycle.onAt }
  if (t >= cycle.warmAt) return { phase: 'warmup', since: t - cycle.warmAt }
  const darkFrom = low > 0 ? schedule[low - 1].offAt : 0
  return { phase: 'dark', since: t - darkFrom }
}

/* ------------------------------- Results ------------------------------- */

/** One player's run, as saved to the room. `seed` ties it to the game it belongs to. */
export interface RunResult {
  seed: number
  /** Seconds into the round when they reached the door, or null if they did not. */
  finishedAt: number | null
  /** The furthest they got, in metres. */
  distance: number
  catches: number
  lives: number
  /** Out of lives. */
  out: boolean
}

export function emptyRun(seed: number): RunResult {
  return { seed, finishedAt: null, distance: 0, catches: 0, lives: LIVES, out: false }
}

export function isRunFor(value: unknown, seed: number): value is RunResult {
  return !!value && typeof value === 'object' && (value as RunResult).seed === seed
}

/** Negative when `a` ranks ahead: finishers by time, then everyone else by distance, then fewest catches. */
export function compareRuns(a: RunResult | undefined, b: RunResult | undefined): number {
  const aTime = a?.finishedAt ?? null
  const bTime = b?.finishedAt ?? null
  if (aTime !== null && bTime !== null) return aTime - bTime
  if (aTime !== null) return -1
  if (bTime !== null) return 1
  const distance = (b?.distance ?? 0) - (a?.distance ?? 0)
  if (Math.abs(distance) > 0.05) return distance
  return (a?.catches ?? 0) - (b?.catches ?? 0)
}

/** What a room stores: the seed every device turns into the same light timetable. */
export interface RedLightPayload {
  seed: number
  /** Everyone's final run, written when the game ends. */
  results?: Record<string, RunResult>
}

export const newRedLightPayload = (): RedLightPayload => ({ seed: Math.floor(Math.random() * 2 ** 32) })

export function isRedLightPayload(value: unknown): value is RedLightPayload {
  return !!value && typeof value === 'object' && typeof (value as RedLightPayload).seed === 'number'
}

export function formatSeconds(seconds: number): string {
  return `${seconds.toFixed(1)}s`
}
