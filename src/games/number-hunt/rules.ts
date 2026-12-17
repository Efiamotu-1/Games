import { seededRandom } from '../../shared/random'

/** A game with no time limit still stops here, so a player who walks away can't hold up the room. */
export const NO_LIMIT_CAP_SECONDS = 120
/** After a wrong tap the board is frozen this long, so tapping wildly doesn't pay. */
export const WRONG_TAP_FREEZE_MS = 500

/** How many numbers are on the board: 1 to 9, 1 to 16 and so on. Each is a square grid. */
export const SIZE_OPTIONS = [9, 16, 25, 36, 49] as const
/** Seconds to pick from; 0 is no limit. */
export const SECONDS_OPTIONS = [15, 20, 25, 40, 60, 90, 0] as const
/** A fair time for a board of each size, used when the host changes the size. */
export const DEFAULT_SECONDS: Record<number, number> = { 9: 15, 16: 20, 25: 25, 36: 40, 49: 60 }
export const columnsFor = (size: number) => Math.round(Math.sqrt(size))

export interface HuntMode {
  /** Numbers on the board, 1 to this. */
  size: number
  /** Time to find them. 0 means no limit: the game runs until everyone has finished. */
  seconds: number
}

export const DEFAULT_HUNT_MODE: HuntMode = { size: 25, seconds: 25 }

export function toHuntMode(mode: Record<string, unknown>): HuntMode {
  const size = (SIZE_OPTIONS as readonly number[]).includes(mode.size as number) ? (mode.size as number) : DEFAULT_HUNT_MODE.size
  const seconds = (SECONDS_OPTIONS as readonly number[]).includes(mode.seconds as number) ? (mode.seconds as number) : DEFAULT_SECONDS[size]
  return { size, seconds }
}

export const roundMs = (mode: HuntMode) => (mode.seconds || NO_LIMIT_CAP_SECONDS) * 1000

/** The numbers 1 to `size` in a shuffled order. Everyone with the same seed gets the same grid. */
export function gridFor(seed: number, size: number): number[] {
  const random = seededRandom(seed)
  const tiles = Array.from({ length: size }, (_, i) => i + 1)
  for (let i = tiles.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    ;[tiles[i], tiles[j]] = [tiles[j], tiles[i]]
  }
  return tiles
}

/** A rainbow across the board, by position, so the colours don't give the order away. */
export const tileColor = (position: number, size: number) => `hsl(${Math.round((position / size) * 330)} 72% 50%)`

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
