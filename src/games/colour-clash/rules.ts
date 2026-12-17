import { seededRandom } from '../../shared/random'

export const SECONDS_OPTIONS = [30, 45, 60] as const
/** After a wrong tap the board is frozen this long, so tapping wildly doesn't pay. */
export const WRONG_TAP_FREEZE_MS = 400

export interface ClashMode {
  seconds: number
}

export const DEFAULT_CLASH_MODE: ClashMode = { seconds: 30 }

export function toClashMode(mode: Record<string, unknown>): ClashMode {
  return { seconds: (SECONDS_OPTIONS as readonly number[]).includes(mode.seconds as number) ? (mode.seconds as number) : DEFAULT_CLASH_MODE.seconds }
}

export const COLOURS = [
  { name: 'RED', hex: '#ef4444' },
  { name: 'BLUE', hex: '#3b82f6' },
  { name: 'GREEN', hex: '#22c55e' },
  { name: 'YELLOW', hex: '#facc15' },
  { name: 'PURPLE', hex: '#a855f7' },
  { name: 'ORANGE', hex: '#f97316' },
] as const

export interface Question {
  /** The word written, as an index into COLOURS. */
  word: number
  /** The colour it is written in. This is the answer. */
  ink: number
  /** The four buttons, as indexes into COLOURS. */
  options: number[]
}

/** Question number `step` for a seed. Everyone with the same seed gets the same ones. */
export function questionFor(seed: number, step: number): Question {
  const random = seededRandom(seed * 17 + step * 104729)
  const word = Math.floor(random() * COLOURS.length)
  // Mostly the word and the ink disagree, which is the point; now and then they match so it can't be assumed.
  const ink = random() < 0.85 ? (word + 1 + Math.floor(random() * (COLOURS.length - 1))) % COLOURS.length : word
  const others = COLOURS.map((_, i) => i).filter((i) => i !== ink)
  for (let i = others.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    ;[others[i], others[j]] = [others[j], others[i]]
  }
  const options = [ink, ...others.slice(0, 3)]
  for (let i = options.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    ;[options[i], options[j]] = [options[j], options[i]]
  }
  return { word, ink, options }
}
