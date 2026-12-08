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
  'The wildest rumour ever spread about you',
  'A time you were caught talking about someone who was right behind you',
  'The biggest lie you told your parents and got away with',
  'A time you waved back at someone who was not waving at you',
  'The strangest place you have ever fallen asleep',
  'A time you walked into the wrong house, room or car',
  'The most ridiculous thing you have cried about',
  'A time you answered a question in class with complete nonsense',
  'Something you did when you thought nobody was watching',
  'The worst haircut you have ever had',
  'A time your clothes betrayed you in public',
  'The funniest thing you have done while half asleep',
  'A time you pretended to be on a phone call to avoid someone',
  'The worst excuse you have ever given that somehow worked',
  'A time you were locked in or locked out',
  'The most expensive thing you have ever damaged',
  'A time you took something that was not yours by mistake',
  'The biggest crowd you have performed or spoken in front of',
  'A nickname you had and how you got it',
  'A time you won an argument you knew you were wrong about',
  'The strangest dream that felt completely real',
  'Something that happened to you that nobody believes',
  'A time you saw something you could not explain',
  'The closest you have come to being arrested or stopped by police',
  'A time you ran away from something that was not chasing you',
  'The weirdest compliment you have ever received',
  'A time you sent a voice note you instantly regretted',
  'The most embarrassing thing in your search history',
  'A time you were scammed or almost scammed',
  'Something you bought and immediately regretted',
  'The longest you have kept up a lie',
  'A time you faked being sick to skip something',
  'The most childish thing you still do',
  'A time you got a stranger\'s name or identity completely wrong',
  'The worst date or hangout you have ever been on',
  'A time you liked a very old photo by accident',
  'The oddest thing you have found in your food',
  'A time you gave someone completely wrong directions',
  'A food everyone loves that you secretly cannot stand',
  'A time you lost a fight with an animal or insect',
  'The most dramatic thing you did as a child',
  'A time you got blamed for something you did not do',
  'The strangest thing you have done for money',
  'A secret hiding place you had and what you kept there',
  'A time you were the only one who showed up in the wrong outfit',
  'The worst thing that happened to you during an exam',
  'A time you tripped or fell in front of a crowd',
  'A skill you claimed to have and then had to prove',
  'The most trouble a phone has ever got you into',
  'A time you ate something that was meant for someone else',
  'Your strangest encounter on public transport',
  'A time you stayed too long somewhere because you did not know how to leave',
  'The pettiest thing you have ever done',
  'A time you got the giggles at a serious event',
  'Something you did on a dare',
  'The worst surprise you have ever had',
  'A time your parents embarrassed you in front of friends',
  'The most unbelievable coincidence of your life',
  'A time you pretended to have watched or read something',
  'The biggest mistake you have made at work or school',
  'A time you helped a stranger in an unusual way',
  'The strangest thing a neighbour has ever done',
  'A time you were stranded with no money or no battery',
  'An odd superstition you actually follow',
  'A time you called a teacher or boss something you should not have',
  'The most unusual job you have ever been offered',
  'A party or wedding story you will never forget',
  'A time you tried to be romantic and it went badly',
  'The riskiest thing you have ever done',
  'Something you were really good at as a child',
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
