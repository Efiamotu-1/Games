import type { Player, RaceProgress } from '../../shared/types'
import { wordsByRound } from './blitzApi'
import { UNIQUE_BONUS, canMake, MIN_WORD_LENGTH, pointsFor, rackFor, scoreWords, uniqueWords } from './rules'
import type { BlitzPayload, FrozenEntry, FrozenRounds } from './types'

export interface Standing {
  player: Player
  /** Points from rounds that have been scored. */
  total: number
  /** Points from the round being looked at, with the unique bonus. */
  roundScore: number
  roundWords: string[]
  roundUnique: string[]
  submitted: boolean
}

/** What each player scored in one round, worked out from the words they handed in. */
export function scoreRound(players: Player[], progress: RaceProgress[], payload: BlitzPayload, round: number): Record<string, FrozenEntry> {
  const rack = rackFor(payload, round).letters
  const submissions = new Map(progress.map((p) => [p.playerId, wordsByRound(p.result, payload.seed)]))
  // Only words the rack can actually make count, whatever a device sent.
  const valid = new Map<string, string[]>()
  for (const player of players) {
    const words = submissions.get(player.id)?.[String(round)]
    if (words) valid.set(player.id, [...new Set(words.filter((w) => w.length >= MIN_WORD_LENGTH && canMake(w, rack)))])
  }
  const out: Record<string, FrozenEntry> = {}
  for (const player of players) {
    const words = valid.get(player.id)
    if (!words) {
      out[player.id] = { score: 0, words: [], unique: [], submitted: false }
      continue
    }
    const others = [...valid.entries()].filter(([id]) => id !== player.id).map(([, w]) => w)
    const unique = valid.size >= 2 ? uniqueWords(words, others) : []
    out[player.id] = {
      score: scoreWords(words, rack) + unique.length * UNIQUE_BONUS,
      words: [...words].sort((a, b) => pointsFor(b) - pointsFor(a) || a.localeCompare(b)),
      unique,
      submitted: true,
    }
  }
  return out
}

/**
 * Scores every round up to `upTo`. A round that has been frozen into the room is used exactly as saved, so every
 * device (and the leaderboard) shows the same numbers; only the round still in progress is worked out live.
 */
export function computeStandings(players: Player[], progress: RaceProgress[], payload: BlitzPayload, upTo: number): Standing[] {
  const frozen: FrozenRounds = payload.rounds ?? {}
  const standings = new Map<string, Standing>(
    players.map((player) => [player.id, { player, total: 0, roundScore: 0, roundWords: [], roundUnique: [], submitted: false }]),
  )
  for (let round = 1; round <= upTo; round++) {
    const entries = frozen[String(round)] ?? scoreRound(players, progress, payload, round)
    for (const player of players) {
      const entry = standings.get(player.id)!
      const result = entries[player.id]
      if (!result) continue
      entry.total += result.score
      if (round === upTo) {
        entry.roundScore = result.score
        entry.roundWords = result.words
        entry.roundUnique = result.unique
        entry.submitted = result.submitted
      }
    }
  }
  return [...standings.values()]
}

/** The payload with this round's scores frozen in, for saving to the room when the round is over. */
export function freezeRound(payload: BlitzPayload, round: number, standings: Standing[]): BlitzPayload {
  const entries: Record<string, FrozenEntry> = {}
  for (const s of standings) {
    entries[s.player.id] = { score: s.roundScore, words: s.roundWords, unique: s.roundUnique, submitted: s.submitted }
  }
  return { ...payload, rounds: { ...payload.rounds, [String(round)]: entries } }
}

