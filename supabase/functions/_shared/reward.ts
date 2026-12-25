// The rules for the free airtime / data reward every Special Edition player can claim, paid through the Flutterwave
// Bills API. (It was VTpass; that code is kept below, commented out, in case it is switched back on.) No Deno or
// database code in here, so it can be tested with pretend Flutterwave replies. The claim-reward Edge Function hands it
// the real ones.
//
// The rule that matters most: a reward is sent at most once. A claim is first moved to "processing" in one step only
// one caller can win. When we cannot tell whether it went through, the claim STAYS "processing" and is settled by
// asking Flutterwave about that exact reference (a "requery"), never by sending again.

export interface VtResult {
  status: number
  // deno-lint-ignore no-explicit-any
  body: any
}
/** Buys the airtime or data bundle. Throws if there was no reply at all. */
export type PayCall = (req: RewardRequest) => Promise<VtResult>
/** Asks Flutterwave what became of a payment. Throws if there was no reply at all. */
export type RequeryCall = (reference: string) => Promise<VtResult>

export type Kind = 'airtime' | 'data'
export type Network = 'mtn' | 'airtel' | 'glo' | '9mobile'

export const NETWORKS: Record<Network, { label: string; match: RegExp }> = {
  mtn: { label: 'MTN', match: /\bmtn\b/i },
  airtel: { label: 'Airtel', match: /airtel/i },
  glo: { label: 'Glo', match: /\bglo\b/i },
  '9mobile': { label: '9mobile', match: /9\s*mobile|etisalat/i },
}
// VTPASS (switched off): service ids per network.
// /** VTpass service ids. The airtime ones and mtn-data come from VTpass's own pages; check the others in the sandbox. */
// export const NETWORKS: Record<Network, { label: string; airtime: string; data: string }> = {
//   mtn: { label: 'MTN', airtime: 'mtn', data: 'mtn-data' },
//   airtel: { label: 'Airtel', airtime: 'airtel', data: 'airtel-data' },
//   glo: { label: 'Glo', airtime: 'glo', data: 'glo-data' },
//   '9mobile': { label: '9mobile', airtime: 'etisalat', data: 'etisalat-data' },
// }
export const isNetwork = (v: unknown): v is Network => typeof v === 'string' && Object.prototype.hasOwnProperty.call(NETWORKS, v)

/** A Nigerian mobile number as +234XXXXXXXXXX, or null if it does not look like one. */
export function normalisePhone(raw: string): string | null {
  const digits = raw.replace(/[\s\-().]/g, '')
  let national: string
  if (/^\+234\d{10}$/.test(digits)) national = digits.slice(4)
  else if (/^234\d{10}$/.test(digits)) national = digits.slice(3)
  else if (/^0\d{10}$/.test(digits)) national = digits.slice(1)
  else return null
  // Mobile numbers start 7, 8 or 9 (0701, 0803, 0903 ...).
  return /^[789]\d{9}$/.test(national) ? `+234${national}` : null
}

/** +2348031234567 -> 08031234567, the way the telcos' billers want it. */
export const localPhone = (phone: string) => `0${phone.slice(4)}`

/** +2348031234567 -> 0803 ••• 4567, for showing back to the player. */
export function maskPhone(phone: string): string {
  const national = localPhone(phone)
  return `${national.slice(0, 4)} ••• ${national.slice(-4)}`
}

/** One reference per attempt: the claim's own id, then the attempt number. Flutterwave refuses a reference it has seen. */
export const requestId = (claimId: string, attempt: number) => `PA${claimId.replace(/-/g, '')}A${attempt}`

export interface Bundle {
  /** "BILLER|ITEM": the biller and item codes Flutterwave needs to pay for it. */
  code: string
  name: string
}
export const splitCode = (code: string): { biller: string; item: string } | null => {
  const [biller, item, ...rest] = code.split('|')
  return biller && item && rest.length === 0 && /^[\w-]+$/.test(biller) && /^[\w-]+$/.test(item) ? { biller, item } : null
}

/** A bill item in a Flutterwave "items" reply. */
export interface FlwItem {
  biller_code?: string
  item_code?: string
  name?: string
  biller_name?: string
  short_name?: string
  amount?: number | string
  is_airtime?: boolean | null
  is_data?: boolean | null
}

/** The data bundles among these items that cost exactly `amount` naira. */
export function bundlesFor(items: FlwItem[], amount: number): Bundle[] {
  const seen = new Set<string>()
  const out: Bundle[] = []
  for (const it of items) {
    const name = String(it?.name ?? it?.short_name ?? it?.biller_name ?? '')
    if (typeof it?.biller_code !== 'string' || typeof it?.item_code !== 'string' || !name) continue
    const code = `${it.biller_code}|${it.item_code}`
    if (Number(it.amount) !== amount || seen.has(code)) continue
    if (it.is_airtime) continue
    // Only real data: it names a size (MB, GB, TB), and is not a calls or SMS bundle.
    if (!/\d\s*(mb|gb|tb)\b/i.test(name) || /voice|talk|sms|call/i.test(name)) continue
    seen.add(code)
    out.push({ code, name })
  }
  return out
}

