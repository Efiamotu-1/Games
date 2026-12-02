// Supabase Edge Function: hands a room player a LiveKit ticket for that room's voice call.
//
// The ticket is only issued if the player is really in the room, and it only works for that one room's call.
// The call is audio only: players can publish only a microphone.
//
// Secrets it needs:
//   LIVEKIT_URL          wss://<your-project>.livekit.cloud
//   LIVEKIT_API_KEY      from LiveKit Cloud > Settings > Keys
//   LIVEKIT_API_SECRET   shown once when the key is created
// SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are provided to Edge Functions automatically.
//
// Set:     supabase secrets set LIVEKIT_URL=... LIVEKIT_API_KEY=... LIVEKIT_API_SECRET=...
// Deploy:  supabase functions deploy livekit-token
// Body:    { "roomCode": "ABCD", "playerId": "..." }  ->  { "token": "...", "url": "wss://..." }

import { createClient } from 'npm:@supabase/supabase-js@2'
import { AccessToken, TrackSource } from 'npm:livekit-server-sdk@2'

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
    console.error('livekit-token failed', e)
    return reply({ error: `Voice server error: ${e instanceof Error ? e.message : String(e)}` }, 500)
  }
})

async function handle(req: Request): Promise<Response> {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (req.method !== 'POST') return reply({ error: 'Use POST.' }, 405)

  const url = Deno.env.get('LIVEKIT_URL')
  const key = Deno.env.get('LIVEKIT_API_KEY')
  const secret = Deno.env.get('LIVEKIT_API_SECRET')
  if (!url || !key || !secret) return reply({ error: 'Voice is not set up yet.' }, 500)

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
    .select('id, nickname')
    .eq('room_code', roomCode)
    .eq('id', playerId)
    .maybeSingle()
  if (error) return reply({ error: 'Could not check the room.' }, 500)
  if (!player) return reply({ error: 'You are not in this room.' }, 403)

  const token = new AccessToken(key, secret, {
    identity: player.id,
    name: player.nickname,
    ttl: '2h',
  })
  token.addGrant({
    room: `party-${roomCode}`,
    roomJoin: true,
    canSubscribe: true,
    canPublish: true,
    canPublishSources: [TrackSource.MICROPHONE],
    canPublishData: false,
  })
  return reply({ token: await token.toJwt(), url })
}
