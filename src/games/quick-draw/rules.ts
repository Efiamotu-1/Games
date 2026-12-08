export const SECONDS_OPTIONS = [60, 80, 120] as const
export const ROUND_OPTIONS = [1, 2, 3] as const

export interface QuickDrawMode {
  /** Time to draw each word. */
  seconds: number
  /** How many times each player draws. */
  rounds: number
}

export const DEFAULT_QUICKDRAW_MODE: QuickDrawMode = { seconds: 80, rounds: 2 }

export function toQuickDrawMode(mode: Record<string, unknown>): QuickDrawMode {
  const seconds = (SECONDS_OPTIONS as readonly number[]).includes(mode.seconds as number)
    ? (mode.seconds as number)
    : DEFAULT_QUICKDRAW_MODE.seconds
  const rounds = (ROUND_OPTIONS as readonly number[]).includes(mode.rounds as number)
    ? (mode.rounds as number)
    : DEFAULT_QUICKDRAW_MODE.rounds
  return { seconds, rounds }
}

export const CHOOSE_SECONDS = 15
export const REVEAL_SECONDS = 7
/** The host's device moves the game on; everyone else steps in this much later if it hasn't. */
export const FALLBACK_SECONDS = 3

/** Stored in rooms.round_payload. The room's round_number is the turn; the artist is order[(turn - 1) % order.length]. */
export interface QuickDrawPayload {
  phase: 'choose' | 'draw' | 'reveal'
  order: string[]
  totalTurns: number
  /** The words the artist picks from. */
  choices: string[]
  word: string | null
  /** When this phase runs out, on the server's clock. */
  endsAt: number
  scores: Record<string, number>
  /** Points won in the turn just finished. */
  gained: Record<string, number>
  used: string[]
}

export function newQuickDrawPayload(): QuickDrawPayload {
  return { phase: 'choose', order: [], totalTurns: 0, choices: [], word: null, endsAt: 0, scores: {}, gained: {}, used: [] }
}

export function isQuickDrawPayload(value: unknown): value is QuickDrawPayload {
  if (!value || typeof value !== 'object') return false
  const v = value as Partial<QuickDrawPayload>
  return (v.phase === 'choose' || v.phase === 'draw' || v.phase === 'reveal') && Array.isArray(v.order) && Array.isArray(v.choices)
}

/** A player's row in race_progress once they have guessed the word. `turnKey` ignores rows from earlier turns. */
export interface Solve {
  turnKey: string
  /** Time left when they got it, from 0 to 1. */
  left: number
}

export function isSolveFor(value: unknown, turnKey: string): value is Solve {
  return !!value && typeof value === 'object' && (value as Solve).turnKey === turnKey
}

/** Guessers get 50 to 100, more for being quick. The artist gets 25 for each player who got it. */
export function turnPoints(artistId: string, solves: { playerId: string; left: number }[]): Record<string, number> {
  const points: Record<string, number> = {}
  for (const s of solves) points[s.playerId] = 50 + Math.round(50 * Math.min(1, Math.max(0, s.left)))
  if (solves.length > 0) points[artistId] = 25 * solves.length
  return points
}

function normalise(s: string): string {
  return s.toLowerCase().trim().replace(/^(a|an|the) /, '').replace(/[^a-z0-9]/g, '')
}

/** `answers` are the word and any other names that count for it. */
export function isRightGuess(guess: string, answers: string[]): boolean {
  const g = normalise(guess)
  return answers.map(normalise).some((w) => g === w || g === `${w}s` || g === `${w}es` || (w.endsWith('y') && g === `${w.slice(0, -1)}ies`))
}