/** The airtime item among these (the one that is airtime and takes any amount, or exactly this amount). */
export function airtimeItem(items: FlwItem[], amount: number): { biller: string; item: string } | null {
  const it = items.find((i) => i?.is_airtime && typeof i.biller_code === 'string' && typeof i.item_code === 'string' && (Number(i.amount) === 0 || !i.amount || Number(i.amount) === amount))
  return it ? { biller: it.biller_code!, item: it.item_code! } : null
}

export interface RewardRequest {
  kind: Kind
  network: Network
  /** The number in the form 08031234567. */
  phone: string
  amountNaira: number
  /** Where to pay: the biller and item codes (for airtime, found by the function; for data, the chosen bundle's). */
  billerCode: string
  itemCode: string
  requestId: string
}

/** What Flutterwave is sent to buy it. */
export const payBody = (r: RewardRequest) => ({ country: 'NG', customer_id: r.phone, amount: r.amountNaira, reference: r.requestId })

// VTPASS (switched off): request ids, bundle lists and the request body.
// /** VTpass wants request ids to begin with today's date and time, 12 digits, in Lagos time (UTC+1). */
// export function lagosStamp(now: Date): string {
//   const lagos = new Date(now.getTime() + 3600_000)
//   const p = (n: number, w = 2) => String(n).padStart(w, '0')
//   return `${lagos.getUTCFullYear()}${p(lagos.getUTCMonth() + 1)}${p(lagos.getUTCDate())}${p(lagos.getUTCHours())}${p(lagos.getUTCMinutes())}`
// }
//
// /** One id per attempt: the date stamp, the claim's own id, then the attempt number. VTpass refuses an id it has seen. */
// export const requestId = (now: Date, claimId: string, attempt: number) => `${lagosStamp(now)}${claimId.replace(/-/g, '')}a${attempt}`
//
// export interface Bundle {
//   code: string
//   name: string
// }
// /** The data bundles in a VTpass variations reply that cost exactly `amount` naira. (VTpass sometimes spells the list "varations".) */
// // deno-lint-ignore no-explicit-any
// export function bundlesFor(body: any, amount: number): Bundle[] {
//   const list = body?.content?.variations ?? body?.content?.varations
//   if (!Array.isArray(list)) return []
//   const seen = new Set<string>()
//   const out: Bundle[] = []
//   for (const v of list) {
//     if (typeof v?.variation_code !== 'string' || typeof v?.name !== 'string') continue
//     if (Number(v.variation_amount) !== amount || seen.has(v.variation_code)) continue
//     // Only real data: it names a size (MB, GB, TB), and is not a calls or SMS bundle (VTpass lists those too).
//     if (!/\d\s*(mb|gb|tb)\b/i.test(v.name) || /voice|talk|sms|call/i.test(v.name)) continue
//     seen.add(v.variation_code)
//     out.push({ code: v.variation_code, name: v.name })
//   }
//   return out
// }
//
// export interface RewardRequest {
//   kind: Kind
//   network: Network
//   /** The number in the form 08031234567. */
//   phone: string
//   amountNaira: number
//   /** Data only: the bundle's variation code. */
//   variationCode?: string
//   requestId: string
// }
//
// export function payBody(r: RewardRequest): Record<string, unknown> {
//   if (r.kind === 'airtime') return { request_id: r.requestId, serviceID: NETWORKS[r.network].airtime, amount: r.amountNaira, phone: r.phone }
//   return { request_id: r.requestId, serviceID: NETWORKS[r.network].data, billersCode: r.phone, variation_code: r.variationCode, amount: r.amountNaira, phone: r.phone }
// }

export interface RewardPatch {
  status: 'pending' | 'processing' | 'sent' | 'failed'
  note?: string
  request_id?: string
  attempts?: number
  sent_at?: string
}
/** Changes a claim only if it is in one of the `from` states. Says whether it did. */
export type RewardMover = (from: string[], patch: RewardPatch) => Promise<boolean>

/** busy: kept for the app's messages; Flutterwave has no "same number just topped up" refusal, so it is never returned now. */
export type RewardOutcome = 'sent' | 'failed' | 'busy' | 'processing'

const reasonOf = (res: VtResult) => `${res.status} ${String(res.body?.message ?? '').slice(0, 100)}`.trim()

