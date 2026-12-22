// Supabase Edge Function: a player's votes for the games of a Special Edition (up to 3, changeable until the host
// locks the list). No passcode: any player in the room may vote, so it checks the player really is in that room.
//
// Deploy:  supabase functions deploy edition-vote
// Body:    { editionId, playerId, games: string[] }   (the player's whole list; an empty list clears their votes)

import { createClient } from 'npm:@supabase/supabase-js@2'

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

const reply = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } })

const MAX_VOTES = 3
const text = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '')

Deno.serve(async (req) => {
  try {
    return await handle(req)
  } catch (e) {
    console.error('edition-vote failed', e)
    return reply({ error: 'Something went wrong. Please try again.' }, 500)
  }
})

async function handle(req: Request): Promise<Response> {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (req.method !== 'POST') return reply({ error: 'Use POST.' }, 405)

  let body: Record<string, unknown>
  try {
    body = await req.json()
  } catch {
    return reply({ error: 'Bad request.' }, 400)
  }

  const editionId = text(body.editionId, 50)
  const playerId = text(body.playerId, 80)
  const games = Array.isArray(body.games) ? [...new Set(body.games.map((g) => text(g, 40)))] : null
  // Game ids are short lowercase words with dashes.
  if (!editionId || !playerId || !games || games.length > MAX_VOTES || !games.every((g) => /^[a-z0-9-]{1,40}$/.test(g))) {
    return reply({ error: `Pick up to ${MAX_VOTES} games.` }, 400)
  }

  const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)

  const { data: edition } = await db.from('special_editions').select('room_code, status').eq('id', editionId).maybeSingle()
  if (!edition) return reply({ error: 'That Special Edition was not found.' }, 404)
  if (edition.status !== 'voting') return reply({ error: 'Voting is closed. The host has locked in the games.' }, 409)

  const { data: player } = await db.from('room_players').select('id').eq('id', playerId).eq('room_code', edition.room_code).maybeSingle()
  if (!player) return reply({ error: 'You are not in this room.' }, 403)

  // Make their list exactly `games`. Two quick taps can reach the server at the same time, so this never fails on a row
  // that is already there: remove only the games that are no longer wanted, then add the rest if missing.
  let removal = db.from('edition_votes').delete().eq('edition_id', editionId).eq('player_id', playerId)
  // The ids were checked above (lowercase letters, digits and dashes), so this list is safe to build.
  if (games.length > 0) removal = removal.not('game_id', 'in', `(${games.join(',')})`)
  const removed = await removal
  if (removed.error) throw removed.error
  if (games.length > 0) {
    const { error } = await db
      .from('edition_votes')
      .upsert(games.map((game_id) => ({ edition_id: editionId, player_id: playerId, game_id })), { onConflict: 'edition_id,player_id,game_id', ignoreDuplicates: true })
    if (error) throw error
  }
  return reply({ ok: true })
}
