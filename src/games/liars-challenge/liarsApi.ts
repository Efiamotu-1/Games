import { supabase } from '../../shared/supabase'
import type { Room } from '../../shared/types'
import { startCategoriesRound } from '../categories/categoriesApi'
import { newTurn, scoreTurn, toLiarsMode, type LiarsPayload, type Verdict } from './rules'

/** Starts a game: speakers go in join order. */
export async function startLiars(code: string, payload: LiarsPayload): Promise<void> {
  const { data: room, error: roomError } = await supabase.from('rooms').select('mode').eq('code', code).single()
  if (roomError) throw roomError
  const { data, error } = await supabase
    .from('room_players')
    .select('id')
    .eq('room_code', code)
    .order('joined_at', { ascending: true })
  if (error) throw error

  const order = (data ?? []).map((p: { id: string }) => p.id)
  const { rounds } = toLiarsMode((room?.mode as Record<string, unknown>) ?? {})
  // Also wipes the votes left over from the last game.
  await startCategoriesRound(code, { ...payload, order, totalTurns: order.length * rounds })
}

/** Writes the next state of this turn. Returns false if the turn moved on or someone else wrote first. */
export async function writeTurn(code: string, turn: number, expectedV: number, payload: LiarsPayload): Promise<boolean> {
  const { data, error } = await supabase
    .from('rooms')
    .update({ round_payload: { ...payload, v: expectedV + 1 } })
    .eq('code', code)
    .eq('round_number', turn)
    .eq('round_payload->>v', String(expectedV))
    .eq('status', 'in-game')
    .select('code')
  if (error) throw error
  return !!data && data.length > 0
}

/** Counts the votes as the database has them now, so one that has only just arrived isn't missed. */
export async function revealTurn(code: string, turn: number, payload: LiarsPayload, speakerId: string): Promise<void> {
  const { data, error } = await supabase
    .from('categories_submissions')
    .select('player_id, answer')
    .eq('room_code', code)
    .eq('round_number', turn)
    .eq('submitted', true)
  if (error) throw error

  const votes: Record<string, Verdict> = {}
  for (const row of (data ?? []) as { player_id: string; answer: string }[]) {
    if (row.player_id !== speakerId && (row.answer === 'truth' || row.answer === 'lie')) votes[row.player_id] = row.answer
  }
  const scores = scoreTurn(payload.scores, speakerId, payload.card, votes)
  await writeTurn(code, turn, payload.v, { ...payload, phase: 'reveal', votes, scores })
}

/** Moves on to the next speaker, or finishes after the last turn. Anyone who joined mid-game gets turns too. */
export async function nextTurn(room: Room, payload: LiarsPayload): Promise<void> {
  const turn = room.roundNumber
  const isLast = turn >= payload.totalTurns
  const newcomers = isLast ? [] : room.players.map((p) => p.id).filter((id) => !payload.order.includes(id))
  const next: LiarsPayload = {
    ...payload,
    v: payload.v + 1,
    order: [...payload.order, ...newcomers],
    totalTurns: payload.totalTurns + newcomers.length * toLiarsMode(room.mode).rounds,
    ...newTurn(payload.prompt),
  }
  const { error } = await supabase
    .from('rooms')
    .update(isLast ? { status: 'finished' } : { round_number: turn + 1, round_payload: next })
    .eq('code', room.code)
    .eq('round_number', turn)
    .eq('status', 'in-game')
  if (error) throw error
}

export async function endLiarsGame(code: string): Promise<void> {
  const { error } = await supabase.from('rooms').update({ status: 'finished' }).eq('code', code)
  if (error) throw error
}
