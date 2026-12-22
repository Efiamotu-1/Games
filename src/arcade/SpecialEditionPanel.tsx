import { useState } from 'react'
import { ROOM_GAMES } from '../games/registry'
import { endEdition, forgetPasscode, naira, savedPasscode, startEdition, type Edition } from '../shared/specialEdition'

const GAME_COUNTS = [3, 5, 8, 10, 0]

/** For the host, in the lobby: start a Special Edition with the rules they choose, or end the one that is running. */
export default function SpecialEditionPanel({ roomCode, playerId, edition }: { roomCode: string; playerId: string; edition: Edition | null }) {
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [passcode, setPasscode] = useState(savedPasscode)
  const [title, setTitle] = useState('Special Edition')
  const [message, setMessage] = useState('Thank you for playing with us!')
  const [prize, setPrize] = useState('')
  const [games, setGames] = useState<string[]>([])
  const [maxGames, setMaxGames] = useState(5)
  const [minPlayers, setMinPlayers] = useState(3)
  const [scoring, setScoring] = useState<'standard' | 'podium'>('standard')
  const [voting, setVoting] = useState(true)

  async function run(action: () => Promise<void>) {
    setBusy(true)
    setError(null)
    try {
      await action()
      setOpen(false)
    } catch (e) {
      const message = (e as Error).message
      // A wrong passcode shouldn't stay saved.
      if (message.includes('passcode')) forgetPasscode()
      setError(message)
    } finally {
      setBusy(false)
    }
  }

  // While players are voting, the voting card has the host's controls.
  if (edition?.status === 'voting') return null

  if (edition?.status === 'running') {
    return (
      <div className="rounded-2xl border border-amber-400/30 bg-amber-400/5 p-4 space-y-2">
        <p className="text-sm font-medium text-amber-200">⭐ {edition.title} is running</p>
        {!passcode && <PasscodeField value={passcode} onChange={setPasscode} />}
        <button
          disabled={busy || !passcode}
          onClick={() => {
            if (window.confirm('End this Special Edition now? The winner is whoever leads the Special Edition ranking.')) run(() => endEdition(passcode, edition.id, playerId))
          }}
          className="w-full rounded-xl border border-amber-400/50 py-2.5 text-sm font-medium text-amber-200 hover:border-amber-300 disabled:opacity-50"
        >
          {busy ? 'Ending…' : 'End Special Edition'}
        </button>
        {error && <p className="text-xs text-rose-300">{error}</p>}
      </div>
    )
  }

  if (!open) {
    return (
      <button
        onClick={() => setOpen(true)}
        className="w-full rounded-2xl border border-amber-400/40 bg-amber-400/10 py-3 text-sm font-semibold text-amber-200 hover:border-amber-300"
      >
        ⭐ Special Edition
      </button>
    )
  }

  const amount = Number(prize.replace(/\D/g, ''))
  const field = 'w-full rounded-xl border border-neutral-700 bg-neutral-950 px-3 py-2 text-sm outline-none focus:border-amber-400'
  const chip = (active: boolean) =>
    `rounded-xl border px-3 py-2 text-sm font-medium ${active ? 'border-amber-400 bg-amber-400/15 text-amber-200' : 'border-neutral-800 text-neutral-400 hover:border-neutral-600'}`

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        run(() => startEdition(passcode, roomCode, playerId, { title, message, prize: amount, games: voting ? [] : games, maxGames, minPlayers, scoring, voting }))
      }}
      className="rounded-2xl border border-amber-400/40 bg-neutral-900/60 p-4 sm:p-5 space-y-4"
    >
      <p className="text-sm font-semibold text-amber-200">⭐ Start a Special Edition</p>

      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block text-xs text-neutral-300">
          Prize (₦)
          <input value={prize} onChange={(e) => setPrize(e.target.value.replace(/\D/g, ''))} inputMode="numeric" required placeholder="20000" className={field} />
        </label>
        <label className="block text-xs text-neutral-300">
          Name
          <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={60} className={field} />
        </label>
      </div>
      <label className="block text-xs text-neutral-300">
        Message for the players
        <input value={message} onChange={(e) => setMessage(e.target.value)} maxLength={140} className={field} />
      </label>

      <div className="space-y-2">
        <p className="text-xs text-neutral-300">Which games</p>
        <div className="grid grid-cols-2 gap-2">
          <button type="button" aria-pressed={voting} onClick={() => setVoting(true)} className={chip(voting)}>
            Players vote
          </button>
          <button type="button" aria-pressed={!voting} onClick={() => setVoting(false)} className={chip(!voting)}>
            I choose
          </button>
        </div>
        <p className="text-[11px] text-neutral-500">
          {voting
            ? 'Everyone votes for up to 3 games and sees the ranking. You lock it in, and only the top games (as many as the number below, or 10 if it has no limit) can be played.'
            : 'You tick the games that count. None ticked means every game.'}
        </p>
      </div>

      {!voting && (
        <div className="space-y-2">
          <p className="text-xs text-neutral-300">Games that count (none ticked means every game)</p>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            {ROOM_GAMES.filter((g) => !g.hidden).map((g) => (
              <button
                type="button"
                key={g.id}
                aria-pressed={games.includes(g.id)}
                onClick={() => setGames((all) => (all.includes(g.id) ? all.filter((id) => id !== g.id) : [...all, g.id]))}
                className={`${chip(games.includes(g.id))} text-left`}
              >
                {g.name}
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="space-y-2">
        <p className="text-xs text-neutral-300">It ends after this many games</p>
        <div className="flex flex-wrap gap-2">
          {GAME_COUNTS.map((n) => (
            <button type="button" key={n} aria-pressed={maxGames === n} onClick={() => setMaxGames(n)} className={chip(maxGames === n)}>
              {n === 0 ? 'Until I end it' : n}
            </button>
          ))}
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-2">
          <p className="text-xs text-neutral-300">Scoring</p>
          <div className="grid grid-cols-2 gap-2">
            <button type="button" aria-pressed={scoring === 'standard'} onClick={() => setScoring('standard')} className={chip(scoring === 'standard')}>
              Standard
            </button>
            <button type="button" aria-pressed={scoring === 'podium'} onClick={() => setScoring('podium')} className={chip(scoring === 'podium')}>
              Podium
            </button>
          </div>
          <p className="text-[11px] text-neutral-500">
            {scoring === 'standard' ? '1 point for playing, +1 for each player you beat.' : '10, 6, 4, 2 for 1st to 4th, then 1. Wins matter more.'}
          </p>
        </div>
        <div className="space-y-2">
          <p className="text-xs text-neutral-300">Players needed to award the prize</p>
          <div className="grid grid-cols-4 gap-2">
            {[2, 3, 4, 5].map((n) => (
              <button type="button" key={n} aria-pressed={minPlayers === n} onClick={() => setMinPlayers(n)} className={chip(minPlayers === n)}>
                {n}
              </button>
            ))}
          </div>
        </div>
      </div>

      <PasscodeField value={passcode} onChange={setPasscode} />
      {error && <p className="text-xs text-rose-300">{error}</p>}

      <div className="flex gap-2">
        <button
          disabled={busy || amount < 1 || !passcode}
          className="flex-1 rounded-xl bg-amber-500 py-3 text-sm font-semibold text-neutral-950 hover:bg-amber-400 disabled:opacity-50"
        >
          {busy ? 'Starting…' : `${voting ? 'Start voting' : 'Start Special Edition'}${amount > 0 ? ` · ${naira(amount)}` : ''}`}
        </button>
        <button type="button" onClick={() => setOpen(false)} className="rounded-xl border border-neutral-700 px-4 text-sm text-neutral-300 hover:border-neutral-500">
          Cancel
        </button>
      </div>
      <p className="text-[11px] text-neutral-500">
        Everyone in the room sees the prize and the rules. Once the games are set, only those can be picked, and games played from then on count towards its own ranking.
      </p>
    </form>
  )
}

function PasscodeField({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <label className="block text-xs text-neutral-300">
      Owner passcode
      <input
        type="password"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        autoComplete="off"
        placeholder="Only you have this"
        className="w-full rounded-xl border border-neutral-700 bg-neutral-950 px-3 py-2 text-sm outline-none focus:border-amber-400"
      />
    </label>
  )
}
