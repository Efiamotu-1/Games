// Supabase Edge Function: every player of a finished Special Edition can claim free airtime or a data bundle.
//
// It checks, on the server, that the edition is over, enough players took part, and that the person asking really
// played in it (it works the ranking out itself from the room's results). Then it saves their phone number, privately,
// and buys the airtime or data bundle through the Flutterwave Bills API. One reward per player and per phone number.
// (It used to be VTpass; that code is still here, commented out.)
//
// The amount is always the server's own, never the app's, and a data bundle is only accepted if Flutterwave lists it at
// exactly that price.
//
// COLLECT-ONLY (the default): nothing is bought. The player's network, number and choice of airtime or data are saved
// as a "pending" claim, privately, and you send it by hand. Read them with the query at the bottom of
// schema_rewards.sql, then mark each one sent:  update reward_claims set status = 'sent', sent_at = now() where id = '...';
// To buy it automatically instead (Flutterwave, needs FLW_SECRET_KEY and a fixed IP that is whitelisted there):
//   supabase secrets set REWARD_AUTO_SEND=true
//
// Actions (body.action):
//   info     -> { enabled, amount }          whether rewards are switched on, and the worth of each one
//   bundles  -> { bundles: [{code, name}] }  the data bundles a network has at exactly that price
//   claim    -> { ok: true, status, phone }  sends the reward
//   check    -> { ok: true, status }         asks Flutterwave what became of a reward that was still on its way
//
// Secrets (supabase secrets set NAME=value):
//   REWARD_AUTO_SEND    "true" to buy the airtime or data automatically. Default: off, rewards are only collected.
//   FLW_SECRET_KEY      (only with REWARD_AUTO_SEND) your Flutterwave secret key (FLWSECK-...), Dashboard > Settings > API keys. A test-mode key buys nothing
//                       real; a live key spends your Flutterwave balance. Without it rewards are off.
//   (VTPASS_API_KEY, VTPASS_PUBLIC_KEY, VTPASS_SECRET_KEY, VTPASS_SANDBOX: VTpass is switched off, these are not read.)
//   REWARD_NAIRA        what each reward is worth, in naira (airtime of that amount, or a bundle priced at it). Default 500.
//                       Set 0 to switch rewards off.
//   REWARD_MAX_CLAIMS   most rewards for one edition: a cap on what it can cost you. Default 100.
// SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are provided to Edge Functions automatically.
//
// Deploy:  supabase functions deploy claim-reward

import { createClient } from 'npm:@supabase/supabase-js@2'
import { editionResult, isWinner, type Edition, type PrizeRow, type EditionResult } from '../_shared/prizeRanking.ts'
import {
  NETWORKS, airtimeItem, bundlesFor, isNetwork, localPhone, maskPhone, normalisePhone, payBody, requestId, runReward, settleReward, splitCode,
  type Bundle, type FlwItem, type Kind, type Network, type PayCall, type RequeryCall, type RewardPatch, type VtResult,
} from '../_shared/reward.ts'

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
    console.error('claim-reward failed', e)
    return reply({ error: 'Something went wrong. Please try again.' }, 500)
  }
})

const text = (v: unknown, max: number) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '')

const FLW_KEY = Deno.env.get('FLW_SECRET_KEY')
const HOST = 'https://api.flutterwave.com'
const AMOUNT = Math.max(0, Math.floor(Number(Deno.env.get('REWARD_NAIRA') ?? '500') || 0))
const MAX_CLAIMS = Math.max(1, Math.floor(Number(Deno.env.get('REWARD_MAX_CLAIMS') ?? '100') || 100))
const AUTO_SEND = Deno.env.get('REWARD_AUTO_SEND') === 'true'
const enabled = AMOUNT > 0 && (!AUTO_SEND || !!FLW_KEY)

