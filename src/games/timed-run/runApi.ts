import type { ComponentType } from 'react'
import { supabase } from '../../shared/supabase'
import { serverNow, syncServerTime } from '../../shared/serverTime'

/**
 * What every "score as much as you can before time runs out" game keeps for a player. The games built on this
 * (Odd One Out, Colour Clash) differ only in the board they draw and how a tap changes the run.
 */
export interface TimedRun {
  /** The score. */
  points: number
  mistakes: number
  /** When the score last went up, in ms after the start. Separates players on the same score. */
  timeMs: number
  /** Finished: time ran out, or the game ended the run (out of lives). */
  done: boolean
  /** How many puzzles have been shown, so a miss moves on to a fresh one. */
  step: number
}

export const NEW_RUN: TimedRun = { points: 0, mistakes: 0, timeMs: 0, done: false, step: 0 }

/** Higher is better: most points, then who got there soonest, then fewest wrong taps. */
export function runScore(run: TimedRun): number {
  return run.points * 1e10 - Math.min(run.timeMs, 999_999) * 10 - Math.min(run.mistakes, 9)
}

export interface BoardProps<M> {
  seed: number
  /** When the round begins, on `clock`. */
  startedAt: number
  mode: M
  initial: TimedRun
  /** Defaults to the server's clock, so every player has the same time left. */
  clock?: () => number
  /** After every tap that changes the run. */
  onProgress: (run: TimedRun) => void
  /** Once, when time runs out or the run ends. */
  onDone: (run: TimedRun) => void
}

export type Board<M> = ComponentType<BoardProps<M>>

export const newSeed = () => Math.floor(Math.random() * 2 ** 31)

/** Stored in rooms.round_payload. Everyone plays the puzzles this seed produces. */
export interface TimedPayload {
  seed: number
  /** Prompts written for the room's theme (voting games only). Missing means use the built-in ones. */
  prompts?: unknown
  theme?: string
  /** How the screen looks for the theme, as written by the model. Checked by sanitizeVibe before use. */
  vibe?: unknown
  /** A theme was asked for but could not be used. */
  themeFailed?: boolean
}

export const newTimedPayload = (): TimedPayload => ({ seed: newSeed() })

export function isTimedPayload(value: unknown): value is TimedPayload {
  return !!value && typeof (value as TimedPayload).seed === 'number'
}

export async function startTimedRun(code: string, payload: TimedPayload): Promise<void> {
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
export interface SavedRun extends TimedRun {
  seed: number
  at: number
}

export function isRunFor(value: unknown, seed: number): value is SavedRun {
  return !!value && typeof value === 'object' && (value as SavedRun).seed === seed && typeof (value as SavedRun).points === 'number'
}

export async function saveRun(roomCode: string, playerId: string, seed: number, run: TimedRun): Promise<void> {
  const saved: SavedRun = { ...run, seed, at: serverNow() }
  const { error } = await supabase.from('race_progress').upsert({
    player_id: playerId,
    room_code: roomCode,
    chars_typed: run.mistakes,
    wpm: run.points,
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

export async function finishTimedRun(code: string): Promise<void> {
  const { error } = await supabase.from('rooms').update({ status: 'finished' }).eq('code', code).eq('status', 'in-game')
  if (error) throw error
}
