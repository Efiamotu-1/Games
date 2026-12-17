import { supabase } from '../../shared/supabase'
import { serverNow } from '../../shared/serverTime'

/** Round number to the option the player voted for. */
export type Votes = Record<number, string>

interface SavedVotes {
  seed: number
  votes: Votes
  at: number
}

function isVotesFor(value: unknown, seed: number): value is SavedVotes {
  return !!value && typeof value === 'object' && (value as SavedVotes).seed === seed && typeof (value as SavedVotes).votes === 'object' && (value as SavedVotes).votes !== null
}

/** A player's votes live in their race_progress row. `seed` ignores rows left over from an earlier game. */
export function votesFrom(result: unknown, seed: number): Votes | null {
  return isVotesFor(result, seed) ? result.votes : null
}

export async function saveVotes(roomCode: string, playerId: string, seed: number, votes: Votes): Promise<void> {
  const saved: SavedVotes = { seed, votes, at: serverNow() }
  const { error } = await supabase.from('race_progress').upsert({
    player_id: playerId,
    room_code: roomCode,
    chars_typed: 0,
    wpm: Object.keys(votes).length,
    accuracy: 100,
    finished: false,
    finished_at: null,
    result: saved,
    updated_at: new Date().toISOString(),
  })
  if (error) throw error
}

export async function fetchOwnVotes(playerId: string, seed: number): Promise<Votes | null> {
  const { data, error } = await supabase.from('race_progress').select('result').eq('player_id', playerId).maybeSingle()
  if (error) throw error
  return votesFrom(data?.result, seed)
}
