// Supabase Edge Function: the numbers for the owner-only /owner page. Needs the owner passcode, the same one the Special
// Edition uses, so there is nothing new to set. It reads only totals and counts, never phone numbers or bank details.
//
// Deploy:  supabase functions deploy owner-stats
// Body:    { passcode, days? }

import { createClient } from 'npm:@supabase/supabase-js@2'

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

const reply = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } })

/** Compares without stopping at the first difference, so timing doesn't give the passcode away. */
function same(a: string, b: string): boolean {
  const x = new TextEncoder().encode(a)
  const y = new TextEncoder().encode(b)
  let diff = x.length ^ y.length
  for (let i = 0; i < Math.max(x.length, y.length); i++) diff |= (x[i] ?? 0) ^ (y[i] ?? 0)
  return diff === 0
}

Deno.serve(async (req) => {
  try {
    if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
    if (req.method !== 'POST') return reply({ error: 'Use POST.' }, 405)

    let body: Record<string, unknown>
    try {
      body = await req.json()
    } catch {
      return reply({ error: 'Bad request.' }, 400)
    }

    const secret = Deno.env.get('SPECIAL_EDITION_PASSCODE')
    if (!secret) return reply({ error: 'Owner passcode is not set up yet (SPECIAL_EDITION_PASSCODE).' }, 500)
    if (typeof body.passcode !== 'string' || !same(body.passcode, secret)) {
      // A short pause makes guessing the passcode slow.
      await new Promise((r) => setTimeout(r, 800))
      return reply({ error: 'That passcode is not right.' }, 403)
    }

    const days = typeof body.days === 'number' && Number.isFinite(body.days) ? Math.floor(body.days) : 30
    const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
    const { data, error } = await db.rpc('owner_stats', { p_days: days })
    if (error) {
      console.error('owner_stats failed', error)
      return reply({ error: 'Could not read the numbers. Has schema_analytics.sql been run?' }, 500)
    }
    return reply(data)
  } catch (e) {
    console.error('owner-stats failed', e)
    return reply({ error: 'Something went wrong. Please try again.' }, 500)
  }
})
