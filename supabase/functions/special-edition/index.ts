// Supabase Edge Function: starts and ends a room's Special Edition. Only the owner can: every call needs the passcode.
//
// Two things must both be true for any call:
//   1. the caller is the HOST of the room and has added the owner's email to their player there (the database only
//      keeps a scrambled code of an email, so that is what is compared), and
//   2. they know the passcode.
// An email isn't proof of who someone is, so the passcode is the real lock; the email is a second condition.
//
// Secrets:
//   SPECIAL_EDITION_PASSCODE   a long phrase only you know. Whoever has it can start editions with prizes.
//   SPECIAL_EDITION_EMAIL      optional: the owner's email. Defaults to abani@kanda.co.
// SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are provided to Edge Functions automatically.
//
// Set:     supabase secrets set SPECIAL_EDITION_PASSCODE="something long and private"
// Deploy:  supabase functions deploy special-edition
// Body:    { action: 'create', passcode, playerId, roomCode, title, message, prize, games, maxGames, minPlayers, scoring, voting }
//            voting: true starts it in the voting phase (players vote for games) instead of with `games` ticked by the host.
//          { action: 'lock', passcode, playerId, editionId, games }   locks in the voted games and starts the edition
//          { action: 'end', passcode, playerId, editionId }           ends it (an edition still voting is just cancelled)

import { createClient } from 'npm:@supabase/supabase-js@2'

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

const reply = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } })

Deno.serve(async (req) => {
  try {
    return await handle(req)
  } catch (e) {
    console.error('special-edition failed', e)
    return reply({ error: 'Something went wrong. Please try again.' }, 500)
  }
})

const text = (v: unknown, max: number) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '')
const whole = (v: unknown, min: number, max: number, fallback: number) => {
  const n = typeof v === 'number' ? Math.floor(v) : NaN
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback
}

const OWNER_EMAIL = (Deno.env.get('SPECIAL_EDITION_EMAIL') ?? 'abani@kanda.co').trim().toLowerCase()

/** The scrambled code of an email in a room. Must match emailKey() in src/shared/email.ts. */
async function emailKey(roomCode: string, email: string): Promise<string> {
  const bytes = new TextEncoder().encode(`party-arcade:${roomCode.toUpperCase()}:${email.trim().toLowerCase()}`)
  const digest = await crypto.subtle.digest('SHA-256', bytes)
  return `e:${[...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('')}`
}

/** Compares without stopping at the first difference, so timing doesn't give the passcode away. */
function same(a: string, b: string): boolean {
  const x = new TextEncoder().encode(a)
  const y = new TextEncoder().encode(b)
  let diff = x.length ^ y.length
  for (let i = 0; i < Math.max(x.length, y.length); i++) diff |= (x[i] ?? 0) ^ (y[i] ?? 0)
  return diff === 0
}

async function handle(req: Request): Promise<Response> {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (req.method !== 'POST') return reply({ error: 'Use POST.' }, 405)

  let body: Record<string, unknown>
  try {
    body = await req.json()
  } catch {
    return reply({ error: 'Bad request.' }, 400)
  }

  const secret = Deno.env.get('SPECIAL_EDITION_PASSCODE')
  if (!secret) return reply({ error: 'Special Edition is not set up yet. Add the SPECIAL_EDITION_PASSCODE secret.' }, 500)
  if (typeof body.passcode !== 'string' || !same(body.passcode, secret)) return reply({ error: 'That passcode is not right.' }, 403)

  const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)

  // Which room is this about? For ending, the edition says.
  let roomCode = text(body.roomCode, 20)
  if (body.action === 'end' || body.action === 'lock') {
    const { data: edition } = await db.from('special_editions').select('room_code').eq('id', text(body.editionId, 50)).maybeSingle()
    if (!edition) return reply({ error: 'That Special Edition was not found.' }, 404)
    roomCode = edition.room_code
  }

  // The caller must be the host of that room, with the owner's email on their player.
  const { data: player } = await db
    .from('room_players')
    .select('is_host, email_key')
    .eq('id', text(body.playerId, 80))
    .eq('room_code', roomCode)
    .maybeSingle()
  if (!player?.is_host || player.email_key !== (await emailKey(roomCode, OWNER_EMAIL))) {
    return reply({ error: 'Only the host who has added the owner email can run a Special Edition.' }, 403)
  }

  if (body.action === 'end') {
    const editionId = text(body.editionId, 50)
    // Nothing was played while it was still voting, so cancelling just removes it (and its votes).
    const cancelled = await db.from('special_editions').delete().eq('id', editionId).eq('status', 'voting')
    if (cancelled.error) throw cancelled.error
    const { error } = await db
      .from('special_editions')
      .update({ status: 'ended', ended_at: new Date().toISOString() })
      .eq('id', editionId)
      .eq('status', 'running')
    if (error) throw error
    return reply({ ok: true })
  }

  if (body.action === 'lock') {
    const editionId = text(body.editionId, 50)
    const { data: edition } = await db.from('special_editions').select('max_games, status').eq('id', editionId).maybeSingle()
    if (edition?.status !== 'voting') return reply({ error: 'This Special Edition is not in the voting phase.' }, 409)

    // The host's choice is the top games by vote, so at most as many as the edition lasts (10 if it runs until ended).
    const most = edition.max_games > 0 ? edition.max_games : 10
    const games = Array.isArray(body.games) ? [...new Set(body.games.map((g) => text(g, 40)))] : []
    if (games.length < 1 || games.length > most || !games.every((g) => /^[a-z0-9-]{1,40}$/.test(g))) {
      return reply({ error: `Lock in between 1 and ${most} games.` }, 400)
    }
    // The edition starts now: only games played from here count towards its ranking.
    const { data, error } = await db
      .from('special_editions')
      .update({ games, status: 'running', started_at: new Date().toISOString() })
      .eq('id', editionId)
      .eq('status', 'voting')
      .select('id')
    if (error) throw error
    if (!data?.length) return reply({ error: 'This Special Edition is not in the voting phase.' }, 409)
    return reply({ ok: true })
  }

  if (body.action === 'create') {
    const { data: room } = await db.from('rooms').select('code').eq('code', roomCode).maybeSingle()
    if (!room) return reply({ error: 'That room was not found.' }, 404)

    // When players vote, the games are filled in at the lock.
    const voting = body.voting === true
    const games = !voting && Array.isArray(body.games) ? [...new Set(body.games.map((g) => text(g, 40)).filter(Boolean))].slice(0, 40) : []
    const { error } = await db.from('special_editions').insert({
      room_code: roomCode,
      title: text(body.title, 60) || 'Special Edition',
      message: text(body.message, 140),
      prize: whole(body.prize, 1, 10_000_000, 0) || null,
      games,
      status: voting ? 'voting' : 'running',
      max_games: whole(body.maxGames, 0, 50, 0),
      min_players: whole(body.minPlayers, 2, 12, 3),
      scoring: body.scoring === 'podium' ? 'podium' : 'standard',
    })
    if (error?.code === '23505') return reply({ error: 'This room already has a Special Edition running.' }, 409)
    if (error?.code === '23502') return reply({ error: 'Enter the prize amount.' }, 400)
    if (error) throw error
    return reply({ ok: true })
  }

  return reply({ error: 'Bad request.' }, 400)
}