/** A refusal that might really mean "I already have that one": never treated as a clean failure. */
const MAYBE_DONE = /duplicate|already|exist|pending|process|queue|timeout|try again/i

/** What a Flutterwave reply says: it was delivered, it was refused, or we cannot tell yet. */
export function classify(res: VtResult): { state: 'sent' | 'failed' | 'unknown'; reason: string } {
  const message = String(res.body?.message ?? '')
  if (res.status === 200 && res.body?.status === 'success') return { state: 'sent', reason: '' }
  // A plain refusal (bad number, no such item, not enough balance in the Flutterwave wallet, bad key): nothing was bought.
  if ([400, 401, 403, 404, 422].includes(res.status) && res.body?.status === 'error' && !MAYBE_DONE.test(message)) {
    return { state: 'failed', reason: reasonOf(res) }
  }
  // Pending, a timeout, an odd answer, a server error: only a requery can say.
  return { state: 'unknown', reason: reasonOf(res) }
}

// VTPASS (switched off): codes and replies.
// /** busy: refused as a likely duplicate of a purchase to the same number seconds ago; fine to try again in a minute. */
// export type RewardOutcome = 'sent' | 'failed' | 'busy' | 'processing'
//
// /** Codes that mean VTpass did not (and will not) do it: a refusal, a bad request, a locked account, a reversal. 019 is
//  * "likely duplicate": the same number was bought for within the last 30 seconds. It was refused, so trying again later is safe. */
// const REFUSED = new Set(['010', '011', '012', '013', '016', '017', '018', '019', '021', '022', '023', '024', '027', '028', '030', '031', '032', '034', '035', '040', '085', '087', '091'])
//
// const reasonOf = (res: VtResult) => `${String(res.body?.code ?? `HTTP ${res.status}`)} ${String(res.body?.response_description ?? '').slice(0, 100)}`.trim()
//
// /** What a VTpass reply says: it was delivered, it was refused, or we cannot tell yet. */
// export function classify(res: VtResult): { state: 'sent' | 'failed' | 'unknown'; reason: string } {
//   const code = String(res.body?.code ?? '')
//   const status = res.body?.content?.transactions?.status
//   if (code === '000' && status === 'delivered') return { state: 'sent', reason: '' }
//   if (REFUSED.has(code)) return { state: 'failed', reason: reasonOf(res) }
//   // Pending, processing, an odd answer, a server error: only a requery can say.
//   return { state: 'unknown', reason: reasonOf(res) }
// }

const CHECK = "CHECK FLUTTERWAVE BEFORE SENDING BY HAND"

export async function runReward(req: RewardRequest, attempt: number, pay: PayCall, move: RewardMover): Promise<RewardOutcome> {
  // Only one caller gets past this, so a double tap or a retry can never send it twice. A claim that is already
  // "processing" or "sent" is never started again; only a new one, or one that definitely failed.
  if (!(await move(['pending', 'failed'], { status: 'processing', note: '', request_id: req.requestId, attempts: attempt }))) return 'processing'

  let res: VtResult
  try {
    res = await pay(req)
  } catch {
    await move(['processing'], { status: 'processing', note: `${CHECK}: no reply to the request, it may have gone through.` })
    return 'processing'
  }
  const c = classify(res)
  if (c.state === 'sent') {
    await move(['processing'], { status: 'sent', sent_at: new Date().toISOString(), note: '' })
    return 'sent'
  }
  if (c.state === 'failed') {
    await move(['processing'], { status: 'failed', note: `NOT SENT: ${c.reason}` })
    return 'failed'
  }
  await move(['processing'], { status: 'processing', note: `${CHECK}: ${c.reason}.` })
  return 'processing'
}

/** Settles a claim that is "processing" by asking Flutterwave about its reference. Never sends anything. */
export async function settleReward(requestIdToCheck: string, requery: RequeryCall, move: RewardMover): Promise<RewardOutcome> {
  let res: VtResult
  try {
    res = await requery(requestIdToCheck)
  } catch {
    return 'processing'
  }
  // Flutterwave has never seen this reference (a clean "not found"): nothing was sent.
  if (res.status === 404 || (res.status === 400 && /not found|no (record|bill|transaction)|does not exist|invalid reference/i.test(String(res.body?.message ?? '')))) {
    return (await move(['processing'], { status: 'failed', note: 'NOT SENT: Flutterwave has no record of the request.' })) ? 'failed' : 'processing'
  }
  // A bill that Flutterwave can look up by this reference was bought.
  if (res.status === 200 && res.body?.status === 'success' && res.body?.data) {
    return (await move(['processing'], { status: 'sent', sent_at: new Date().toISOString(), note: '' })) ? 'sent' : 'processing'
  }
  return 'processing'
}
