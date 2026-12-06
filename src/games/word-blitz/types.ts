export const ROUND_COUNT_OPTIONS = [1, 3, 5] as const
export const ROUND_SECOND_OPTIONS = [60, 90, 120] as const

export interface BlitzMode {
  totalRounds: number
  roundSeconds: number
}

export const DEFAULT_BLITZ_MODE: BlitzMode = { totalRounds: 3, roundSeconds: 60 }

export function toBlitzMode(mode: Record<string, unknown>): BlitzMode {
  const rounds = (ROUND_COUNT_OPTIONS as readonly number[]).includes(mode.totalRounds as number)
    ? (mode.totalRounds as number)
    : DEFAULT_BLITZ_MODE.totalRounds
  const seconds = (ROUND_SECOND_OPTIONS as readonly number[]).includes(mode.roundSeconds as number)
    ? (mode.roundSeconds as number)
    : DEFAULT_BLITZ_MODE.roundSeconds
  return { totalRounds: rounds, roundSeconds: seconds }
}

/** Stored on the room. Every round's rack is derived from this one seed. */
export interface BlitzPayload {
  seed: number
  /**
   * The actual letters of every round, fixed when the game starts. Devices play and score from these rather than
   * working them out again, so they can't disagree about what the letters were.
   */
  racks?: { letters: string; seedWord: string }[]
  /** Each finished round's scores, frozen when the round ended so everyone (and the leaderboard) sees the same. */
  rounds?: FrozenRounds
}

/** Round number -> player id -> what that player scored. */
export type FrozenRounds = Record<string, Record<string, FrozenEntry>>

export interface FrozenEntry {
  score: number
  words: string[]
  unique: string[]
  /** False when the player handed in nothing for the round. */
  submitted: boolean
}

export function isBlitzPayload(value: unknown): value is BlitzPayload {
  return !!value && typeof value === 'object' && typeof (value as BlitzPayload).seed === 'number'
}
