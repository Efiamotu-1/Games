import { useEffect, useMemo, useRef, useState } from 'react'
import { ROOM_GAMES } from '../games/registry'
import type { Player } from '../shared/types'
import { naira, forgetPasscode, endEdition, lockEdition, savedPasscode, type Edition } from '../shared/specialEdition'
import { VOTES_PER_PLAYER, castVotes, cutAt, defaultPicks, finalGames, slotsFor, useEditionVotes } from '../shared/editionVotes'

/** In the lobby while a Special Edition is voting: everyone picks up to 3 games, sees the ranking, and the owner locks it in. */
export default function EditionVoting({
  edition,
  players,
  self,
  isOwner,
}: {
  edition: Edition
  players: Player[]
  self: Player
  /** The host who runs Special Editions: they see the lock-in controls. */
  isOwner: boolean
}) {
  const { votes, refresh } = useEditionVotes(edition.id)
  const [mine, setMine] = useState<string[] | null>(null)
  const [saveError, setSaveError] = useState<string | null>(null)
  const [passcode, setPasscode] = useState(savedPasscode)
  const [busy, setBusy] = useState(false)
  const [lockError, setLockError] = useState<string | null>(null)
  const [picks, setPicks] = useState<string[] | null>(null)

  // Only games this room can play: not hidden, enough players for it, and playable on a phone (most players are on one).
  const offered = useMemo(
    () => ROOM_GAMES.filter((g) => !g.hidden && !g.desktopOnly && g.minPlayers <= players.length),
    [players.length],
  )
  const name = (id: string) => ROOM_GAMES.find((g) => g.id === id)?.name ?? id
  const slots = slotsFor(edition.max_games)
  const offeredIds = offered.map((g) => g.id)
  const playerIds = players.map((p) => p.id)
  const cut = useMemo(() => cutAt(votes, playerIds, offeredIds, slots), [votes, playerIds.join(','), offeredIds.join(','), slots])

  // The player's own votes come from the server unless they have just changed them.
  const saved = votes.filter((v) => v.player_id === self.id).map((v) => v.game_id)
  const chosen = mine ?? saved
  const voters = new Set(votes.filter((v) => playerIds.includes(v.player_id)).map((v) => v.player_id)).size

  // The owner's tie-break: start from a fixed shuffle, reset whenever the tie itself changes.
  const tieKey = cut.tied.map((r) => r.id).join(',') + `/${cut.openSlots}`
  useEffect(() => setPicks(null), [tieKey])
  const tiePicks = picks ?? defaultPicks(cut.tied, cut.openSlots, edition.id)
  const final = finalGames(cut, tiePicks)

  // Saving is one request at a time, always the latest list, so quick taps can't overtake each other.
  const sending = useRef(false)
  const wanted = useRef<string[] | null>(null)
  async function flush() {
    if (sending.current) return
    sending.current = true
    try {
      while (wanted.current) {
        const list = wanted.current
        wanted.current = null
        try {
          await castVotes(edition.id, self.id, list)
          setSaveError(null)
        } catch (e) {
          setSaveError((e as Error).message)
          wanted.current = null
          setMine(null)
        }
      }
    } finally {
      sending.current = false
      refresh()
    }
  }

  function toggle(id: string) {
    const next = chosen.includes(id) ? chosen.filter((g) => g !== id) : chosen.length < VOTES_PER_PLAYER ? [...chosen, id] : chosen
    if (next === chosen) return
    setMine(next)
    wanted.current = next
    flush()
  }

  // Once the server shows what the player picked, show the server's copy again.
  useEffect(() => {
    if (mine && !sending.current && !wanted.current && mine.length === saved.length && mine.every((g) => saved.includes(g))) setMine(null)
  }, [mine, saved.join(',')]) // eslint-disable-line react-hooks/exhaustive-deps

  async function run(action: () => Promise<void>) {
    setBusy(true)
    setLockError(null)
    try {
      await action()
    } catch (e) {
      const message = (e as Error).message
      if (message.includes('passcode')) forgetPasscode()
      setLockError(message)
    } finally {
      setBusy(false)
    }
  }

  const top = Math.max(1, ...cut.ranked.map((r) => r.votes))
  const status = (id: string): 'in' | 'tied' | 'out' =>
    cut.sure.some((r) => r.id === id) ? 'in' : cut.tied.some((r) => r.id === id) ? (tiePicks.includes(id) ? 'in' : 'tied') : 'out'

  return (
    <div className="rounded-3xl border border-amber-400/40 bg-gradient-to-br from-amber-400/15 to-amber-400/5 p-5 space-y-4">
      <div className="text-center">
        <p className="text-xs font-semibold uppercase tracking-widest text-amber-300">⭐ {edition.title} · vote for the games</p>
        <p className="mt-1 text-3xl sm:text-4xl font-bold tracking-tight text-amber-100">🏆 {naira(edition.prize)}</p>
        <p className="mt-2 text-sm text-amber-100/80">
          Pick up to {VOTES_PER_PLAYER} games you would like to play. The top {Math.min(slots, offered.length)} become the games for this Special Edition.
        </p>
      </div>

      <p className="text-xs text-amber-100/70 text-center">
        {voters} of {players.length} {players.length === 1 ? 'player has' : 'players have'} voted · you have used {chosen.length} of {VOTES_PER_PLAYER} votes
      </p>

      {/* The list can be long, so it scrolls inside the card (with room to flick past it on a phone). */}
      <ul className="max-h-[55dvh] space-y-1.5 overflow-y-auto overscroll-contain rounded-xl pr-1 [-webkit-overflow-scrolling:touch]" aria-label="Games ranked by votes">
        {cut.ranked.map((r, i) => {
          const picked = chosen.includes(r.id)
          const state = status(r.id)
          const full = !picked && chosen.length >= VOTES_PER_PLAYER
          return (
            <li key={r.id}>
              <button
                type="button"
                onClick={() => toggle(r.id)}
                disabled={full}
                aria-pressed={picked}
                className={`relative w-full overflow-hidden rounded-xl border px-3 py-3 text-left transition-colors disabled:opacity-50 ${
                  picked ? 'border-amber-400 bg-amber-400/15' : 'border-amber-400/20 bg-neutral-950/40 hover:border-amber-400/50'
                }`}
              >
                <span className="absolute inset-y-0 left-0 bg-amber-400/15" style={{ width: `${(r.votes / top) * 100}%` }} aria-hidden />
                <span className="relative flex items-center gap-3">
                  <span className="w-5 text-center text-xs font-semibold text-amber-200/80">{i + 1}</span>
                  <span className="min-w-0 flex-1 text-sm font-medium leading-tight">
                    {picked && '✓ '}
                    {name(r.id)}
                  </span>
                  <span className="text-xs tabular-nums text-neutral-300">
                    {r.votes} {r.votes === 1 ? 'vote' : 'votes'}
                  </span>
                  <span
                    className={`w-14 text-right text-[10px] font-semibold uppercase tracking-wide ${
                      state === 'in' ? 'text-emerald-300' : state === 'tied' ? 'text-amber-300' : 'text-neutral-500'
                    }`}
                  >
                    {state === 'in' ? 'In' : state === 'tied' ? 'Tied' : 'Out'}
                  </span>
                </span>
              </button>
            </li>
          )
        })}
      </ul>
      {saveError && <p className="text-xs text-rose-300">{saveError}</p>}

      {isOwner ? (
        <div className="sticky bottom-0 -mx-5 -mb-5 space-y-3 rounded-b-3xl border-t border-amber-400/20 bg-neutral-950/95 px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-4 backdrop-blur">
          {cut.tied.length > 0 && (
            <div className="space-y-2">
              <p className="text-xs text-amber-100/80">
                {cut.tied.length} games are tied for the last {cut.openSlots === 1 ? 'place' : `${cut.openSlots} places`}. Choose which {cut.openSlots === 1 ? 'one gets' : `${cut.openSlots} get`} in.
              </p>
              <div className="flex flex-wrap gap-2">
                {cut.tied.map((r) => {
                  const on = tiePicks.includes(r.id)
                  return (
                    <button
                      type="button"
                      key={r.id}
                      aria-pressed={on}
                      onClick={() => setPicks(on ? tiePicks.filter((id) => id !== r.id) : [...tiePicks, r.id])}
                      className={`rounded-xl border px-3 py-1.5 text-xs font-medium ${on ? 'border-amber-400 bg-amber-400/15 text-amber-200' : 'border-neutral-700 text-neutral-400 hover:border-neutral-500'}`}
                    >
                      {on ? '✓ ' : ''}
                      {name(r.id)}
                    </button>
                  )
                })}
              </div>
              {tiePicks.length !== cut.openSlots && <p className="text-xs text-rose-300">Pick exactly {cut.openSlots}.</p>}
            </div>
          )}
          {voters === 0 && <p className="text-xs text-amber-100/70">Nobody has voted yet. Locking in now picks {final.length} games at random.</p>}
          {!passcode && (
            <label className="block text-xs text-neutral-300">
              Owner passcode
              <input
                type="password"
                value={passcode}
                onChange={(e) => setPasscode(e.target.value)}
                autoComplete="off"
                placeholder="Only you have this"
                className="w-full rounded-xl border border-neutral-700 bg-neutral-950 px-3 py-2 text-sm outline-none focus:border-amber-400"
              />
            </label>
          )}
          {lockError && <p className="text-xs text-rose-300">{lockError}</p>}
          <div className="flex gap-2">
            <button
              disabled={busy || !passcode || final.length === 0 || tiePicks.length !== cut.openSlots}
              onClick={() => run(() => lockEdition(passcode, edition.id, self.id, final))}
              className="flex-1 rounded-xl bg-amber-500 py-3 text-sm font-semibold text-neutral-950 hover:bg-amber-400 disabled:opacity-50"
            >
              {busy ? 'Locking in…' : `🔒 Lock in ${final.length} ${final.length === 1 ? 'game' : 'games'} and start`}
            </button>
            <button
              disabled={busy || !passcode}
              onClick={() => {
                if (window.confirm('Cancel this Special Edition? The votes are thrown away.')) run(() => endEdition(passcode, edition.id, self.id))
              }}
              className="rounded-xl border border-neutral-700 px-4 text-sm text-neutral-300 hover:border-neutral-500 disabled:opacity-50"
            >
              Cancel
            </button>
          </div>
        </div>
      ) : (
        <p className="text-center text-xs text-amber-100/60">The host locks in the top games when everyone has voted. You can change your votes until then.</p>
      )}
    </div>
  )
}
