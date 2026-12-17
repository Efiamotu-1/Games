import { seededRandom } from '../../shared/random'
import { COUNTRIES, type Country } from './countries'

export const SECONDS_OPTIONS = [30, 45, 60] as const
export const KINDS = [
  { id: 'flags', label: 'Flags' },
  { id: 'capitals', label: 'Capitals' },
  { id: 'mixed', label: 'Mixed' },
] as const
export type Kind = (typeof KINDS)[number]['id']
/** After a wrong answer the board is frozen this long, so guessing wildly doesn't pay. */
export const WRONG_FREEZE_MS = 500

export interface FlagMode {
  seconds: number
  kind: Kind
}

export const DEFAULT_FLAG_MODE: FlagMode = { seconds: 45, kind: 'flags' }

export function toFlagMode(mode: Record<string, unknown>): FlagMode {
  return {
    seconds: (SECONDS_OPTIONS as readonly number[]).includes(mode.seconds as number) ? (mode.seconds as number) : DEFAULT_FLAG_MODE.seconds,
    kind: KINDS.some((k) => k.id === mode.kind) ? (mode.kind as Kind) : DEFAULT_FLAG_MODE.kind,
  }
}

export interface Question {
  /** What is asked about: a flag to name, or a country whose capital is wanted. */
  type: 'flag' | 'capital'
  country: Country
  /** Four answers, one of them right. */
  options: string[]
  answer: string
}

export const flagUrl = (code: string) => `https://flagcdn.com/w320/${code}.png`
/** The flag as an emoji, shown if the picture can't be loaded. */
export const flagEmoji = (code: string) => [...code.toUpperCase()].map((c) => String.fromCodePoint(0x1f1e6 + c.charCodeAt(0) - 65)).join('')

/** Question number `step` for a seed. Everyone with the same seed gets the same ones. */
export function questionFor(seed: number, step: number, kind: Kind): Question {
  const random = seededRandom(seed * 19 + step * 15731)
  const country = COUNTRIES[Math.floor(random() * COUNTRIES.length)]
  const type = kind === 'mixed' ? (random() < 0.5 ? 'flag' : 'capital') : kind === 'flags' ? 'flag' : 'capital'
  const label = (c: Country) => (type === 'flag' ? c.name : c.capital)
  const pool = COUNTRIES.filter((c) => c.code !== country.code)
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    ;[pool[i], pool[j]] = [pool[j], pool[i]]
  }
  const options = [country, ...pool.slice(0, 3)].map(label)
  for (let i = options.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    ;[options[i], options[j]] = [options[j], options[i]]
  }
  return { type, country, options, answer: label(country) }
}
