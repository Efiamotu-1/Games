import { supabase } from '../../shared/supabase'
import { serverNow, syncServerTime } from '../../shared/serverTime'
import type { HuntRun } from './rules'

export const newSeed = () => Math.floor(Math.random() * 2 ** 31)

/** Stored in rooms.round_payload. Everyone plays the grid this seed produces. */
export interface HuntPayload {
  seed: number
}

export const newHuntPayload = (): HuntPayload => ({ seed: newSeed() })

export function isHuntPayload(value: unknown): value is HuntPayload {
  return !!value && typeof (value as HuntPayload).seed === 'number'
}

export async function startNumberHunt(code: string, payload: HuntPayload): Promise<void> {
  await syncServerTime()
  const { error } = await supabase
    .from('rooms')
    .update({
      status: 'in-game',
      round_payload: payload,
      started_at: new Date(serverNow() + 3000).toISOString(),
      round_number: 1,
      eliminated_ids: [],
    })
    .eq('code', code)
  if (error) throw error
}

/** A player's run, kept in their race_progress row. `seed` ignores rows left over from an earlier game. */
export interface SavedRun extends HuntRun {
  seed: number
  /** When it was saved, on the server's clock. */
  at: number
}

export function isRunFor(value: unknown, seed: number): value is SavedRun {
  return !!value && typeof value === 'object' && (value as SavedRun).seed === seed
}

export async function saveRun(roomCode: string, playerId: string, seed: number, run: HuntRun): Promise<void> {
  const saved: SavedRun = { ...run, seed, at: serverNow() }
  const { error } = await supabase.from('race_progress').upsert({
    player_id: playerId,
    room_code: roomCode,
    chars_typed: run.mistakes,
    wpm: run.found,
    accuracy: 100,
    finished: run.done,
    finished_at: run.done ? new Date().toISOString() : null,
    result: saved,
    updated_at: new Date().toISOString(),
  })
  if (error) throw error
}

export async function fetchOwnRun(playerId: string, seed: number): Promise<SavedRun | null> {
  const { data, error } = await supabase.from('race_progress').select('result').eq('player_id', playerId).maybeSingle()
  if (error) throw error
  return isRunFor(data?.result, seed) ? data.result : null
}

export async function finishNumberHunt(code: string): Promise<void> {
  const { error } = await supabase.from('rooms').update({ status: 'finished' }).eq('code', code).eq('status', 'in-game')
  if (error) throw error
}
