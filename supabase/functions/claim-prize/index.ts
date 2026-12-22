// Supabase Edge Function: the winner of a Special Edition claims the prize.
//
// It checks, on the server, that the edition is over, enough players took part, and that the person asking really is
// the winner (it works the winner out itself from the room's results). Then it saves their bank details, privately,
// as a claim and, when Paystack is set up, pays it out automatically.
//
// Actions (body.action):
//   banks    -> { banks: [{ name, code }] }, or { banks: null } if automatic payouts are not set up (the app then asks
//               for the bank by name and you pay by hand)
//   resolve  -> { accountName } : who owns this account, as the bank says, so the winner can check it is theirs
//   claim    -> { ok: true, status } : saves the claim and pays it
//
// Secrets:
//   PAYSTACK_SECRET_KEY   sk_test_... while testing, sk_live_... for real money. Without it every claim stays pending.
//   PAYOUT_MAX_NAIRA      optional. Prizes above this are never paid automatically. Default 50000.
// SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are provided to Edge Functions automatically.
//
// Deploy:  supabase functions deploy claim-prize

import { createClient } from 'npm:@supabase/supabase-js@2'
import { editionResult, isWinner, type Edition, type PrizeRow, type EditionResult, type Standing } from '../_shared/prizeRanking.ts'
import { runPayout, type PaystackCall, type PayoutOutcome } from '../_shared/payout.ts'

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
    console.error('claim-prize failed', e)
    return reply({ error: 'Something went wrong. Please try again.' }, 500)
  }
})

const text = (v: unknown, max: number) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '')

const PAYSTACK_KEY = Deno.env.get('PAYSTACK_SECRET_KEY')
const MAX_AUTO_NAIRA = Number(Deno.env.get('PAYOUT_MAX_NAIRA') ?? '50000') || 50000

