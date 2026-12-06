export const CATEGORIES = ['Animal', 'Person', 'Place', 'Food', 'Object'] as const
export type SecretCategory = (typeof CATEGORIES)[number]

export const ROUND_OPTIONS = [1, 2, 3] as const
export const LIMIT_OPTIONS = [10, 15, 20] as const

export interface TwentyQMode {
  /** How many times each player takes a turn as the thinker. */
  rounds: number
  /** Yes/no questions allowed before only final guesses remain. */
  limit: number
}

export const DEFAULT_TWENTYQ_MODE: TwentyQMode = { rounds: 1, limit: 20 }

export function toTwentyQMode(mode: Record<string, unknown>): TwentyQMode {
  const rounds = (ROUND_OPTIONS as readonly number[]).includes(mode.rounds as number)
    ? (mode.rounds as number)
    : DEFAULT_TWENTYQ_MODE.rounds
  const limit = (LIMIT_OPTIONS as readonly number[]).includes(mode.limit as number)
    ? (mode.limit as number)
    : DEFAULT_TWENTYQ_MODE.limit
  return { rounds, limit }
}

export type Answer = 'yes' | 'no' | 'sometimes'

export interface LogEntry {
  askerId: string
  kind: 'question' | 'guess'
  text: string
  /** Questions: the thinker's answer. Guesses: yes means correct. */
  answer: Answer
}

export interface Pending {
  askerId: string
  kind: 'question' | 'guess'
  text: string
}

/**
 * Stored in rooms.round_payload. The room's round_number is the round counter; the thinker is
 * order[(round - 1) % order.length]. Only one player writes at a time (the asker, then the thinker), and `v`
 * lets the server reject a write made against a stale copy.
 */
export interface TwentyQPayload {
  phase: 'secret' | 'asking' | 'reveal'
  v: number
  order: string[]
  totalRounds: number
  secret: string | null
  category: SecretCategory | null
  log: LogEntry[]
  pending: Pending | null
  /** Completed question/guess turns this round. Picks whose go it is to ask. */
  turn: number
  /** Wrong guesses made after the question limit ran out. */
  finalGuesses: number
  winnerId: string | null
  scores: Record<string, number>
}

export function newTwentyQPayload(): TwentyQPayload {
  return {
    phase: 'secret',
    v: 0,
    order: [],
    totalRounds: 0,
    secret: null,
    category: null,
    log: [],
    pending: null,
    turn: 0,
    finalGuesses: 0,
    winnerId: null,
    scores: {},
  }
}

export function isTwentyQPayload(value: unknown): value is TwentyQPayload {
  if (!value || typeof value !== 'object') return false
  const v = value as Partial<TwentyQPayload>
  return (v.phase === 'secret' || v.phase === 'asking' || v.phase === 'reveal') && Array.isArray(v.order) && Array.isArray(v.log)
}

export function questionsUsed(log: LogEntry[]): number {
  return log.filter((e) => e.kind === 'question').length
}

/** Players who ask this round: everyone but the thinker, who is still in the room. */
export function askersFor(order: string[], thinkerId: string, presentIds: string[]): string[] {
  return order.filter((id) => id !== thinkerId && presentIds.includes(id))
}

/** Points for whoever guesses it: more the sooner it is found. The thinker earns points by stumping. */
export function guesserPoints(used: number, limit: number): number {
  return Math.max(1, limit - used + 1)
}
export const STUMP_POINTS = 5

/** A few ideas for a thinker who is stuck. */
export const IDEAS: Record<SecretCategory, string[]> = {
  Animal: ['Elephant', 'Penguin', 'Octopus', 'Giraffe', 'Dolphin', 'Chameleon', 'Kangaroo', 'Owl', 'Hippo', 'Camel'],
  Person: ['Lionel Messi', 'Beyoncé', 'Albert Einstein', 'Burna Boy', 'Spider-Man', 'Michael Jackson', 'Serena Williams', 'Napoleon', 'Shrek', 'Wizkid'],
  Place: ['Lagos', 'The Eiffel Tower', 'Sahara Desert', 'Hospital', 'Airport', 'Mount Everest', 'Cinema', 'Market', 'The Moon', 'Beach'],
  Food: ['Jollof rice', 'Pizza', 'Suya', 'Banana', 'Ice cream', 'Pounded yam', 'Egg', 'Chocolate', 'Bread', 'Watermelon'],
  Object: ['Umbrella', 'Toothbrush', 'Mirror', 'Keyboard', 'Bicycle', 'Candle', 'Guitar', 'Scissors', 'Pillow', 'Refrigerator'],
}

export function randomIdea(category: SecretCategory): string {
  const list = IDEAS[category]
  return list[Math.floor(Math.random() * list.length)]
}

/** Lenient match so "the elephant" counts for "Elephant". Only used to hint to the thinker. */
export function normalise(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9 ]/g, '').replace(/^(the|a|an) /, '').trim()
}
