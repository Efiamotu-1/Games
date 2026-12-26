import { useEffect, useMemo, useRef, useState } from 'react'
import { deviceId } from '../shared/identity'
import { followEmails, useRoomResults } from '../shared/ranking'
import { emailKey } from '../shared/email'
import { OWNER_EMAIL, claimStatus, fetchBanks, isWinner, naira, rankEdition, resolveAccount, submitClaim, type Bank, type Edition } from '../shared/specialEdition'
import type { Player } from '../shared/types'

/** Shown to the winner once the Special Edition is over: lets them claim the prize. */
export default function ClaimPrize({ roomCode, self, edition }: { roomCode: string; self: Player; edition: Edition }) {
  const rows = followEmails(useRoomResults(roomCode))
  const [claim, setClaim] = useState<string | null>(null)
  const [claiming, setClaiming] = useState(false)
  // Every key the ranking might know this player by.
  const own = useMemo(() => [self.emailKey, self.deviceId, deviceId(), self.id].filter((k): k is string => !!k), [self.emailKey, self.deviceId, self.id])

  const result = rankEdition(rows, edition)

  // The one person who can run a Special Edition is not meant to take the prize: if they top the ranking, everyone is told about the rematch.
  const [ownerKey, setOwnerKey] = useState<string | null>(null)
  useEffect(() => {
    let cancelled = false
    emailKey(roomCode, OWNER_EMAIL).then((k) => !cancelled && setOwnerKey(k))
    return () => {
      cancelled = true
    }
  }, [roomCode])
  const ownerWon = !!ownerKey && result.over && result.winners.length === 1 && result.winners[0].aliases.includes(ownerKey)

  const mine = !ownerWon && result.over && result.players >= edition.min_players && result.winners.some((w) => isWinner(w, own))

  useEffect(() => {
    if (!mine) return
    let cancelled = false
    claimStatus(edition.id).then((status) => !cancelled && setClaim(status))
    return () => {
      cancelled = true
    }
  }, [mine, edition.id, claiming])

  // While the payment is on its way, keep looking so "Paid" appears by itself.
  useEffect(() => {
    if (claim !== 'processing') return
    const timer = window.setInterval(() => claimStatus(edition.id).then(setClaim), 8000)
    return () => window.clearInterval(timer)
  }, [claim, edition.id])

  if (result.over && result.players < edition.min_players) {
    return <p className="text-center text-sm text-amber-100/70">Not enough players took part to award the prize ({result.players} of {edition.min_players}).</p>
  }
  if (ownerWon) {
    return (
      <div className="rounded-2xl border border-amber-400/40 bg-amber-400/10 p-4 text-center space-y-1">
        <p className="text-sm font-semibold text-amber-200">🔁 There will be a rematch</p>
        <p className="text-sm text-amber-100/80">
          The host topped this Special Edition, so we'll play again to pick a neutral winner. The rematch is on New Year's Day, unless the players agree on another time.
        </p>
      </div>
    )
  }
  if (!mine) {
    return result.over && result.winners[0] ? (
      <p className="text-center text-sm text-amber-100/80">
        🏆 {result.winners.map((w) => w.nickname).join(' & ')} {result.winners.length > 1 ? 'tied and won' : 'won'} the {naira(edition.prize)} prize. Well played, everyone!
      </p>
    ) : null
  }

  return (
    <div className="rounded-2xl border border-emerald-400/40 bg-emerald-400/10 p-4 text-center space-y-2">
      <p className="text-sm font-semibold text-emerald-200">🎉 You won the Special Edition! {naira(edition.prize)} is yours.</p>
      {claim === 'paid' && <p className="text-sm text-emerald-100">Paid. Enjoy, and thank you for playing! 💚</p>}
      {claim === 'processing' && <p className="text-sm text-emerald-100">Your prize is on its way to your account. This page updates when it arrives.</p>}
      {claim === 'pending' && <p className="text-sm text-emerald-100">Your claim is in. We'll send it to your account within 24 hours.</p>}
      {claim === 'failed' && <p className="text-sm text-rose-300">The payment did not go through. The host will sort it out with you, so keep this room link.</p>}
      {claim === 'rejected' && <p className="text-sm text-rose-300">This claim could not be accepted. Message the host if you think that's a mistake.</p>}
      {claim === null && !claiming && (
        <>
          {result.winners.length > 1 && <p className="text-xs text-emerald-100/70">You tied for first. The host will decide who is paid.</p>}
          <button onClick={() => setClaiming(true)} className="rounded-xl bg-emerald-500 px-5 py-2.5 text-sm font-semibold text-white hover:bg-emerald-400">
            Claim prize
          </button>
        </>
      )}
      {claim === null && claiming && <ClaimForm editionId={edition.id} own={own} onClose={() => setClaiming(false)} />}
    </div>
  )
}

function ClaimForm({ editionId, own, onClose }: { editionId: string; own: string[]; onClose: () => void }) {
  // undefined: still loading the banks. null: automatic payment is not available, so the bank is typed.
  const [banks, setBanks] = useState<Bank[] | null | undefined>(undefined)
  const [bankCode, setBankCode] = useState('')
  const [bankName, setBankName] = useState('')
  const [accountNumber, setAccountNumber] = useState('')
  const [typedName, setTypedName] = useState('')
  /** The name the bank gave for this account, once looked up. */
  const [found, setFound] = useState<string | null>(null)
  const [looking, setLooking] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    fetchBanks()
      .then(setBanks)
      .catch(() => setBanks(null))
  }, [])

  // Once the bank and all 10 digits are in, ask the bank whose account it is, so the winner can check it is theirs.
  // Answers already found for a bank and number are kept, so switching back and forth doesn't ask again.
  const looked = useRef(new Map<string, string>())
  useEffect(() => {
    setFound(null)
    setError(null)
    if (!banks || !bankCode || accountNumber.length !== 10) return
    const key = `${bankCode}:${accountNumber}`
    const known = looked.current.get(key)
    if (known) return setFound(known)
    let cancelled = false
    setLooking(true)
    // A short wait, so a quick change of bank doesn't send a lookup for every stop along the way.
    const timer = window.setTimeout(() => {
      resolveAccount(editionId, own, bankCode, bankName, accountNumber)
        .then((name) => {
          looked.current.set(key, name)
          if (!cancelled) setFound(name)
        })
        .catch((e) => !cancelled && setError((e as Error).message))
        .finally(() => !cancelled && setLooking(false))
    }, 600)
    return () => {
      cancelled = true
      window.clearTimeout(timer)
      setLooking(false)
    }
  }, [banks, bankCode, bankName, accountNumber, editionId, own])

  async function send(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      await submitClaim(editionId, own, {
        bankName,
        bankCode: banks ? bankCode : undefined,
        accountNumber,
        accountName: banks ? (found ?? '') : typedName,
      })
      onClose()
    } catch (err) {
      setError((err as Error).message)
      setBusy(false)
    }
  }

  const field = 'w-full rounded-xl border border-neutral-700 bg-neutral-950 px-3 py-2 text-sm outline-none focus:border-emerald-400'
  if (banks === undefined) return <p className="text-xs text-emerald-100/70">Loading banks…</p>

  const ready = banks ? !!found : bankName.trim().length >= 2 && typedName.trim().length >= 2
  return (
    <form onSubmit={send} className="space-y-2 text-left">
      <label className="block text-xs text-neutral-300">
        Bank
        {banks ? (
          <select
            value={bankCode}
            onChange={(e) => {
              setBankCode(e.target.value)
              setBankName(banks.find((b) => b.code === e.target.value)?.name ?? '')
            }}
            required
            className={field}
          >
            <option value="">Choose your bank</option>
            {banks.map((b) => (
              <option key={b.code} value={b.code}>
                {b.name}
              </option>
            ))}
          </select>
        ) : (
          <input value={bankName} onChange={(e) => setBankName(e.target.value)} required maxLength={60} placeholder="e.g. Opay, GTBank" className={field} />
        )}
      </label>
      <label className="block text-xs text-neutral-300">
        Account number
        <input
          value={accountNumber}
          onChange={(e) => setAccountNumber(e.target.value.replace(/\D/g, '').slice(0, 10))}
          required
          inputMode="numeric"
          pattern="\d{10}"
          title="10 digits"
          placeholder="10 digits"
          className={field}
        />
      </label>
      {banks ? (
        <>
          {looking && <p className="text-xs text-emerald-100/70">Checking the account…</p>}
          {found && (
            <p className="rounded-xl border border-emerald-400/40 bg-emerald-400/10 px-3 py-2 text-sm text-emerald-100">
              This account belongs to <span className="font-semibold">{found}</span>. Is that you? The prize goes here.
            </p>
          )}
        </>
      ) : (
        <label className="block text-xs text-neutral-300">
          Name on the account
          <input value={typedName} onChange={(e) => setTypedName(e.target.value)} required maxLength={80} className={field} />
        </label>
      )}
      {error && <p className="text-xs text-rose-300">{error}</p>}
      <div className="flex gap-2 pt-1">
        <button disabled={busy || !ready} className="flex-1 rounded-xl bg-emerald-500 py-2.5 text-sm font-semibold text-white hover:bg-emerald-400 disabled:opacity-50">
          {busy ? 'Sending…' : banks ? 'Yes, send my prize' : 'Send claim'}
        </button>
        <button type="button" onClick={onClose} className="rounded-xl border border-neutral-700 px-4 text-sm text-neutral-300 hover:border-neutral-500">
          Cancel
        </button>
      </div>
      <p className="text-[11px] text-neutral-400">
        {banks
          ? 'Only send it if the name above is yours: money sent to the wrong account cannot be taken back. Your bank details are only used to pay your prize.'
          : 'Double-check the details: the money goes exactly where you put it. They are only used to pay your prize.'}
      </p>
    </form>
  )
}
