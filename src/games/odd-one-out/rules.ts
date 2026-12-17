import { seededRandom } from '../../shared/random'

export const SECONDS_OPTIONS = [30, 45, 60] as const
export const LIVES_OPTIONS = [1, 3] as const
/** After a wrong tap the board is frozen this long, so tapping wildly doesn't pay. */
export const WRONG_TAP_FREEZE_MS = 500

export interface OddMode {
  seconds: number
  /** Wrong taps allowed. The run ends on the last one. */
  lives: number
}

export const DEFAULT_ODD_MODE: OddMode = { seconds: 30, lives: 1 }

export function toOddMode(mode: Record<string, unknown>): OddMode {
  return {
    seconds: (SECONDS_OPTIONS as readonly number[]).includes(mode.seconds as number) ? (mode.seconds as number) : DEFAULT_ODD_MODE.seconds,
    lives: (LIVES_OPTIONS as readonly number[]).includes(mode.lives as number) ? (mode.lives as number) : DEFAULT_ODD_MODE.lives,
  }
}

/** Rows and columns of the grid: 3, then a bigger one every three puzzles, up to 7. */
export const sideFor = (puzzle: number) => Math.min(7, 3 + Math.floor((puzzle - 1) / 3))

/** Pairs that look alike at a glance. */
const LOOKALIKES: [string, string][] = [
  ['😀', '😃'],
  ['🙂', '😊'],
  ['🐱', '🐈'],
  ['⭐', '🌟'],
  ['🔶', '🔸'],
  ['🕐', '🕑'],
  ['🍊', '🍑'],
  ['🌑', '🌚'],
  ['🔴', '🟠'],
  ['🧐', '🤓'],
  ['😠', '😡'],
  ['🐶', '🐕'],
]

export interface Puzzle {
  side: number
  /** Which cell, counting along the rows, is the odd one. */
  odd: number
  kind: 'shade' | 'hue' | 'emoji'
  /** What most cells show: a CSS colour, or an emoji. */
  normal: string
  different: string
}

/**
 * Puzzle number `puzzle` (1, 2, 3...) for a seed. Everyone with the same seed gets the same ones. They get harder:
 * a bigger grid, and the odd one closer to the rest.
 */
export function puzzleFor(seed: number, puzzle: number): Puzzle {
  const random = seededRandom(seed * 31 + puzzle * 7919)
  const side = sideFor(puzzle)
  const odd = Math.floor(random() * side * side)
  const kinds = ['shade', 'emoji', 'hue'] as const
  const kind = kinds[(puzzle - 1) % 3]
  const hue = Math.floor(random() * 360)

  if (kind === 'shade') {
    // The gap in lightness starts obvious and closes in to a few percent.
    const gap = Math.max(4, 24 - puzzle * 1.4) * (random() < 0.5 ? -1 : 1)
    return { side, odd, kind, normal: `hsl(${hue} 70% 50%)`, different: `hsl(${hue} 70% ${50 + gap}%)` }
  }
  if (kind === 'hue') {
    const gap = Math.max(6, 42 - puzzle * 2.5)
    return { side, odd, kind, normal: `hsl(${hue} 75% 52%)`, different: `hsl(${(hue + gap) % 360} 75% 52%)` }
  }
  const [a, b] = LOOKALIKES[Math.floor(random() * LOOKALIKES.length)]
  return random() < 0.5 ? { side, odd, kind, normal: a, different: b } : { side, odd, kind, normal: b, different: a }
}
