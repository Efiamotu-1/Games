import { seededRandom } from '../../shared/random'

export const SECONDS_OPTIONS = [30, 45, 60] as const
export const LEVELS = [1, 2, 3] as const
export const LEVEL_LABELS: Record<number, string> = { 1: 'Easy', 2: 'Medium', 3: 'Hard' }
/** After a wrong answer the board is frozen this long, so guessing wildly doesn't pay. */
export const WRONG_FREEZE_MS = 500

export interface MathMode {
  seconds: number
  level: number
}

export const DEFAULT_MATH_MODE: MathMode = { seconds: 45, level: 2 }

export function toMathMode(mode: Record<string, unknown>): MathMode {
  return {
    seconds: (SECONDS_OPTIONS as readonly number[]).includes(mode.seconds as number) ? (mode.seconds as number) : DEFAULT_MATH_MODE.seconds,
    level: (LEVELS as readonly number[]).includes(mode.level as number) ? (mode.level as number) : DEFAULT_MATH_MODE.level,
  }
}

export interface Chain {
  start: number
  steps: { op: '+' | '−' | '×'; n: number }[]
  answer: number
}

/**
 * Puzzle number `step` for a seed: a starting number and a few operations to run through in order, e.g.
 * 7 +5 ×2 −4. Everyone with the same seed gets the same ones. The running total never goes below zero, so the
 * answer is always a plain number to type. Chains get longer as the run goes on.
 */
export function chainFor(seed: number, step: number, level: number): Chain {
  const random = seededRandom(seed * 13 + step * 6151)
  const length = Math.min(5, 1 + level + Math.floor(step / 4))
  const start = 2 + Math.floor(random() * (8 + level * 5))
  let value = start
  const steps: Chain['steps'] = []
  for (let i = 0; i < length; i++) {
    const roll = random()
    const small = 9 + level * 5
    if (roll < 0.4 || (roll >= 0.75 && value * 2 > 200)) {
      const n = 1 + Math.floor(random() * small)
      steps.push({ op: '+', n })
      value += n
    } else if (roll < 0.75 && value > 1) {
      const n = 1 + Math.floor(random() * Math.min(small, value))
      steps.push({ op: '−', n })
      value -= n
    } else {
      const n = 2 + Math.floor(random() * (level === 1 ? 2 : 3))
      if (value * n > 200) {
        steps.push({ op: '+', n: 3 })
        value += 3
      } else {
        steps.push({ op: '×', n })
        value *= n
      }
    }
  }
  return { start, steps, answer: value }
}
