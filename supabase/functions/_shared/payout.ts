// The money-moving rules for Special Edition prizes. No Deno or database code in here, so it can be tested with
// pretend Paystack replies. The Edge Functions hand it the real ones.
//
// The rule that matters most: a prize is sent at most once. A claim is first moved from "pending" to "processing" in
// one step that only one caller can win, and the Paystack reference is the claim's own id, which Paystack also
// refuses to use twice. When we cannot tell whether a transfer went through, the claim stays "processing" with a
// note, and is never put back to "pending", so nobody pays it by hand on top of it.

export interface PaystackResult {
  status: number
  // deno-lint-ignore no-explicit-any
  body: any
}
/** Calls Paystack. Throws if there was no reply at all. */
export type PaystackCall = (method: 'GET' | 'POST', path: string, body?: unknown) => Promise<PaystackResult>

export interface Patch {
  status: 'pending' | 'processing' | 'paid' | 'failed'
  payout_note?: string
  transfer_code?: string
  paid_at?: string
}
/** Changes a claim only if it is in one of the `from` states. Says whether it did. */
export type Mover = (from: string[], patch: Patch) => Promise<boolean>

export interface PayoutRequest {
  claimId: string
  amountNaira: number
  bankCode: string
  accountNumber: string
  accountName: string
  /** The name the winner was shown and confirmed. If the bank's name for the account differs, nothing is sent. */
  expectedName?: string
}

export type PayoutOutcome = 'paid' | 'processing' | 'pending' | 'failed'

const plain = (name: string) => name.toLowerCase().replace(/\s+/g, ' ').trim()

const reasonOf = (res: PaystackResult) => String(res.body?.message ?? `HTTP ${res.status}`).slice(0, 200)

export async function runPayout(req: PayoutRequest, paystack: PaystackCall, move: Mover): Promise<PayoutOutcome> {
  // Only one caller gets past this, so a double click or a retry can never send the prize twice.
  if (!(await move(['pending'], { status: 'processing', payout_note: '' }))) return 'processing'

  // 1. Who to pay. Nothing has been sent yet, so any trouble here safely goes back to "pending".
  let recipient: PaystackResult
  try {
    recipient = await paystack('POST', '/transferrecipient', {
      type: 'nuban',
      name: req.accountName,
      account_number: req.accountNumber,
      bank_code: req.bankCode,
      currency: 'NGN',
    })
  } catch {
    await move(['processing'], { status: 'pending', payout_note: 'AUTO-PAY NOT STARTED: could not reach Paystack. Pay by hand.' })
    return 'pending'
  }
  const recipientCode: unknown = recipient.body?.data?.recipient_code
  if (recipient.status >= 300 || recipient.body?.status !== true || typeof recipientCode !== 'string') {
    await move(['processing'], { status: 'pending', payout_note: `AUTO-PAY NOT STARTED: ${reasonOf(recipient)}. Pay by hand.` })
    return 'pending'
  }

  // Paystack checks the account when it makes the recipient. It must be the one the winner saw and confirmed.
  const bankName: unknown = recipient.body?.data?.details?.account_name
  if (req.expectedName && typeof bankName === 'string' && plain(bankName) !== plain(req.expectedName)) {
    await move(['processing'], {
      status: 'pending',
      payout_note: `NOT PAID: the winner confirmed "${req.expectedName}" but the bank says "${bankName}". Check, then pay by hand.`,
    })
    return 'pending'
  }

  // 2. Send it. From here a lost reply may still mean the money moved.
  let transfer: PaystackResult
  try {
    transfer = await paystack('POST', '/transfer', {
      source: 'balance',
      amount: Math.round(req.amountNaira * 100),
      recipient: recipientCode,
      reason: 'Party Arcade Special Edition prize',
      currency: 'NGN',
      reference: req.claimId,
    })
  } catch {
    await move(['processing'], { status: 'processing', payout_note: 'CHECK PAYSTACK BEFORE PAYING BY HAND: no reply to the transfer request, it may have gone through.' })
    return 'processing'
  }

  // A refusal in the 4xx range means Paystack did not create the transfer.
  if (transfer.status >= 400 && transfer.status < 500) {
    await move(['processing'], { status: 'pending', payout_note: `AUTO-PAY REFUSED: ${reasonOf(transfer)}. Pay by hand.` })
    return 'pending'
  }
  if (transfer.status >= 300 || transfer.body?.status !== true) {
    await move(['processing'], { status: 'processing', payout_note: `CHECK PAYSTACK BEFORE PAYING BY HAND: ${reasonOf(transfer)}.` })
    return 'processing'
  }

  const state: unknown = transfer.body?.data?.status
  const transfer_code: string | undefined = typeof transfer.body?.data?.transfer_code === 'string' ? transfer.body.data.transfer_code : undefined
  if (state === 'success') {
    await move(['processing'], { status: 'paid', paid_at: new Date().toISOString(), transfer_code })
    return 'paid'
  }
  if (state === 'otp') {
    await move(['processing'], {
      status: 'pending',
      transfer_code,
      payout_note: 'PAYSTACK IS WAITING FOR AN OTP. Turn off transfer OTP in Paystack (or approve this transfer there), or pay by hand, but not both.',
    })
    return 'pending'
  }
  if (state === 'failed' || state === 'reversed') {
    await move(['processing'], { status: 'failed', transfer_code, payout_note: `Paystack says the transfer ${state}.` })
    return 'failed'
  }
  // Queued: the webhook tells us when it lands.
  await move(['processing'], { status: 'processing', transfer_code })
  return 'processing'
}

/** What a Paystack webhook means for a claim, or null if it is not about a transfer. */
export function webhookChange(
  event: string,
  // deno-lint-ignore no-explicit-any
  data: any,
): { claimId: string; from: string[]; patch: Patch } | null {
  const reference: unknown = data?.reference
  if (typeof reference !== 'string' || !/^[0-9a-f-]{36}$/.test(reference)) return null
  const transfer_code: string | undefined = typeof data?.transfer_code === 'string' ? data.transfer_code : undefined
  if (event === 'transfer.success') {
    return { claimId: reference, from: ['processing', 'pending'], patch: { status: 'paid', paid_at: new Date().toISOString(), transfer_code } }
  }
  if (event === 'transfer.failed' || event === 'transfer.reversed') {
    const why = typeof data?.reason === 'string' ? `: ${data.reason.slice(0, 120)}` : ''
    return { claimId: reference, from: ['processing'], patch: { status: 'failed', transfer_code, payout_note: `Paystack reported ${event.replace('transfer.', '')}${why}. Check Paystack before paying by hand.` } }
  }
  return null
}

const hex = (bytes: ArrayBuffer) => [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, '0')).join('')

/** Paystack signs every webhook: HMAC-SHA512 of the raw body, with your secret key. */
export async function validSignature(secret: string, rawBody: string, signature: string | null): Promise<boolean> {
  if (!signature) return false
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-512' }, false, ['sign'])
  const expected = hex(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(rawBody)))
  // Compared without stopping at the first difference.
  let diff = expected.length ^ signature.length
  for (let i = 0; i < Math.max(expected.length, signature.length); i++) diff |= (expected.charCodeAt(i) || 0) ^ (signature.charCodeAt(i) || 0)
  return diff === 0
}
