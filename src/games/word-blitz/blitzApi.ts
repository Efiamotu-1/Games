import { supabase } from '../../shared/supabase'
import { START_COUNTDOWN_SECONDS } from '../../shared/roomApi'
import { serverNow, syncServerTime } from '../../shared/serverTime'
import { randomSeed, rackForRound } from './rules'
import { toBlitzMode } from './types'
import type { BlitzPayload } from './types'

/** The start moment on the server's clock, so every device counts down to the same instant. */
async function futureStartTime(): Promise<string> {
  await syncServerTime()
  return new Date(serverNow() + START_COUNTDOWN_SECONDS * 1000).toISOString()
}

export function newBlitzPayload(): BlitzPayload {
  return { seed: randomSeed() }
}

/** Starts round 1 with a fresh rack seed. Clears the last game's words first so they can't show up in this one. */
export async function startWordBlitz(code: string, payload: BlitzPayload): Promise<void> {
  // Fix every round's letters now, so nothing later has to work them out again.
  const { data: roomRow } = await supabase.from('rooms').select('mode').eq('code', code).maybeSingle()
  const { totalRounds } = toBlitzMode((roomRow?.mode as Record<string, unknown> | null) ?? {})
  const racks = Array.from({ length: totalRounds }, (_, i) => {
    const rack = rackForRound(payload.seed, i + 1)
    return { letters: rack.letters.join(''), seedWord: rack.seedWord }
  })
  payload = { seed: payload.seed, racks }
  const { error: clearError } = await supabase.from('race_progress').delete().eq('room_code', code)
  if (clearError) throw clearError
  const { error } = await supabase
    .from('rooms')
    .update({ status: 'in-game', round_payload: payload, started_at: await futureStartTime(), round_number: 1, eliminated_ids: [] })
    .eq('code', code)
  if (error) throw error
}

/** Moves to the next round. `expectedRound` means only the first client to try has any effect. */
export async function advanceBlitzRound(code: string, expectedRound: number, payload: BlitzPayload): Promise<void> {
  const { error } = await supabase
    .from('rooms')
    // The payload carries the scores of the rounds so far, frozen, so every device shows the same numbers.
    .update({ round_payload: payload, started_at: await futureStartTime(), round_number: expectedRound + 1 })
    .eq('code', code)
    .eq('round_number', expectedRound)
    .eq('status', 'in-game')
  if (error) throw error
}

/** Ends the game. Returns false if another client already did, so only one of them records the results. */
export async function finishWordBlitz(code: string, expectedRound: number, payload: BlitzPayload): Promise<boolean> {
  const { data, error } = await supabase
    .from('rooms')
    .update({ status: 'finished', round_payload: payload })
    .eq('code', code)
    .eq('round_number', expectedRound)
    .eq('status', 'in-game')
    .select('code')
  if (error) throw error
  return !!data && data.length > 0
}

/** Shares the player's running score during a round so everyone sees the live board. Never touches their words. */
export async function pushLiveScore(roomCode: string, playerId: string, score: number, wordCount: number, round: number): Promise<void> {
  const { error } = await supabase
    .from('race_progress')
    // `accuracy` holds the round the score belongs to, so last round's leftover score is never shown as this round's.
    .upsert({ player_id: playerId, room_code: roomCode, chars_typed: score, wpm: wordCount, accuracy: round, updated_at: new Date().toISOString() })
  if (error) throw error
}

interface StoredResult {
  /** Which game these words belong to (its seed). The table can't be cleared between games, so rows are labelled. */
  game?: number
  blitz?: Record<string, string[]>
}

/** Records the words a player found in a round of this game. Earlier rounds of the same game are kept. */
export async function submitRoundWords(roomCode: string, playerId: string, game: number, round: number, words: string[]): Promise<void> {
  const { data } = await supabase.from('race_progress').select('result').eq('player_id', playerId).maybeSingle()
  const stored = (data?.result ?? {}) as StoredResult
  // Words left over from an earlier game in this room are ignored, never mixed in.
  const previous = stored.game === game ? (stored.blitz ?? {}) : {}
  // Already handed in during this game (a retry or a reload): keep what the player really submitted.
  if (previous[String(round)]) return
  const { error } = await supabase.from('race_progress').upsert({
    player_id: playerId,
    room_code: roomCode,
    result: { game, blitz: { ...previous, [round]: words } },
    updated_at: new Date().toISOString(),
  })
  if (error) throw error
}

/** What a player has submitted in this game, by round number. A round that is missing hasn't been submitted. */
export function wordsByRound(result: unknown, game: number): Record<string, string[]> {
  const stored = result as StoredResult | null
  // Anything from another game (or from before games were labelled) doesn't count.
  if (!stored || stored.game !== game) return {}
  const blitz = stored.blitz
  if (!blitz || typeof blitz !== 'object') return {}
  const out: Record<string, string[]> = {}
  for (const [round, words] of Object.entries(blitz)) {
    if (Array.isArray(words)) out[round] = words.filter((w): w is string => typeof w === 'string' && w.length <= 12)
  }
  return out
}