async function call(method: 'GET' | 'POST', path: string, body?: unknown): Promise<VtResult> {
  const headers: Record<string, string> = { Authorization: `Bearer ${FLW_KEY}`, ...(body === undefined ? {} : { 'Content-Type': 'application/json' }) }
  const res = await fetch(`${HOST}${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body), signal: AbortSignal.timeout(25_000) })
  return { status: res.status, body: await res.json().catch(() => null) }
}
const pay: PayCall = (r) => call('POST', `/v3/billers/${encodeURIComponent(r.billerCode)}/items/${encodeURIComponent(r.itemCode)}/payment`, payBody(r))
const requery: RequeryCall = (reference) => call('GET', `/v3/bills/${encodeURIComponent(reference)}?verbose=1`)

const cache = new Map<string, { at: number; items: FlwItem[] }>()
/** Every bill item Flutterwave sells for a network, in one category (AIRTIME or MOBILEDATA). Cached for an hour. */
async function itemsOf(category: 'AIRTIME' | 'MOBILEDATA', network: Network): Promise<FlwItem[]> {
  const key = `${category}:${network}`
  const hit = cache.get(key)
  if (hit && Date.now() - hit.at < 3600_000) return hit.items
  const billers = await call('GET', `/v3/bills/${category}/billers?country=NG`)
  if (billers.status !== 200 || !Array.isArray(billers.body?.data)) throw new Error(`Could not load the ${category} billers.`)
  const mine = (billers.body.data as { biller_code?: string; name?: string; short_name?: string }[]).filter(
    (b) => typeof b.biller_code === 'string' && NETWORKS[network].match.test(`${b.name ?? ''} ${b.short_name ?? ''}`),
  )
  const items: FlwItem[] = []
  for (const b of mine) {
    const res = await call('GET', `/v3/billers/${encodeURIComponent(b.biller_code!)}/items`)
    if (res.status !== 200 || !Array.isArray(res.body?.data)) throw new Error(`Could not load the items of ${b.biller_code}.`)
    items.push(...(res.body.data as FlwItem[]).map((it) => ({ ...it, biller_code: it.biller_code ?? b.biller_code })))
  }
  cache.set(key, { at: Date.now(), items })
  return items
}

/** The data bundles a network has at exactly the reward price. */
async function bundles(network: Network): Promise<Bundle[]> {
  return bundlesFor(await itemsOf('MOBILEDATA', network), AMOUNT)
}

// VTPASS (switched off). To go back to it: restore this, and the old payBody/classify/requestId in reward.ts.
// const API_KEY = Deno.env.get('VTPASS_API_KEY')
// const PUBLIC_KEY = Deno.env.get('VTPASS_PUBLIC_KEY')
// const SECRET_KEY = Deno.env.get('VTPASS_SECRET_KEY')
// const HOST = Deno.env.get('VTPASS_SANDBOX') === 'true' ? 'https://sandbox.vtpass.com' : 'https://vtpass.com'
// const AMOUNT = Math.max(0, Math.floor(Number(Deno.env.get('REWARD_NAIRA') ?? '500') || 0))
// const MAX_CLAIMS = Math.max(1, Math.floor(Number(Deno.env.get('REWARD_MAX_CLAIMS') ?? '100') || 100))
// const enabled = !!API_KEY && !!PUBLIC_KEY && !!SECRET_KEY && AMOUNT > 0
//
// async function call(method: 'GET' | 'POST', path: string, body?: unknown): Promise<VtResult> {
//   // VTpass: reading uses the api key and public key, buying and checking use the api key and secret key.
//   const headers: Record<string, string> = { 'api-key': API_KEY!, ...(method === 'GET' ? { 'public-key': PUBLIC_KEY! } : { 'secret-key': SECRET_KEY!, 'Content-Type': 'application/json' }) }
//   const res = await fetch(`${HOST}${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body), signal: AbortSignal.timeout(25_000) })
//   return { status: res.status, body: await res.json().catch(() => null) }
// }
// const pay: PayCall = (body) => call('POST', '/api/pay', body)
// const requery: RequeryCall = (id) => call('POST', '/api/requery', { request_id: id })
//
// const bundleCache = new Map<string, { at: number; bundles: Bundle[] }>()
// /** The bundles a network has at exactly the reward price. * /
// async function bundles(network: Network): Promise<Bundle[]> {
//   const hit = bundleCache.get(network)
//   if (hit && Date.now() - hit.at < 3600_000) return hit.bundles
//   const res = await call('GET', `/api/service-variations?serviceID=${NETWORKS[network].data}`)
//   if (res.status !== 200) throw new Error(`Could not load the ${network} bundles.`)
//   const list = bundlesFor(res.body, AMOUNT)
//   bundleCache.set(network, { at: Date.now(), bundles: list })
//   return list
// }

