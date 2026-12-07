import { serverNow, syncServerTime } from '../../shared/serverTime'
import { supabase } from '../../shared/supabase'
import { BRIEFING_SECONDS, type AnomalyPayload, type Records } from './rules'

/**
 * Anomaly Watch reuses the shared room tables: rooms.round_payload holds the seed, rooms.started_at anchors
 * every client's timeline, and race_progress holds each player's state (wpm = score, chars_typed = shifts
 * played, result = the AnomalyProgress below).
 */
export interface AnomalyProgress {
  /** Identifies the game, so rows left over from an earlier one are ignored. */
  seed: number
  score: number
  records: Records
}

export function isProgressFor(value: unknown, seed: number): value is AnomalyProgress {
  return !!value && typeof value === 'object' && (value as AnomalyProgress).seed === seed
}

export async function startAnomalyWatch(code: string, payload: AnomalyPayload): Promise<void> {
  await syncServerTime()
  const { error } = await supabase
    .from('rooms')
    .update({
      status: 'in-game',
      round_payload: payload,
      // The first patrol starts after a briefing, long enough to read how the game works.
      started_at: new Date(serverNow() + BRIEFING_SECONDS * 1000).toISOString(),
      round_number: 1,
      eliminated_ids: [],
    })
    .eq('code', code)
  if (error) throw error
}

export async function saveAnomalyProgress(
  roomCode: string,
  playerId: string,
  progress: AnomalyProgress,
  finished: boolean,
): Promise<void> {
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

/** This player's saved reports for the current game, empty if there are none yet. */
export async function fetchOwnRecords(playerId: string, seed: number): Promise<Records> {
  const { data, error } = await supabase.from('race_progress').select('result').eq('player_id', playerId).maybeSingle()
  if (error) throw error
  return isProgressFor(data?.result, seed) ? data.result.records : {}
}

/** Reads the scores straight from the database, for the final tally. */
export async function fetchAnomalyScores(roomCode: string, seed: number): Promise<Record<string, number>> {
  const { data, error } = await supabase.from('race_progress').select('player_id, result').eq('room_code', roomCode)
  if (error) throw error
  const scores: Record<string, number> = {}
  for (const row of data ?? []) {
    if (isProgressFor(row.result, seed)) scores[row.player_id as string] = row.result.score
  }
  return scores
}

/** Ends the game with its final totals. Returns false if another client already did. */
export async function finishAnomalyGame(code: string, payload: AnomalyPayload): Promise<boolean> {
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
