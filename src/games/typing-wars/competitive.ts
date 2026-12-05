import { toTextLength, toTextType, type AttemptResult, type TestConfig } from './types'
import { raceScore } from './scoring'

export const RANKS = [
  { name: 'Rookie', icon: '🌱', min: 0 },
  { name: 'Bronze', icon: '🥉', min: 25 },
  { name: 'Silver', icon: '🥈', min: 40 },
  { name: 'Gold', icon: '🥇', min: 55 },
  { name: 'Platinum', icon: '💠', min: 70 },
  { name: 'Diamond', icon: '💎', min: 85 },
  { name: 'Master', icon: '👑', min: 100 },
  { name: 'Legend', icon: '🔥', min: 120 },
] as const

/** The tier a result earns, and the next one up with how far away it is. Based on accuracy-weighted WPM. */
export function rankFor(wpm: number, accuracy: number) {
  const score = Math.round(raceScore(wpm, accuracy))
  const index = RANKS.reduce((found, rank, i) => (score >= rank.min ? i : found), 0)
  const next = RANKS[index + 1]
  return { rank: RANKS[index], score, next: next ? { ...next, gap: next.min - score } : null }
}

/** Correct characters in a row, counting back from the cursor. */
export function currentCombo(target: string, typed: string): number {
  let n = 0
  while (n < typed.length && typed[typed.length - 1 - n] === target[typed.length - 1 - n]) n++
  return n
}

export function longestCombo(target: string, typed: string): number {
  let best = 0
  let run = 0
  for (let i = 0; i < typed.length; i++) {
    run = typed[i] === target[i] ? run + 1 : 0
    if (run > best) best = run
  }
  return best
}

/** Attempts are only comparable when they used the same kind of text, length and backspace rule. */
export function sameSettings(a: TestConfig, b: TestConfig): boolean {
  return (
    a.noBackspace === b.noBackspace &&
    toTextType(a.textType) === toTextType(b.textType) &&
    toTextLength(a.length) === toTextLength(b.length)
  )
}

export function bestFor(attempts: AttemptResult[], config: TestConfig): AttemptResult | null {
  return attempts
    .filter((a) => sameSettings(a.config, config))
    .reduce<AttemptResult | null>((best, a) => (!best || a.wpm > best.wpm ? a : best), null)
}

/** Rival races won in a row, newest first (the order attempts are stored in). */
export function winStreak(attempts: AttemptResult[]): number {
  let streak = 0
  for (const a of attempts) {
    if (a.beatRival === undefined) continue
    if (!a.beatRival) break
    streak++
  }
  return streak
}
