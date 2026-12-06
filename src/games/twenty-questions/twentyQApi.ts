import { supabase } from '../../shared/supabase'
import { newTwentyQPayload, type TwentyQMode, type TwentyQPayload, toTwentyQMode } from './types'

/** Starts a game: thinkers go in join order. */
export async function startTwentyQuestions(code: string, payload: TwentyQPayload): Promise<void> {
  const { data: roomData, error: roomError } = await supabase.from('rooms').select('mode').eq('code', code).single()
  if (roomError) throw roomError
  const mode: TwentyQMode = toTwentyQMode((roomData?.mode as Record<string, unknown>) ?? {})

  const { data, error: playersError } = await supabase
    .from('room_players')
    .select('id')
    .eq('room_code', code)
    .order('joined_at', { ascending: true })
  if (playersError) throw playersError

  const order = (data ?? []).map((p: { id: string }) => p.id)
  const { error } = await supabase
    .from('rooms')
    .update({
      status: 'in-game',
      round_payload: { ...payload, order, totalRounds: order.length * mode.rounds },
      started_at: new Date().toISOString(),
      round_number: 1,
      eliminated_ids: [],
    })
    .eq('code', code)
  if (error) throw error
}

export function rematchTwentyQuestions(code: string): Promise<void> {
  return startTwentyQuestions(code, newTwentyQPayload())
}

/**
 * Writes the next state of the current round. Rejected (false) if the round moved on or someone else wrote
 * first, so a double click or two racing clients can't apply the same step twice.
 */
export async function writeRound(code: string, round: number, expectedV: number, payload: TwentyQPayload): Promise<boolean> {
  const { data, error } = await supabase
    .from('rooms')
    .update({ round_payload: { ...payload, v: expectedV + 1 } })
    .eq('code', code)
    .eq('round_number', round)
    .eq('round_payload->>v', String(expectedV))
    .eq('status', 'in-game')
    .select('code')
  if (error) throw error
  return !!data && data.length > 0
}

/** Moves on to the next thinker, or finishes after the last round. Anyone who joined mid-game is added to the order. */
export async function nextRound(code: string, round: number, payload: TwentyQPayload, mode: TwentyQMode): Promise<boolean> {
  const isLast = round >= payload.totalRounds
  let order = payload.order
  let totalRounds = payload.totalRounds
  if (!isLast) {
    const { data, error } = await supabase.from('room_players').select('id').eq('room_code', code).order('joined_at', { ascending: true })
    if (error) throw error
    const newcomers = (data ?? []).map((p: { id: string }) => p.id).filter((id) => !order.includes(id))
    if (newcomers.length > 0) {
      order = [...order, ...newcomers]
      totalRounds += newcomers.length * mode.rounds
    }
  }
  const cleared: TwentyQPayload = {
    ...payload,
    phase: isLast ? 'reveal' : 'secret',
    v: payload.v + 1,
    order,
    totalRounds,
    secret: isLast ? payload.secret : null,
    category: isLast ? payload.category : null,
    log: isLast ? payload.log : [],
    pending: null,
    turn: 0,
    finalGuesses: 0,
    winnerId: isLast ? payload.winnerId : null,
  }
  const update = isLast ? { status: 'finished', round_payload: cleared } : { round_number: round + 1, round_payload: cleared }
  const { data, error } = await supabase
    .from('rooms')
    .update(update)
    .eq('code', code)
    .eq('round_number', round)
    .eq('status', 'in-game')
    .select('code')
  if (error) throw error
  return !!data && data.length > 0
}

export async function endTwentyQuestionsGame(code: string): Promise<void> {
  const { error } = await supabase.from('rooms').update({ status: 'finished' }).eq('code', code)
  if (error) throw error
}