/** Calls Paystack. Throws if there is no reply at all. */
const paystack: PaystackCall = async (method, path, body) => {
  const res = await fetch(`https://api.paystack.co${path}`, {
    method,
    headers: { Authorization: `Bearer ${PAYSTACK_KEY}`, 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(20_000),
  })
  return { status: res.status, body: await res.json().catch(() => null) }
}

let bankCache: { at: number; banks: { name: string; code: string }[] } | null = null
async function banks(): Promise<{ name: string; code: string }[]> {
  if (bankCache && Date.now() - bankCache.at < 6 * 3600_000) return bankCache.banks
  const res = await paystack('GET', '/bank?country=nigeria&currency=NGN&perPage=200')
  if (res.status !== 200 || !Array.isArray(res.body?.data)) throw new Error('Could not load the banks.')
  const seen = new Set<string>()
  const list: { name: string; code: string }[] = []
  for (const b of res.body.data as { name?: string; code?: string; active?: boolean; is_deleted?: boolean }[]) {
    if (!b.name || !b.code || b.active === false || b.is_deleted || seen.has(b.code)) continue
    seen.add(b.code)
    list.push({ name: b.name, code: b.code })
  }
  list.sort((a, b) => a.name.localeCompare(b.name))
  bankCache = { at: Date.now(), banks: list }
  return list
}

type Lookup = { name: string } | { error: string; status: number }

/** Who owns an account, as the bank says. Tells "no such account" apart from "the lookup is limited or down". */
async function resolveAccount(bankCode: string, accountNumber: string): Promise<Lookup> {
  let res
  try {
    res = await paystack('GET', `/bank/resolve?account_number=${accountNumber}&bank_code=${bankCode}`)
  } catch {
    return { error: 'The bank lookup is not answering right now. Please try again in a minute.', status: 503 }
  }
  const name: unknown = res.body?.data?.account_name
  if (res.status === 200 && typeof name === 'string' && name.trim()) return { name: name.trim() }
  // The real reason goes in the function's log, for whoever runs the site.
  console.error('bank resolve refused', res.status, JSON.stringify(res.body)?.slice(0, 300))
  if (res.status === 404 || res.status === 422) return { error: 'We could not find that account. Check the bank and the number.', status: 404 }
  return { error: 'The bank lookup is limited or busy right now. Please try again a little later.', status: 429 }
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
  const action = body.action === 'banks' || body.action === 'resolve' ? body.action : 'claim'

  if (action === 'banks') {
    if (!PAYSTACK_KEY) return reply({ banks: null })
    try {
      return reply({ banks: await banks() })
    } catch {
      // Paystack is not answering: the app falls back to typing the bank, and the claim is paid by hand.
      return reply({ banks: null })
    }
  }

  const editionId = text(body.editionId, 50)
  const ownKeys = Array.isArray(body.ownKeys) ? body.ownKeys.map((k) => text(k, 120)).filter(Boolean).slice(0, 10) : []
  if (!editionId || ownKeys.length === 0) return reply({ error: 'Bad request.' }, 400)

  const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)

  const { data: edition } = await db.from('special_editions').select('*').eq('id', editionId).maybeSingle<Edition>()
  if (!edition) return reply({ error: 'That Special Edition was not found.' }, 404)

  // The room's results, every page of them.
  const rows: PrizeRow[] = []
  for (let from = 0; ; from += 1000) {
    const { data, error } = await db.from('game_results').select('*').eq('room_code', edition.room_code).order('created_at').order('id').range(from, from + 999)
    if (error) throw error
    rows.push(...(data as PrizeRow[]))
    if (data.length < 1000) break
  }

  const result: EditionResult = editionResult(rows, edition)
  if (!result.over) return reply({ error: 'This Special Edition is not over yet.' }, 400)
  if (result.players < edition.min_players) {
    return reply({ error: `It needed at least ${edition.min_players} players to award the prize. Only ${result.players} took part.` }, 400)
  }
  const winner: Standing | undefined = result.winners.find((w) => isWinner(w, ownKeys))
  if (!winner) return reply({ error: 'Only the winner can claim this prize.' }, 403)

  const accountNumber = text(body.accountNumber, 20).replace(/\s/g, '')
  if (!/^\d{10}$/.test(accountNumber)) return reply({ error: 'A Nigerian account number has 10 digits.' }, 400)
  const bankCode = text(body.bankCode, 10)
  const bankName = text(body.bankName, 60)
  if (bankName.length < 2) return reply({ error: 'Please choose your bank.' }, 400)

  // Paying automatically needs a bank code from the list, and Paystack to be set up.
  const automatic = !!PAYSTACK_KEY && /^\d{2,6}$/.test(bankCode)

  if (action === 'resolve') {
    if (!automatic) return reply({ error: 'Automatic payment is not available right now.' }, 400)
    const found = await resolveAccount(bankCode, accountNumber)
    return 'name' in found ? reply({ accountName: found.name }) : reply({ error: found.error }, found.status)
  }

  // ---- claim ----
  // The name the winner was shown and accepted. When paying automatically, Paystack's own check of the account is
  // compared with it before any money moves (see runPayout), so a second lookup here is not needed.
  const accountName = text(body.accountName, 80)
  if (accountName.length < 2) return reply({ error: 'Please confirm the name on the account.' }, 400)

  const reasons: string[] = []
  if (result.winners.length > 1) reasons.push(`TIE: ${result.winners.map((w) => w.nickname).join(', ')} all finished first. Decide who is paid.`)
  if (edition.prize > MAX_AUTO_NAIRA) reasons.push(`NOT AUTO-PAID: the prize is above the automatic limit of ₦${MAX_AUTO_NAIRA.toLocaleString('en-NG')}.`)
  if (!automatic) reasons.push('NOT AUTO-PAID: automatic payment is not set up. Pay by hand.')

  const { data: claim, error } = await db
    .from('prize_claims')
    .insert({
      edition_id: edition.id,
      room_code: edition.room_code,
      player_key: winner.key,
      nickname: winner.nickname,
      amount: edition.prize,
      bank_name: bankName,
      bank_code: automatic ? bankCode : '',
      account_number: accountNumber,
      account_name: accountName,
      note: result.winners.length > 1 ? reasons[0] : '',
      payout_note: reasons.filter((r) => !r.startsWith('TIE')).join(' '),
    })
    .select('id')
    .single()
  if (error?.code === '23505') return reply({ error: 'This prize has already been claimed.' }, 409)
  if (error) throw error

  let status: PayoutOutcome = 'pending'
  if (automatic && reasons.length === 0) {
    // Only one caller can move a claim out of "pending", so the prize can never be sent twice.
    status = await runPayout(
      { claimId: claim.id, amountNaira: edition.prize, bankCode, accountNumber, accountName, expectedName: accountName },
      paystack,
      async (from, patch) => {
        const { data, error: moveError } = await db.from('prize_claims').update(patch).eq('id', claim.id).in('status', from).select('id')
        if (moveError) throw moveError
        return !!data && data.length > 0
      },
    )
  }
  return reply({ ok: true, status })
}
