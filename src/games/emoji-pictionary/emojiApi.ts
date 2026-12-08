import { supabase } from '../../shared/supabase'

/**
 * Records a right answer. It goes in the table Categories uses for its answers, so no new table is needed; starting
 * either game wipes the other's leftovers.
 */
export async function submitSolve(roomCode: string, playerId: string, round: number, guess: string, points: number, at: number): Promise<void> {
  const { error } = await supabase.from('categories_submissions').upsert({
    room_code: roomCode,
    player_id: playerId,
    round_number: round,
    answer: guess,
    is_valid: true,
    is_unique: true,
    score: points,
    scored: true,
    submitted: true,
    submitted_at: new Date(at).toISOString(),
    updated_at: new Date().toISOString(),
  })
  if (error) throw error
}
