import { CODE, FACTS, NIGERIA, PROVERBS, SENTENCES, TWISTERS, WORDS } from './content'
import { DEFAULT_TEXT_LENGTH, DEFAULT_TEXT_TYPE, TEXT_LENGTHS, TEXT_TYPES, type TextLength, type TextType } from './types'

const BANKS = {
  sentences: SENTENCES,
  proverbs: PROVERBS,
  facts: FACTS,
  nigeria: NIGERIA,
  twisters: TWISTERS,
  code: CODE,
} as const

const pick = <T>(items: readonly T[]): T => items[Math.floor(Math.random() * items.length)]
const between = (min: number, max: number) => min + Math.floor(Math.random() * (max - min + 1))

/** Entries used lately on this device, so back-to-back passages feel different. */
const recent: string[] = []

function pickFresh(bank: readonly string[], used: string[]): string {
  // Never twice in one passage (unless the whole bank is used up), and preferably not one seen lately.
  const left = bank.filter((entry) => !used.includes(entry))
  const unseen = left.filter((entry) => !recent.includes(entry))
  const entry = pick(unseen.length > 0 ? unseen : left.length > 0 ? left : bank)
  recent.push(entry)
  if (recent.length > 60) recent.shift()
  return entry
}

function randomWord(): string {
  return pick(WORDS)
}

/** Prices, dates, times, codes and the like, generated fresh every time. */
function randomFigure(): string {
  const makers: (() => string)[] = [
    () => `N${between(1, 999)},${String(between(0, 999)).padStart(3, '0')}`,
    () => `${between(1, 28)}/${between(1, 12)}/${between(1990, 2035)}`,
    () => `${between(0, 23)}:${String(between(0, 59)).padStart(2, '0')}`,
    () => `${between(1, 99)}% off`,
    () => `#${between(1000, 99999)}`,
    () => `${between(2, 99)} x ${between(2, 99)} = ?`,
    () => `+234-${between(700, 919)}-${between(100, 999)}-${between(1000, 9999)}`,
    () => `${pick(['A', 'B', 'K', 'Q', 'Z'])}${between(10, 99)}-${pick(['XY', 'LG', 'AB', 'JN'])}${between(100, 999)}`,
    () => `(${between(1, 50)} + ${between(1, 50)}) * ${between(2, 9)}`,
    () => `user_${between(1, 999)}@mail.test`,
  ]
  return pick(makers)()
}

/** A new passage of about the requested size. Most types combine several entries, so repeats are rare. */
export function buildPassage(type: TextType = DEFAULT_TEXT_TYPE, length: TextLength = DEFAULT_TEXT_LENGTH): string {
  const actual = type === 'mixed' ? pick(TEXT_TYPES.filter((t) => t.id !== 'mixed')).id : type
  const goal = TEXT_LENGTHS.find((l) => l.id === length)?.chars ?? TEXT_LENGTHS[0].chars
  const parts: string[] = []
  let size = 0
  while (size < goal) {
    const part =
      actual === 'words' ? randomWord() : actual === 'numbers' ? randomFigure() : pickFresh(BANKS[actual as keyof typeof BANKS], parts)
    parts.push(part)
    size += part.length + 1
  }
  return parts.join(' ')
}
