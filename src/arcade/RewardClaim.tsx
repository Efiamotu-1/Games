import { useEffect, useMemo, useState } from 'react'
import { deviceId } from '../shared/identity'
import { followEmails, useRoomResults } from '../shared/ranking'
import {
  REWARD_NETWORKS, checkReward, claimReward, isWinner, naira, rankEdition, rewardBundles, rewardInfo, rewardStatus,
  type DataBundle, type Edition, type RewardNetwork,
} from '../shared/specialEdition'
import type { Player } from '../shared/types'

/** Shown to every player of a finished Special Edition except the winner: free airtime or data as a thank-you for playing. */
export default function RewardClaim({ roomCode, self, edition }: { roomCode: string; self: Player; edition: Edition }) {
  const rows = followEmails(useRoomResults(roomCode))
  const own = useMemo(() => [self.emailKey, self.deviceId, deviceId(), self.id].filter((k): k is string => !!k), [self.emailKey, self.deviceId, self.id])
  const result = rankEdition(rows, edition)
  const played = result.over && result.players >= edition.min_players && result.standings.some((s) => isWinner(s, own))
  // The winner is paid the cash prize instead, so the airtime and data reward is for everyone else.
  const won = result.winners.some((w) => isWinner(w, own))

  const [amount, setAmount] = useState<number | null>(null) // null: not known yet, 0: switched off
  const [status, setStatus] = useState<string | null | undefined>(undefined) // undefined: still asking
  const [sentTo, setSentTo] = useState<string | null>(null)

  const [kind, setKind] = useState<'airtime' | 'data'>('airtime')
  const [network, setNetwork] = useState<RewardNetwork | null>(null)
  const [bundles, setBundles] = useState<DataBundle[] | null | undefined>(undefined) // undefined: loading, null: could not load
  const [bundle, setBundle] = useState('')
  const [phone, setPhone] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!played || won) return
    let cancelled = false
    rewardInfo()
      .then((info) => !cancelled && setAmount(info.enabled ? info.amount : 0))
      .catch(() => !cancelled && setAmount(0))
    rewardStatus(edition.id, own).then((s) => !cancelled && setStatus(s))
    return () => {
      cancelled = true
    }
  }, [played, won, edition.id, own])

  // The bundles a network has at the reward price, once the player has chosen data and a network.
  useEffect(() => {
    setBundle('')
    if (kind !== 'data' || !network) return
    let cancelled = false
    setBundles(undefined)
    rewardBundles(network)
      .then((list) => !cancelled && (setBundles(list), list.length === 1 && setBundle(list[0].code)))
      .catch(() => !cancelled && setBundles(null))
    return () => {
      cancelled = true
    }
  }, [kind, network])

  // While the reward is on its way, ask what became of it so "sent" appears by itself.
  useEffect(() => {
    if (status !== 'processing') return
    const timer = window.setInterval(() => checkReward(edition.id, own).then((s) => s && setStatus(s)).catch(() => {}), 10_000)
    return () => window.clearInterval(timer)
  }, [status, edition.id, own])

  if (!played || won || !amount || status === undefined) return null

  async function send(e: React.FormEvent) {
    e.preventDefault()
    if (!network) return
    setBusy(true)
    setError(null)
    try {
      const out = await claimReward(edition.id, own, { kind, network, phone, variationCode: kind === 'data' ? bundle : undefined })
      setStatus(out.status)
      setSentTo(out.phone)
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setBusy(false)
    }
  }

  const what = kind === 'data' ? 'data' : 'airtime'
  const ready = !!network && phone.replace(/\D/g, '').length >= 10 && (kind === 'airtime' || !!bundle)
  const chip = (on: boolean) =>
    `rounded-xl border px-3 py-2 text-sm font-medium transition-colors ${on ? 'border-sky-400 bg-sky-400/20 text-sky-100' : 'border-neutral-700 text-neutral-300 hover:border-neutral-500'}`

  return (
    <div className="rounded-2xl border border-sky-400/40 bg-sky-400/10 p-4 text-center space-y-2">
      <p className="text-sm font-semibold text-sky-200">🎁 Thanks for playing! Here's {naira(amount)} free airtime or data, on us.</p>
      {status === 'sent' && (
        <p className="text-sm text-sky-100">
          Your {naira(amount)} reward{sentTo ? ` for ${sentTo}` : ''} has been sent. Enjoy! 💙
        </p>
      )}
      {status === 'processing' && <p className="text-sm text-sky-100">Your reward is on its way. This updates by itself. If it has not arrived after a few minutes, tell the host.</p>}
      {status !== 'sent' && status !== 'processing' && (
        <form onSubmit={send} className="space-y-3 text-left">
          <div className="grid grid-cols-2 gap-2">
            <button type="button" onClick={() => setKind('airtime')} className={chip(kind === 'airtime')}>
              📞 Airtime
            </button>
            <button type="button" onClick={() => setKind('data')} className={chip(kind === 'data')}>
              📶 Data
            </button>
          </div>
          <div>
            <p className="mb-1 text-xs text-neutral-300">Your network</p>
            <div className="grid grid-cols-4 gap-2">
              {REWARD_NETWORKS.map((n) => (
                <button key={n.id} type="button" onClick={() => setNetwork(n.id)} className={chip(network === n.id)}>
                  {n.label}
                </button>
              ))}
            </div>
          </div>
          {kind === 'data' && network && (
            <div>
              <p className="mb-1 text-xs text-neutral-300">Choose your data bundle</p>
              {bundles === undefined && <p className="text-xs text-sky-100/70">Loading bundles…</p>}
              {bundles === null && <p className="text-xs text-rose-300">Could not load the bundles. Try again, or choose airtime.</p>}
              {bundles && bundles.length === 0 && <p className="text-xs text-amber-200">{REWARD_NETWORKS.find((n) => n.id === network)?.label} has no data bundle at {naira(amount)}. Please choose airtime instead.</p>}
              {bundles && bundles.length > 0 && (
                <div className="space-y-2">
                  {bundles.map((b) => (
                    <button key={b.code} type="button" onClick={() => setBundle(b.code)} className={`${chip(bundle === b.code)} w-full text-left`}>
                      {b.name}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
          <label className="block text-xs text-neutral-300">
            Phone number to receive the {what}
            <input
              value={phone}
              onChange={(e) => setPhone(e.target.value.replace(/[^\d+\s]/g, '').slice(0, 18))}
              required
              inputMode="tel"
              autoComplete="tel"
              placeholder="0803 123 4567"
              className="mt-1 w-full rounded-xl border border-neutral-700 bg-neutral-950 px-3 py-2 text-sm outline-none focus:border-sky-400"
            />
          </label>
          {status === 'failed' && !error && <p className="text-xs text-rose-300">The last try did not go through. Check the number and the network, then try again.</p>}
          {error && <p className="text-xs text-rose-300">{error}</p>}
          <button disabled={busy || !ready} className="w-full rounded-xl bg-sky-500 py-2.5 text-sm font-semibold text-white hover:bg-sky-400 disabled:opacity-50">
            {busy ? 'Sending…' : `Send my ${naira(amount)} ${what}`}
          </button>
          <p className="text-[11px] text-neutral-400">One per player. Pick the network the number is on right now, or it may not arrive. Your number is only used to send this.</p>
        </form>
      )}
    </div>
  )
}
