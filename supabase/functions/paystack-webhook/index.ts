// Supabase Edge Function: Paystack tells us here when a prize transfer has gone through or failed.
//
// Paystack calls this itself, so it carries no Supabase login: deploy it with --no-verify-jwt. It is protected by
// Paystack's signature instead: anything not signed with your secret key is thrown away.
//
// Secrets:  PAYSTACK_SECRET_KEY (the same one claim-prize uses)
// Deploy:   supabase functions deploy paystack-webhook --no-verify-jwt
// Then in Paystack: Settings > API Keys & Webhooks > Live Webhook URL:
//           https://<your-project>.supabase.co/functions/v1/paystack-webhook

import { createClient } from 'npm:@supabase/supabase-js@2'
import { validSignature, webhookChange } from '../_shared/payout.ts'

Deno.serve(async (req) => {
  try {
    if (req.method !== 'POST') return new Response('Use POST.', { status: 405 })
    const secret = Deno.env.get('PAYSTACK_SECRET_KEY')
    if (!secret) return new Response('Not set up.', { status: 500 })

    const raw = await req.text()
    if (!(await validSignature(secret, raw, req.headers.get('x-paystack-signature')))) return new Response('Bad signature.', { status: 401 })

    const event = JSON.parse(raw) as { event?: string; data?: unknown }
    const change = webhookChange(String(event.event ?? ''), event.data)
    if (change) {
      const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
      const { error } = await db.from('prize_claims').update(change.patch).eq('id', change.claimId).in('status', change.from)
      // Paystack retries on an error, which is what we want if the database was briefly unavailable.
      if (error) throw error
    }
    return new Response('ok')
  } catch (e) {
    console.error('paystack-webhook failed', e)
    return new Response('Error.', { status: 500 })
  }
})
