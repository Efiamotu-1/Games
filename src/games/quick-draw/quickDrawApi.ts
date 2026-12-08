import { supabase } from '../../shared/supabase'
import { serverNow, syncServerTime } from '../../shared/serverTime'
import {
  CHOOSE_SECONDS,
  REVEAL_SECONDS,
  isSolveFor,
  newQuickDrawPayload,
  toQuickDrawMode,
  turnPoints,
  type QuickDrawMode,
  type QuickDrawPayload,
  type Solve,
} from './rules'
import { pickChoices, recentWords, rememberWords } from './words'

async function playingIds(code: string): Promise<string[]> {
  const { data, error } = await supabase.from('room_players').select('*').eq('room_code', code).order('joined_at', { ascending: true })
  if (error) throw error
  return ((data ?? []) as { id: string; waiting?: boolean }[]).filter((p) => !p.waiting).map((p) => p.id)
}

export async function startQuickDraw(code: string, payload: QuickDrawPayload): Promise<void> {
  await syncServerTime()
  const { data, error: roomError } = await supabase.from('rooms').select('mode').eq('code', code).single()
  if (roomError) throw roomError
  const mode = toQuickDrawMode((data?.mode as Record<string, unknown>) ?? {})

  // Everyone in the room takes part in a new game, including anyone who sat out the last one.
  const { data: players, error: playersError } = await supabase
    .from('room_players')
    .select('id')
    .eq('room_code', code)
    .order('joined_at', { ascending: true })
  if (playersError) throw playersError
  const order = (players ?? []).map((p: { id: string }) => p.id)

  // Start away from the words this browser has seen lately.
  const recent = recentWords()
  const choices = pickChoices(recent)
  rememberWords(choices)

  const { error } = await supabase
    .from('rooms')
    .update({
      status: 'in-game',
      round_payload: {
        ...payload,
        order,
        totalTurns: order.length * mode.rounds,
        choices,
        used: [...recent, ...choices],
        endsAt: serverNow() + CHOOSE_SECONDS * 1000,
      },
      started_at: new Date(serverNow()).toISOString(),
      round_number: 1,
      eliminated_ids: [],
    })
    .eq('code', code)
  if (error) throw error
}

export function rematchQuickDraw(code: string): Promise<void> {
  return startQuickDraw(code, newQuickDrawPayload())
}

/** Writes only if the room is still on this turn and phase, so two devices can't apply the same step twice. */
async function move(code: string, turn: number, from: QuickDrawPayload['phase'], update: Record<string, unknown>): Promise<void> {
  const { error } = await supabase
    .from('rooms')
    .update(update)
    .eq('code', code)
    .eq('round_number', turn)
    .eq('round_payload->>phase', from)
    .eq('status', 'in-game')
  if (error) throw error
}

export function chooseWord(code: string, turn: number, payload: QuickDrawPayload, word: string, mode: QuickDrawMode): Promise<void> {
  const next: QuickDrawPayload = {
    ...payload,
    phase: 'draw',
    word,
    endsAt: serverNow() + mode.seconds * 1000,
  }
  return move(code, turn, 'choose', { round_payload: next })
}

/** Ends the drawing and hands out the points. */
export async function revealTurn(code: string, turn: number, payload: QuickDrawPayload, artistId: string, turnKey: string): Promise<void> {
  // Read the guesses fresh: one may have landed a moment ago.
  const { data, error } = await supabase.from('race_progress').select('player_id, result').eq('room_code', code)
  if (error) throw error
  const solves = ((data ?? []) as { player_id: string; result: unknown }[]).flatMap((row) =>
    isSolveFor(row.result, turnKey) && row.player_id !== artistId ? [{ playerId: row.player_id, left: row.result.left }] : [],
  )
  const gained = turnPoints(artistId, solves)
  const scores = { ...payload.scores }
  for (const [id, points] of Object.entries(gained)) scores[id] = (scores[id] ?? 0) + points
  const next: QuickDrawPayload = { ...payload, phase: 'reveal', scores, gained, endsAt: serverNow() + REVEAL_SECONDS * 1000 }
  await move(code, turn, 'draw', { round_payload: next })
}

/** Passes the pen on, or finishes after the last turn. Anyone let in mid-game is added to the order. */
export async function nextTurn(code: string, turn: number, payload: QuickDrawPayload, mode: QuickDrawMode): Promise<void> {
  if (turn >= payload.totalTurns) {
    await move(code, turn, payload.phase, { status: 'finished' })
    return
  }
  const newcomers = (await playingIds(code)).filter((id) => !payload.order.includes(id))
  const choices = pickChoices(payload.used)
  rememberWords(choices)
  const next: QuickDrawPayload = {
    ...payload,
    phase: 'choose',
    order: [...payload.order, ...newcomers],
    totalTurns: payload.totalTurns + newcomers.length * mode.rounds,
    choices,
    used: [...payload.used, ...choices],
    word: null,
    gained: {},
    endsAt: serverNow() + CHOOSE_SECONDS * 1000,
  }
  await move(code, turn, payload.phase, { round_number: turn + 1, round_payload: next })
}

export async function saveSolve(roomCode: string, playerId: string, solve: Solve): Promise<void> {
  const { error } = await supabase.from('race_progress').upsert({
    player_id: playerId,
    room_code: roomCode,
    chars_typed: 0,
    wpm: 0,
    accuracy: 100,
    finished: true,
    finished_at: new Date().toISOString(),
    result: solve,
    updated_at: new Date().toISOString(),
  })
  if (error) throw error
}
