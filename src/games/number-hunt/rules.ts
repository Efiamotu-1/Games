import { seededRandom } from '../../shared/random'

export const TILE_TOTAL = 25
/** A game with no time limit still stops here, so a player who walks away can't hold up the room. */
export const NO_LIMIT_CAP_SECONDS = 120
/** After a wrong tap the board is frozen this long, so tapping wildly doesn't pay. */
export const WRONG_TAP_FREEZE_MS = 500

export const SECONDS_OPTIONS = [25, 40, 0] as const

export interface HuntMode {
  /** Time to find them. 0 means no limit: the game runs until everyone has finished. */
  seconds: number
}

export const DEFAULT_HUNT_MODE: HuntMode = { seconds: 25 }

export function toHuntMode(mode: Record<string, unknown>): HuntMode {
  return { seconds: (SECONDS_OPTIONS as readonly number[]).includes(mode.seconds as number) ? (mode.seconds as number) : DEFAULT_HUNT_MODE.seconds }
}

export const roundMs = (mode: HuntMode) => (mode.seconds || NO_LIMIT_CAP_SECONDS) * 1000

/** The numbers 1 to 25 in a shuffled order. Everyone with the same seed gets the same grid. */
export function gridFor(seed: number): number[] {
  const random = seededRandom(seed)
  const tiles = Array.from({ length: TILE_TOTAL }, (_, i) => i + 1)
  for (let i = tiles.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    ;[tiles[i], tiles[j]] = [tiles[j], tiles[i]]
  }
  return tiles
}

/** A rainbow across the board, by position, so the colours don't give the order away. */
export const tileColor = (position: number) => `hsl(${Math.round((position / TILE_TOTAL) * 330)} 72% 50%)`

export interface HuntRun {
  /** How many numbers have been found, so the one to find next is this plus one. */
  found: number
  mistakes: number
  /** When the last number was found, in ms after the start. Separates players who found the same amount. */
  timeMs: number
  /** Finished: found them all, or time ran out. */
  done: boolean
}

export const NEW_RUN: HuntRun = { found: 0, mistakes: 0, timeMs: 0, done: false }

/** Higher is better: furthest first, then who got there soonest, then fewest wrong taps. */
export function runScore(run: HuntRun): number {
  return run.found * 1e10 - Math.min(run.timeMs, 999_999) * 10 - Math.min(run.mistakes, 9)
}

export const seconds = (ms: number) => (ms / 1000).toFixed(1)
