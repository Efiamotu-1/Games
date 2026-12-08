export const TURN_OPTIONS = [1, 2, 3] as const

export interface LiarsMode {
  /** How many times each player makes a claim. */
  rounds: number
}

export const DEFAULT_LIARS_MODE: LiarsMode = { rounds: 1 }

export function toLiarsMode(mode: Record<string, unknown>): LiarsMode {
  const valid = (TURN_OPTIONS as readonly number[]).includes(mode.rounds as number)
  return { rounds: valid ? (mode.rounds as number) : DEFAULT_LIARS_MODE.rounds }
}

export type Verdict = 'truth' | 'lie'

/**
 * Stored in rooms.round_payload. The room's round_number is the turn counter; the speaker is
 * order[(turn - 1) % order.length]. Votes are kept apart, one row per player, so voting at once can't clash.
 */
export interface LiarsPayload {
  phase: 'claim' | 'voting' | 'reveal'
  /** Rejects a write made against a stale copy. */
  v: number
  order: string[]
  totalTurns: number
  /** What the speaker has been told to do this turn. */
  card: Verdict
  prompt: string
  /** The speaker has used their one change of topic this turn. */
  swapped: boolean
  claim: string | null
  /** The votes as counted, filled in at the reveal. */
  votes: Record<string, Verdict>
  scores: Record<string, number>
}

export const PROMPTS = [
  'The strangest thing you have ever eaten',
  'A time you got into trouble at school',
  'Someone famous you have met or seen',
  'Your most embarrassing moment',
  'A talent nobody here knows about',
  'The longest you have gone without sleep',
  'An animal that has chased you',
  'Something you broke and never owned up to',
  'The worst job or chore you have ever done',
  'A prize or competition you have won',
  'A time you got completely lost',
  'The most money you have ever lost or found',
  'Something you believed as a child for far too long',
  'A time you pretended to know someone',
  'The worst thing you have ever cooked',
  'A scary night you still remember',
  'An injury and how you got it',
  'A time you were on TV, radio or in a newspaper',
  'Something you are secretly afraid of',
  'The most awkward message you sent to the wrong person',
  'A lucky escape',
  'The silliest reason you have been late',
  'A gift you hated but pretended to love',
  'Something you did to impress a person you liked',
  'A time you were mistaken for someone else',
  'An unusual thing that happened to you while travelling',
  'A habit you would not want people to know about',
  'The longest journey you have ever made',
  'A time you laughed at the worst possible moment',
  'Something you have collected',
]

/** A fresh turn: a new card, and a prompt that differs from the last one. */
export function newTurn(lastPrompt = ''): Pick<LiarsPayload, 'phase' | 'card' | 'prompt' | 'swapped' | 'claim' | 'votes'> {
  const choices = PROMPTS.filter((p) => p !== lastPrompt)
  return {
    phase: 'claim',
    card: Math.random() < 0.5 ? 'truth' : 'lie',
    prompt: choices[Math.floor(Math.random() * choices.length)],
    swapped: false,
    claim: null,
    votes: {},
  }
}

export function newLiarsPayload(): LiarsPayload {
  return { ...newTurn(), v: 0, order: [], totalTurns: 0, scores: {} }
}

export function isLiarsPayload(value: unknown): value is LiarsPayload {
  const v = value as Partial<LiarsPayload> | null
  return !!v && (v.card === 'truth' || v.card === 'lie') && Array.isArray(v.order) && !!v.scores
}

/** A voter gets a point for being right. The speaker gets a point for each voter they fooled. */
export function scoreTurn(
  scores: Record<string, number>,
  speakerId: string,
  card: Verdict,
  votes: Record<string, Verdict>,
): Record<string, number> {
  const next = { ...scores }
  for (const [voterId, vote] of Object.entries(votes)) {
    const winner = vote === card ? voterId : speakerId
    next[winner] = (next[winner] ?? 0) + 1
  }
  return next
}
