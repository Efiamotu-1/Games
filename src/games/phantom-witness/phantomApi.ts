import { serverNow, syncServerTime } from '../../shared/serverTime'
import { supabase } from '../../shared/supabase'
import { fetchLatestSceneBatch } from './scenes'
import {
  BRIEFING_SECONDS,
  isProgressFor,
  type PhantomPayload,
  type PhantomProgress,
  type Records,
} from './incident'

/**
 * Phantom Witness reuses the shared room tables: rooms.round_payload holds the seed, rooms.started_at is when the
 * first incident begins (after a briefing), and race_progress holds each player's answers (wpm = score,
 * chars_typed = rounds touched, result = the PhantomProgress).
 */
export async function startPhantom(code: string, payload: PhantomPayload): Promise<void> {
  await syncServerTime()
  // The game plays the newest AI-written scenes, pinned so every device loads the same ones. If there are none,
  // or they can't be reached, it plays the built-in scenes instead, and that is fixed for the room too.
  const batch = payload.batch ?? (await fetchLatestSceneBatch().catch(() => null)) ?? undefined
  payload = batch ? { ...payload, batch } : payload
  const { error } = await supabase
    .from('rooms')
    .update({
      status: 'in-game',
      round_payload: payload,
      // The first incident starts after a briefing, long enough to read the rules.
      started_at: new Date(serverNow() + BRIEFING_SECONDS * 1000).toISOString(),
      round_number: 1,
      eliminated_ids: [],
    })
    .eq('code', code)
  if (error) throw error
}

export async function saveProgress(roomCode: string, playerId: string, progress: PhantomProgress, finished: boolean): Promise<void> {
  const { error } = await supabase.from('race_progress').upsert({
    player_id: playerId,
    room_code: roomCode,
    chars_typed: Object.keys(progress.records).length,
    wpm: progress.score,
    accuracy: 100,
    finished,
    finished_at: finished ? new Date().toISOString() : null,
    result: progress,
    updated_at: new Date().toISOString(),
  })
  if (error) throw error
}

/** This player's saved answers for the current game, so a refresh can't hand back questions already answered. */
export async function fetchOwnRecords(playerId: string, seed: number): Promise<Records> {
  const { data, error } = await supabase.from('race_progress').select('result').eq('player_id', playerId).maybeSingle()
  if (error) throw error
  return isProgressFor(data?.result, seed) ? data.result.records : {}
}

/** Everyone's score, read straight from the database for the final tally. */
export async function fetchScores(roomCode: string, seed: number): Promise<Record<string, number>> {
  const { data, error } = await supabase.from('race_progress').select('player_id, result').eq('room_code', roomCode)
  if (error) throw error
  const scores: Record<string, number> = {}
  for (const row of data ?? []) {
    if (isProgressFor(row.result, seed)) scores[row.player_id as string] = row.result.score
  }
  return scores
}

/** Ends the game with its final totals. Returns false if another client already did. */
export async function finishPhantom(code: string, payload: PhantomPayload): Promise<boolean> {
  const { data, error } = await supabase
    .from('rooms')
    .update({ status: 'finished', round_payload: payload })
    .eq('code', code)
    .eq('status', 'in-game')
    .eq('round_payload->>seed', String(payload.seed))
    .select('code')
  if (error) throw error
  return !!data && data.length > 0
}
