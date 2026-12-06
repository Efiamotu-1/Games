import { seededRandom } from '../../shared/random'
import { SEED_WORDS } from './seeds'

export const RACK_SIZE = 9
export const MIN_WORD_LENGTH = 3

/** Extra points for a word the daily theme asked for. */
export const THEME_BONUS = 3
/** Extra points for a word nobody else in the room found. */
export const UNIQUE_BONUS = 2

/** One point per letter: a 3 letter word is worth 3, an 8 letter word is worth 8. */
export function pointsFor(word: string): number {
  return word.length >= MIN_WORD_LENGTH ? word.length : 0
}

const VOWELS = 'aaaaaaaaeeeeeeeeeeeiiiiiiiooooooouuu'
const CONSONANTS = 'bbccddddffgggghhjkllllmmnnnnnnppqrrrrrrssssssttttttvwwxyyz'

export interface Rack {
  /** The nine letters, in the order the tiles are laid out. */
  letters: string[]
  /** The word the rack was built around, so a long word always exists. */
  seedWord: string
}

function shuffled<T>(items: T[], random: () => number): T[] {
  const copy = [...items]
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    ;[copy[i], copy[j]] = [copy[j], copy[i]]
  }
  return copy
}

/** The same seed always gives the same rack, so everyone in a room (or playing the daily rack) gets the same letters. */
export function makeRack(seed: number): Rack {
  const random = seededRandom(seed)
  const seedWord = SEED_WORDS[Math.floor(random() * SEED_WORDS.length)]
  const letters = seedWord.split('')
  while (letters.length < RACK_SIZE) {
    const pool = random() < 0.4 ? VOWELS : CONSONANTS
    letters.push(pool[Math.floor(random() * pool.length)])
  }
  return { letters: shuffled(letters, random), seedWord }
}

/** A rack made of exactly these letters (used for the AI generated daily rack). */
export function rackFromLetters(letters: string, seedWord: string): Rack {
  return { letters: letters.toLowerCase().split(''), seedWord: seedWord.toLowerCase() }
}

export function randomSeed(): number {
  return Math.floor(Math.random() * 2 ** 31)
}

/** Rack for one round of a room. The room stores one base seed, and each round derives its own. */
export function rackForRound(baseSeed: number, round: number): Rack {
  return makeRack(baseSeed + round * 7919)
}

/** The rack for a round of a room: the stored letters, or (for a room started before they were stored) derived. */
export function rackFor(payload: { seed: number; racks?: { letters: string; seedWord: string }[] }, round: number): Rack {
  const stored = payload.racks?.[round - 1]
  return stored ? rackFromLetters(stored.letters, stored.seedWord) : rackForRound(payload.seed, round)
}

function counts(letters: string[] | string): Map<string, number> {
  const map = new Map<string, number>()
  for (const ch of letters) map.set(ch, (map.get(ch) ?? 0) + 1)
  return map
}

/** True when the word can be spelled with the rack, using each tile at most once. */
export function canMake(word: string, rack: string[]): boolean {
  const available = counts(rack)
  for (const ch of word) {
    const left = available.get(ch) ?? 0
    if (left === 0) return false
    available.set(ch, left - 1)
  }
  return true
}

/** Every dictionary word the rack can make, best first. */
export function findAll(rack: string[], dictionary: Set<string>): string[] {
  const available = counts(rack)
  const found: string[] = []
  for (const word of dictionary) {
    if (word.length > rack.length) continue
    const used = new Map<string, number>()
    let ok = true
    for (const ch of word) {
      const n = (used.get(ch) ?? 0) + 1
      if (n > (available.get(ch) ?? 0)) {
        ok = false
        break
      }
      used.set(ch, n)
    }
    if (ok) found.push(word)
  }
  return found.sort((a, b) => pointsFor(b) - pointsFor(a) || a.localeCompare(b))
}

/** Points for a list of words. Words that can't be made from the rack, are too short, or repeat count for nothing. */
export function scoreWords(words: string[], rack: string[], themeWords: ReadonlySet<string> = new Set()): number {
  let total = 0
  for (const word of new Set(words)) {
    if (word.length < MIN_WORD_LENGTH || !canMake(word, rack)) continue
    total += pointsFor(word) + (themeWords.has(word) ? THEME_BONUS : 0)
  }
  return total
}

/** Words from `words` that no other player in `others` also found. */
export function uniqueWords(words: string[], others: string[][]): string[] {
  const taken = new Set(others.flat())
  return [...new Set(words)].filter((w) => !taken.has(w))
}

export interface Tier {
  name: string
  /** Smallest share of the rack's possible points needed. */
  from: number
}

export const TIERS: Tier[] = [
  { name: 'Rookie', from: 0 },
  { name: 'Wordsmith', from: 0.06 },
  { name: 'Scribe', from: 0.12 },
  { name: 'Linguist', from: 0.2 },
  { name: 'Lexicon', from: 0.3 },
  { name: 'Wordmaster', from: 0.45 },
]

export function tierFor(score: number, possible: number): { tier: Tier; next: Tier | null } {
  const share = possible > 0 ? score / possible : 0
  let index = 0
  TIERS.forEach((t, i) => {
    if (share >= t.from) index = i
  })
  return { tier: TIERS[index], next: TIERS[index + 1] ?? null }
}
