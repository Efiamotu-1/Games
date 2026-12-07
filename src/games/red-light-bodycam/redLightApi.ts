import { serverNow, syncServerTime } from '../../shared/serverTime'
import { supabase } from '../../shared/supabase'
import { BRIEFING_SECONDS, isRunFor, type RedLightPayload, type RunResult } from './rules'

/**
 * Red Light, Bodycam reuses the shared room tables: rooms.round_payload holds the seed, rooms.started_at is when
 * the round begins (after a briefing), and race_progress holds each player's run (wpm = metres, chars_typed =
 * times caught, result = the RunResult).
 */
export async function startRedLight(code: string, payload: RedLightPayload): Promise<void> {
  await syncServerTime()
  const { error } = await supabase
    .from('rooms')
    .update({
      status: 'in-game',
      round_payload: payload,
      // The round starts after a briefing, long enough to read the rules.
      started_at: new Date(serverNow() + BRIEFING_SECONDS * 1000).toISOString(),
      round_number: 1,
      eliminated_ids: [],
    })
    .eq('code', code)
  if (error) throw error
}

export async function saveRun(roomCode: string, playerId: string, run: RunResult, finished: boolean): Promise<void> {
  const { error } = await supabase.from('race_progress').upsert({
    player_id: playerId,
    room_code: roomCode,
    chars_typed: run.catches,
    wpm: Math.round(run.distance),
    accuracy: 100,
    finished,
    finished_at: finished ? new Date().toISOString() : null,
    result: run,
    updated_at: new Date().toISOString(),
  })
  if (error) throw error
}

/** This player's saved run for the current game, so a refresh can't hand them back their lives. */
export async function fetchOwnRun(playerId: string, seed: number): Promise<RunResult | null> {
  const { data, error } = await supabase.from('race_progress').select('result').eq('player_id', playerId).maybeSingle()
  if (error) throw error
  return isRunFor(data?.result, seed) ? data.result : null
}

/** Everyone's run, read straight from the database for the final tally. */
export async function fetchRuns(roomCode: string, seed: number): Promise<Record<string, RunResult>> {
  const { data, error } = await supabase.from('race_progress').select('player_id, result').eq('room_code', roomCode)
  if (error) throw error
  const runs: Record<string, RunResult> = {}
  for (const row of data ?? []) {
    if (isRunFor(row.result, seed)) runs[row.player_id as string] = row.result
  }
  return runs
}

/** Ends the game with its final results. Returns false if another client already did. */
export async function finishRedLight(code: string, payload: RedLightPayload): Promise<boolean> {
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
