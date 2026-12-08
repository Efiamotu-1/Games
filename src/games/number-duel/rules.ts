import { seededRandom } from '../../shared/random'

export const ROUND_SECONDS = 20
export const ROUND_OPTIONS = [5, 10, 15, 20] as const
/** How long a wrong answer locks the box, so guessing number after number doesn't pay. */
export const LOCK_SECONDS = 2

export interface NumberDuelMode {
  totalRounds: number
}

export const DEFAULT_NUMBERDUEL_MODE: NumberDuelMode = { totalRounds: 10 }

export function toNumberDuelMode(mode: Record<string, unknown>): NumberDuelMode {
  const valid = (ROUND_OPTIONS as readonly number[]).includes(mode.totalRounds as number)
  return { totalRounds: valid ? (mode.totalRounds as number) : DEFAULT_NUMBERDUEL_MODE.totalRounds }
}

/** Stored in rooms.round_payload: every device works out the same questions from the seed. */
export interface NumberDuelPayload {
  seed: number
}

export function newNumberDuelPayload(): NumberDuelPayload {
  return { seed: Math.floor(Math.random() * 2 ** 31) }
}

export interface Question {
  text: string
  answer: number
  level: 'Easy' | 'Medium' | 'Hard'
}

/** Answers are always whole numbers of zero or more, so a phone's number pad is enough. */
export function questionFor(seed: number, round: number, totalRounds: number): Question {
  const random = seededRandom(seed + round * 7919)
  const between = (low: number, high: number) => low + Math.floor(random() * (high - low + 1))
  const kind = between(0, 2)
  // The game gets harder by thirds.
  const progress = (round - 1) / totalRounds

  if (progress < 1 / 3) {
    const a = between(6, 49)
    const b = between(3, 39)
    if (kind === 0) return { level: 'Easy', text: `${a} + ${b}`, answer: a + b }
    if (kind === 1) return { level: 'Easy', text: `${a + b} − ${b}`, answer: a }
    const x = between(2, 9)
    const y = between(2, 9)
    return { level: 'Easy', text: `${x} × ${y}`, answer: x * y }
  }

  if (progress < 2 / 3) {
    if (kind === 0) {
      const a = between(12, 29)
      const b = between(3, 9)
      return { level: 'Medium', text: `${a} × ${b}`, answer: a * b }
    }
    if (kind === 1) {
      const b = between(3, 12)
      const answer = between(6, 19)
      return { level: 'Medium', text: `${b * answer} ÷ ${b}`, answer }
    }
    const a = between(45, 189)
    const b = between(26, 98)
    return { level: 'Medium', text: `${a} + ${b}`, answer: a + b }
  }

  const a = between(6, 19)
  const b = between(4, 12)
  const c = between(11, 59)
  if (kind === 0) return { level: 'Hard', text: `${a} × ${b} + ${c}`, answer: a * b + c }
  if (kind === 1) {
    const x = between(13, 29)
    const y = between(11, 19)
    return { level: 'Hard', text: `${x} × ${y}`, answer: x * y }
  }
  return { level: 'Hard', text: `${c} + ${a} × ${b}`, answer: c + a * b }
}

export function isCorrect(question: Question, typed: string): boolean {
  return /^\d+$/.test(typed.trim()) && Number(typed) === question.answer
}

const PLACE_POINTS = [100, 75, 50, 25]

/** 100 for the first right answer, then 75, 50, and 25 for everyone after that. `place` counts from 0. */
export function placePoints(place: number): number {
  return PLACE_POINTS[Math.min(place, PLACE_POINTS.length - 1)]
}

/** Alone there is nobody to beat: 10 for getting it, and up to 10 more for getting it quickly. */
export function soloPoints(secondsLeft: number): number {
  return 10 + Math.round((Math.max(0, Math.min(ROUND_SECONDS, secondsLeft)) / ROUND_SECONDS) * 10)
}
