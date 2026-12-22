import { cleanTheme } from '../vote-game/ThemeField'
import { PUZZLES, type Kind, type Puzzle } from './puzzles'

export const ROUND_SECONDS = 30
/** When the first letter of each word is shown. */
export const HINT_SECONDS = 15
export const ROUND_OPTIONS = [5, 10, 15, 20] as const

export interface EmojiMode {
  totalRounds: number
  /** What the puzzles should be about. Empty means the built-in ones. */
  theme: string
}

export const DEFAULT_EMOJI_MODE: EmojiMode = { totalRounds: 10, theme: '' }

export function toEmojiMode(mode: Record<string, unknown>): EmojiMode {
  const valid = (ROUND_OPTIONS as readonly number[]).includes(mode.totalRounds as number)
  return { totalRounds: valid ? (mode.totalRounds as number) : DEFAULT_EMOJI_MODE.totalRounds, theme: cleanTheme(mode.theme) }
}

/** Stored in rooms.round_payload: the answers of this game's puzzles in order, one per round. */
export interface EmojiPayload {
  order: string[]
  /** Puzzles written for the room's theme. They are played first, then the built-in ones in `order`. */
  generated?: Puzzle[]
  theme?: string
  /** A theme was asked for but could not be used. */
  themeFailed?: boolean
}

/** Keeps only generated puzzles that are safe to show: real emoji, a plain answer, sensible sizes. */
export function cleanGenerated(value: unknown, label: string): Puzzle[] {
  if (!Array.isArray(value)) return []
  const out: Puzzle[] = []
  for (const p of value as Partial<Puzzle>[]) {
    if (!p || typeof p.emojis !== 'string' || typeof p.answer !== 'string') continue
    const emojis = p.emojis.trim()
    const answer = p.answer.replace(/\s+/g, ' ').trim()
    if (!emojis || emojis.length > 24 || /[a-z0-9]/i.test(emojis) || answer.length < 2 || answer.length > 50) continue
    const also = (Array.isArray(p.also) ? p.also : []).filter((a): a is string => typeof a === 'string' && a.trim().length > 0 && a.length <= 50).slice(0, 4)
    out.push({ kind: 'Word', emojis, answer, also, label })
  }
  return out
}

function shuffle<T>(list: T[]): T[] {
  const out = [...list]
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[out[i], out[j]] = [out[j], out[i]]
  }
  return out
}

/** Puzzles are named by kind and answer, as the same answer can be in two kinds. */
const idOf = (p: Puzzle) => `${p.kind}:${p.answer}`
const BY_ID = new Map(PUZZLES.map((p) => [idOf(p), p]))
const SEEN_KEY = 'party-arcade-emoji-seen'

/** Oldest first. */
function seen(): string[] {
  try {
    const list: unknown = JSON.parse(localStorage.getItem(SEEN_KEY) ?? '[]')
    return Array.isArray(list) ? (list as string[]) : []
  } catch {
    return []
  }
}

/** Notes that a puzzle has been shown on this device, so it isn't picked again for a long while. */
export function markSeen(puzzle: Puzzle): void {
  const id = idOf(puzzle)
  try {
    localStorage.setItem(SEEN_KEY, JSON.stringify([...seen().filter((other) => other !== id), id]))
  } catch {
    // Storage unavailable: puzzles may repeat sooner.
  }
}

/** Random puzzles, ones never seen on this device first, then those seen longest ago. */
export function pickPuzzles(count: number, kind: Kind | null = null): Puzzle[] {
  const history = seen()
  const pool = shuffle(PUZZLES.filter((p) => !kind || p.kind === kind))
  // The sort keeps the shuffled order among the unseen, which all count as -1.
  return pool.sort((a, b) => history.indexOf(idOf(a)) - history.indexOf(idOf(b))).slice(0, count)
}

export function newEmojiPayload(): EmojiPayload {
  return { order: pickPuzzles(Math.max(...ROUND_OPTIONS)).map(idOf) }
}

export function puzzleFor(payload: unknown, round: number): Puzzle | null {
  const p = payload as Partial<EmojiPayload> | null
  const themed = cleanGenerated(p?.generated, cleanTheme(p?.theme) || 'Themed')[round - 1]
  if (themed) return themed
  return Array.isArray(p?.order) ? (BY_ID.get(p.order[round - 1]) ?? null) : null
}

/** Ignores case, accents, punctuation, spaces and a leading "the". */
function plain(text: string): string {
  return text
    .normalize('NFD')
    .toLowerCase()
    .replace(/&/g, 'and')
    .replace(/^\s*the\s+/, '')
    .replace(/[^a-z0-9]/g, '')
}

/** Whether two strings differ by at most one wrong, missing or extra letter. */
function oneOff(a: string, b: string): boolean {
  if (Math.abs(a.length - b.length) > 1) return false
  let i = 0
  while (i < a.length && a[i] === b[i]) i++
  const skipA = a.length >= b.length ? 1 : 0
  const skipB = b.length >= a.length ? 1 : 0
  return a.slice(i + skipA) === b.slice(i + skipB)
}

/** A small typo is forgiven in longer answers. */
export function isCorrect(puzzle: Puzzle, guess: string): boolean {
  const typed = plain(guess)
  if (!typed) return false
  return [puzzle.answer, ...(puzzle.also ?? [])].map(plain).some((answer) => typed === answer || (answer.length >= 6 && oneOff(typed, answer)))
}

/** 10 for getting it, and up to 10 more for getting it quickly. */
export function pointsFor(secondsLeft: number): number {
  return 10 + Math.round((Math.max(0, Math.min(ROUND_SECONDS, secondsLeft)) / ROUND_SECONDS) * 10)
}

/** "The Lion King" becomes "T__ L___ K___". */
export function hintFor(answer: string): string {
  return answer
    .split(' ')
    .map((word) => word[0] + word.slice(1).replace(/[a-z0-9]/gi, '_'))
    .join(' ')
}