type Claim = { id: string; status: string; attempts: number; request_id: string }

async function handle(req: Request): Promise<Response> {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (req.method !== 'POST') return reply({ error: 'Use POST.' }, 405)

  let body: Record<string, unknown>
  try {
    body = await req.json()
  } catch {
    return reply({ error: 'Bad request.' }, 400)
  }
  if (body.action === 'info') return reply({ enabled, amount: enabled ? AMOUNT : 0 })
  if (!enabled) return reply({ error: 'Rewards are not switched on yet.' }, 503)

  if (body.action === 'bundles') {
    if (!AUTO_SEND) return reply({ bundles: [] })
    if (!isNetwork(body.network)) return reply({ error: 'Choose a network.' }, 400)
    try {
      return reply({ bundles: await bundles(body.network) })
    } catch (e) {
      console.error('bundles failed', e)
      return reply({ error: 'Could not load the data bundles right now. You can still choose airtime.' }, 503)
    }
  }

  const editionId = text(body.editionId, 50)
  const ownKeys = Array.isArray(body.ownKeys) ? body.ownKeys.map((k) => text(k, 120)).filter(Boolean).slice(0, 10) : []
  if (!editionId || ownKeys.length === 0) return reply({ error: 'Bad request.' }, 400)

  const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)

  const { data: edition } = await db.from('special_editions').select('*').eq('id', editionId).maybeSingle<Edition>()
  if (!edition) return reply({ error: 'That Special Edition was not found.' }, 404)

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
    return reply({ error: `It needed at least ${edition.min_players} players. Only ${result.players} took part.` }, 400)
  }
  const player = result.standings.find((s) => isWinner(s, ownKeys))
  if (!player) return reply({ error: 'Only players who took part in this Special Edition can claim a reward.' }, 403)

  // This player's own claim, found by the key the ranking knows them by, or by any other key their results were
  // written under (so signing in by email or switching devices doesn't lose it).
  const keys = [...new Set([player.key, ...player.aliases, ...ownKeys])]
  const findClaim = async (): Promise<{ data: Claim | null; error: { message: string } | null }> => {
    const byKey = await db.from('reward_claims').select('id, status, attempts, request_id').eq('edition_id', edition.id).eq('player_key', player.key).maybeSingle<Claim>()
    if (byKey.error || byKey.data) return byKey
    const byAlias = await db.from('reward_claims').select('id, status, attempts, request_id').eq('edition_id', edition.id).overlaps('aliases', keys).limit(1)
    return { data: (byAlias.data?.[0] as Claim | undefined) ?? null, error: byAlias.error }
  }
  const { data: existing, error: lookupError } = await findClaim()
  if (lookupError) throw lookupError

  const mover = (id: string) => async (from: string[], patch: RewardPatch) => {
    const { data, error } = await db.from('reward_claims').update(patch).eq('id', id).in('status', from).select('id')
    if (error) throw error
    return !!data && data.length > 0
  }

  // ---- check: ask Flutterwave about a reward that was still on its way. Never sends anything. ----
  if (body.action === 'check') {
    if (!existing) return reply({ ok: true, status: null })
    if (!AUTO_SEND || existing.status !== 'processing' || !existing.request_id) return reply({ ok: true, status: existing.status })
    return reply({ ok: true, status: await settleReward(existing.request_id, requery, mover(existing.id)) })
  }

  // ---- claim ----
  const phone = normalisePhone(text(body.phone, 30))
  if (!phone) return reply({ error: 'That does not look like a Nigerian mobile number. Use something like 0803 123 4567.' }, 400)
  const kind: Kind | null = body.kind === 'airtime' || body.kind === 'data' ? body.kind : null
  if (!kind) return reply({ error: 'Choose airtime or data.' }, 400)
  if (!isNetwork(body.network)) return reply({ error: 'Choose your network.' }, 400)
  const network: Network = body.network

  // A data bundle is only accepted if Flutterwave lists it for this network at exactly the reward price.
  let bundle: Bundle | undefined
  if (kind === 'data' && AUTO_SEND) {
    let list: Bundle[]
    try {
      list = await bundles(network)
    } catch {
      return reply({ error: 'Could not load the data bundles right now. Please try again, or choose airtime.' }, 503)
    }
    bundle = list.find((b) => b.code === text(body.variationCode, 80))
    if (!bundle) return reply({ error: 'Choose one of the data bundles shown.' }, 400)
  }

  const details = { phone, kind, network, bundle_code: bundle?.code ?? '', bundle_name: bundle?.name ?? '' }
  let claim: Claim
  if (existing) {
    if (existing.status === 'sent') return reply({ ok: true, status: 'sent', phone: maskPhone(phone) })
    if (existing.status === 'processing' && !AUTO_SEND) return reply({ ok: true, status: 'processing', phone: maskPhone(phone) })
    if (existing.status === 'processing') return reply({ ok: true, status: await settleReward(existing.request_id, requery, mover(existing.id)), phone: maskPhone(phone) })
    // A claim that failed (or never started): the player may fix the number or switch and try again.
    const { error } = await db.from('reward_claims').update(details).eq('id', existing.id).in('status', ['pending', 'failed'])
    if (error?.code === '23505') return reply({ error: 'That number has already been used by another player in this Special Edition. Please use a different number.' }, 409)
    if (error) throw error
    claim = existing
  } else {
    const { count, error: countError } = await db.from('reward_claims').select('id', { count: 'exact', head: true }).eq('edition_id', edition.id)
    if (countError) throw countError
    if ((count ?? 0) >= MAX_CLAIMS) return reply({ error: 'All the rewards for this Special Edition have been given out. Thank you for playing!' }, 409)

    const { data: created, error } = await db
      .from('reward_claims')
      .insert({ edition_id: edition.id, room_code: edition.room_code, player_key: player.key, aliases: player.aliases, nickname: player.nickname, amount: AMOUNT, ...details })
      .select('id, status, attempts, request_id')
      .single<Claim>()
    if (error?.code === '23505') {
      // Either this player already has a claim (a second tap, another tab): tell them it is on its way.
      const again = await findClaim()
      if (again.data) return reply({ ok: true, status: again.data.status, phone: maskPhone(phone) })
      // Or the number belongs to someone else's claim.
      return reply({ error: 'That number has already been used by another player in this Special Edition. Please use a different number.' }, 409)
    }
    if (error) throw error
    claim = created
  }

  // Collect-only: the details are saved (above) and the claim stays "pending" for you to send by hand.
  if (!AUTO_SEND) return reply({ ok: true, status: 'pending', phone: maskPhone(phone) })

  // Where to pay: the chosen bundle's own codes, or the network's airtime item.
  let target = bundle ? splitCode(bundle.code) : null
  if (kind === 'airtime') {
    try {
      target = airtimeItem(await itemsOf('AIRTIME', network), AMOUNT)
    } catch (e) {
      console.error('airtime lookup failed', e)
      return reply({ error: 'Could not reach the airtime service right now. Please try again in a minute.' }, 503)
    }
  }
  if (!target) return reply({ error: `Airtime and data for ${NETWORKS[network].label} are not available right now.` }, 503)

  const attempt = claim.attempts + 1
  const status = await runReward(
    { kind, network, phone: localPhone(phone), amountNaira: AMOUNT, billerCode: target.biller, itemCode: target.item, requestId: requestId(claim.id, attempt) },
    attempt,
    pay,
    mover(claim.id),
  )
  if (status === 'busy') return reply({ error: 'Another top-up to that number just went through. Please wait a minute, then try again.' }, 429)
  if (status === 'failed') return reply({ error: 'We could not send it. Check the number and the network, then try again.' }, 422)
  return reply({ ok: true, status, phone: maskPhone(phone) })
}
