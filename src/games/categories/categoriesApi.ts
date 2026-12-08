import { supabase } from '../../shared/supabase'
import { serverNow, syncServerTime } from '../../shared/serverTime'
import type { CategoryPrompt } from './wordBank'
import type { CategoriesSubmission } from './types'

const START_COUNTDOWN_SECONDS = 3

/** The start moment on the server's clock, so every device counts down to the same instant. */
async function futureStartTime(): Promise<string> {
  await syncServerTime()
  return new Date(serverNow() + START_COUNTDOWN_SECONDS * 1000).toISOString()
}

/**
 * Wipes the previous game's answers. Rows are reset rather than deleted: the table has no delete policy, so a
 * delete silently removes nothing, and the old answers would make the new game look already played.
 */
async function clearCategoriesSubmissions(code: string): Promise<void> {
  const { error } = await supabase
    .from('categories_submissions')
    .update({ answer: '', is_valid: false, is_unique: true, score: 0, scored: false, submitted: false, submitted_at: null })
    .eq('room_code', code)
  if (error) throw error
}

/** Starts round 1: sets the room in-game with the first prompt and a synced countdown. */
export async function startCategoriesRound(code: string, prompt: CategoryPrompt | object): Promise<void> {
  // Clear first, so nobody can see the old answers once the new round is live.
  await clearCategoriesSubmissions(code)
  const { error } = await supabase
    .from('rooms')
    .update({
      status: 'in-game',
      round_payload: prompt,
      started_at: await futureStartTime(),
      round_number: 1,
    })
    .eq('code', code)
  if (error) throw error
}

/** Advances to the next round with a fresh prompt. `expectedRound` guards against duplicate advances. */
export async function advanceCategoriesRound(
  code: string,
  expectedRound: number,
  nextPrompt: CategoryPrompt | object,
): Promise<void> {
  const { error } = await supabase
    .from('rooms')
    .update({
      round_payload: nextPrompt,
      started_at: await futureStartTime(),
      round_number: expectedRound + 1,
    })
    .eq('code', code)
    .eq('round_number', expectedRound)
    .eq('status', 'in-game')
  if (error) throw error
}

/** Ends the game. Returns false if another client already did, so only one of them records the results. */
export async function finishCategoriesGame(code: string, expectedRound: number): Promise<boolean> {
  const { data, error } = await supabase
    .from('rooms')
    .update({ status: 'finished' })
    .eq('code', code)
    .eq('round_number', expectedRound)
    .eq('status', 'in-game')
    .select('code')
  if (error) throw error
  return !!data && data.length > 0
}

export function resetCategoriesForRematch(code: string, prompt: CategoryPrompt): Promise<void> {
  return startCategoriesRound(code, prompt)
}

export async function submitCategoriesAnswer(
  roomCode: string,
  playerId: string,
  roundNumber: number,
  answer: string,
  isValid: boolean,
  submittedAt: number,
): Promise<void> {
  const { error } = await supabase.from('categories_submissions').upsert({
    room_code: roomCode,
    player_id: playerId,
    round_number: roundNumber,
    answer,
    is_valid: isValid,
    is_unique: true,
    score: 0,
    submitted: true,
    submitted_at: new Date(submittedAt).toISOString(),
    updated_at: new Date().toISOString(),
  })
  if (error) throw error
}

/** Marks a player as having submitted no answer for the round (used when the timer runs out). */
export async function submitCategoriesTimeout(roomCode: string, playerId: string, roundNumber: number): Promise<void> {
  const { error } = await supabase.from('categories_submissions').upsert({
    room_code: roomCode,
    player_id: playerId,
    round_number: roundNumber,
    answer: '',
    is_valid: false,
    is_unique: true,
    score: 0,
    submitted: true,
    submitted_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  })
  if (error) throw error
}

/** The valid answer that arrived first. Ties go by player id, so every client picks the same one. */
export function fastestValid(submissions: CategoriesSubmission[]): CategoriesSubmission | null {
  const valid = submissions.filter((s) => s.isValid)
  valid.sort((a, b) => (a.submittedAt ?? Infinity) - (b.submittedAt ?? Infinity) || (a.playerId < b.playerId ? -1 : 1))
  return valid[0] ?? null
}

/** One point for a valid answer, and one more for whoever gave a valid answer first. Nothing else. */
export function computeRoundScores(submissions: CategoriesSubmission[]): { playerId: string; score: number }[] {
  const fastest = fastestValid(submissions)
  return submissions.map((s) => ({
    playerId: s.playerId,
    score: s.isValid ? 1 + (s.playerId === fastest?.playerId ? 1 : 0) : 0,
  }))
}

/** Scores a completed round. */
export async function scoreCategoriesRound(roundNumber: number, submissions: CategoriesSubmission[]): Promise<void> {
  const updates = computeRoundScores(submissions).map(({ playerId, score }) =>
    supabase
      .from('categories_submissions')
      .update({ is_unique: false, score, scored: true })
      .eq('player_id', playerId)
      .eq('round_number', roundNumber),
  )

  const results = await Promise.all(updates)
  const failed = results.find((r) => r.error)
  if (failed?.error) throw failed.error
}
