import { useState } from 'react'
import { GAMES } from '../games/registry'
import { followEmails, rankResults, useRoomResults, type ResultRow } from '../shared/ranking'
import { serverNow } from '../shared/serverTime'

const MEDALS = ['🥇', '🥈', '🥉']

type Period = 'today' | 'yesterday' | 'all'

const PERIODS: { id: Period; label: string; title: string; empty: string }[] = [
  { id: 'today', label: 'Today', title: "Today's ranking", empty: 'No games finished yet. Every game you play here counts.' },
  { id: 'yesterday', label: 'Yesterday', title: "Yesterday's ranking", empty: 'No games were finished yesterday.' },
  { id: 'all', label: 'All time', title: 'All-time ranking', empty: 'No games finished yet. Every game you play here counts.' },
]

/** Days run midnight to midnight in Lagos, matching the database. */
function lagosDay(daysAgo: number): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Lagos' }).format(new Date(serverNow() - daysAgo * 86_400_000))
}

/** The winners of each of these games, newest first. */
function gamesPlayed(rows: ResultRow[]) {
  const sessions = new Map<string, ResultRow[]>()
  for (const row of rows) sessions.set(row.session, [...(sessions.get(row.session) ?? []), row])
  return [...sessions.entries()].map(([session, results]) => ({
    session,
    name: GAMES.find((g) => g.id === results[0].game_id)?.name ?? results[0].game_id,
    winners: results.filter((r) => r.placement === 1).map((r) => r.nickname),
    at: results[0].created_at,
  }))
}

/** The room's ranking across every game: for today, for yesterday, and since the room began. */
export default function RoomLeaderboard({ roomCode }: { roomCode: string }) {
  const rows = followEmails(useRoomResults(roomCode))
  const [period, setPeriod] = useState<Period>('today')

  const { title, empty } = PERIODS.find((p) => p.id === period)!
  const day = lagosDay(period === 'yesterday' ? 1 : 0)
  const shown = period === 'all' ? rows : rows.filter((r) => r.day === day)
  const ranked = rankResults(shown)
  const games = gamesPlayed(shown)

  return (
    <div className="rounded-2xl border border-neutral-800 bg-neutral-900/60 p-4 sm:p-5 space-y-3">
      <p className="text-sm font-medium text-neutral-300">{title}</p>

      <div role="tablist" aria-label="Ranking period" className="grid grid-cols-3 gap-2">
        {PERIODS.map((p) => (
          <button
            key={p.id}
            type="button"
            role="tab"
            aria-selected={p.id === period}
            onClick={() => setPeriod(p.id)}
            className={`rounded-full border px-3 py-1.5 text-xs font-medium transition-colors ${
              p.id === period
                ? 'border-violet-400 bg-violet-500/15 text-violet-200'
                : 'border-neutral-800 text-neutral-400 hover:border-neutral-600'
            }`}
          >
            {p.label}
          </button>
        ))}
      </div>

      {ranked.length === 0 ? (
        <p className="text-center text-sm text-neutral-500 py-3">{empty}</p>
      ) : (
        <div className="space-y-2">
          {ranked.map((player, i) => (
            <div
              key={player.key}
              className={`flex items-center gap-3 rounded-xl border px-3 sm:px-4 py-2.5 ${
                i < 3 ? 'border-amber-400/20 bg-amber-400/5' : 'border-neutral-800 bg-neutral-900/40'
              }`}
            >
              <span className="w-6 text-center text-xs font-semibold text-neutral-500 shrink-0">{MEDALS[i] ?? i + 1}</span>
              <div className="flex-1 min-w-0">
                <p className="font-medium text-sm truncate">{player.nickname}</p>
                <p className="text-xs text-neutral-500">
                  {player.games} {player.games === 1 ? 'game' : 'games'} · {player.wins} {player.wins === 1 ? 'win' : 'wins'}
                </p>
              </div>
              <span className="font-semibold tabular-nums text-sm shrink-0">{player.points} {player.points === 1 ? 'pt' : 'pts'}</span>
            </div>
          ))}
        </div>
      )}

      {/* All time would be too long a list, so it only gets the count */}
      {period === 'all' && games.length > 0 && (
        <p className="text-xs text-neutral-500">
          {games.length} {games.length === 1 ? 'game' : 'games'} played
        </p>
      )}

      {period !== 'all' && games.length > 0 && (
        <details className="text-xs text-neutral-500">
          <summary className="cursor-pointer select-none">
            {games.length} {games.length === 1 ? 'game' : 'games'} played
          </summary>
          <ul className="mt-2 space-y-1">
            {games.map((g) => (
              <li key={g.session} className="flex justify-between gap-3">
                <span className="truncate">
                  {g.name} · won by {g.winners.join(' & ')}
                </span>
                <span className="shrink-0 text-neutral-600">{new Date(g.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
              </li>
            ))}
          </ul>
        </details>
      )}

      <p className="text-[11px] text-neutral-600">1 point for playing a game, plus 1 for each player you beat. Truth or Dare doesn't count.</p>
    </div>
  )
}
