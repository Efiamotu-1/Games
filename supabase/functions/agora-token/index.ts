// Supabase Edge Function: hands a room player an Agora ticket for that room's voice call.
//
// The ticket is only issued if the player is really in the room, and it only works for that one room's channel.
//
// Secrets it needs:
//   AGORA_APP_ID           from the Agora Console > your project
//   AGORA_APP_CERTIFICATE  from the same page (enable the primary certificate first)
// SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are provided to Edge Functions automatically.
//
// Set:     supabase secrets set AGORA_APP_ID=... AGORA_APP_CERTIFICATE=...
// Deploy:  supabase functions deploy agora-token
// Body:    { "roomCode": "ABCD", "playerId": "..." }  ->  { "token", "appId", "channel", "uid" }

import { createClient } from 'npm:@supabase/supabase-js@2'
import { RtcRole, RtcTokenBuilder } from 'npm:agora-token@2'

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

const reply = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } })

/** How long one ticket lasts. The app asks for a fresh one before it runs out. */
const TICKET_SECONDS = 60 * 60

Deno.serve(async (req) => {
  try {
    return await handle(req)
  } catch (e) {
    console.error('agora-token failed', e)
    return reply({ error: `Voice server error: ${e instanceof Error ? e.message : String(e)}` }, 500)
  }
})

async function handle(req: Request): Promise<Response> {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (req.method !== 'POST') return reply({ error: 'Use POST.' }, 405)

  const appId = Deno.env.get('AGORA_APP_ID')
  const certificate = Deno.env.get('AGORA_APP_CERTIFICATE')
  if (!appId || !certificate) return reply({ error: 'Voice is not set up yet.' }, 500)

  let roomCode: unknown
  let playerId: unknown
  try {
    ;({ roomCode, playerId } = await req.json())
  } catch {
    return reply({ error: 'Bad request.' }, 400)
  }
  if (typeof roomCode !== 'string' || typeof playerId !== 'string' || !roomCode || !playerId) {
    return reply({ error: 'Bad request.' }, 400)
  }

  const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
  const { data: player, error } = await db
    .from('room_players')
    .select('id')
    .eq('room_code', roomCode)
    .eq('id', playerId)
    .maybeSingle()
  if (error) return reply({ error: 'Could not check the room.' }, 500)
  if (!player) return reply({ error: 'You are not in this room.' }, 403)

  const channel = `party-${roomCode}`
  const token = RtcTokenBuilder.buildTokenWithUserAccount(
    appId,
    certificate,
    channel,
    player.id,
    RtcRole.PUBLISHER,
    TICKET_SECONDS,
    TICKET_SECONDS,
  )
  return reply({ token, appId, channel, uid: player.id })
}
