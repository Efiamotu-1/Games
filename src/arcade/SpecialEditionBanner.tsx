import { GAMES } from '../games/registry'
import { useRoomResults } from '../shared/ranking'
import { naira, rankEdition, scoringText, type Edition } from '../shared/specialEdition'

const MEDALS = ['🥇', '🥈', '🥉']

/** In the lobby: the prize, the rules and the edition's own live ranking, where everyone can see what they play for. */
export default function SpecialEditionBanner({ roomCode, edition }: { roomCode: string; edition: Edition }) {
  const result = rankEdition(useRoomResults(roomCode), edition)
  const names = edition.games.map((id) => GAMES.find((g) => g.id === id)?.name ?? id)
  const gamesLeft = edition.max_games > 0 ? Math.max(0, edition.max_games - result.games) : null

  return (
    <div className="rounded-3xl border border-amber-400/40 bg-gradient-to-br from-amber-400/15 to-amber-400/5 p-5 space-y-4 shadow-[0_0_40px_-12px_rgba(251,191,36,0.5)]">
      <div className="text-center">
        <p className="text-xs font-semibold uppercase tracking-widest text-amber-300">⭐ {edition.title}</p>
        <p className="mt-1 text-4xl sm:text-5xl font-bold tracking-tight text-amber-100">🏆 {naira(edition.prize)}</p>
        <p className="mt-2 text-sm text-amber-100/80">
          {result.over ? 'This Special Edition is over.' : 'Top the Special Edition ranking and the prize is all yours. Winner takes all.'}
        </p>
        {edition.message && <p className="mt-1 text-xs text-amber-100/60">{edition.message}</p>}
      </div>

      <ul className="space-y-1 text-xs text-amber-100/70">
        <li>
          {edition.max_games > 0
            ? result.over
              ? `All ${edition.max_games} games played.`
              : `${gamesLeft} of ${edition.max_games} games left to play (${result.games} played).`
            : `Runs until the host ends it · ${result.games} games played.`}
        </li>
        <li>{names.length > 0 ? `Games that count: ${names.join(', ')}.` : 'Every game counts.'}</li>
        <li>{scoringText(edition.scoring)}</li>
        <li>Needs at least {edition.min_players} players to award the prize.</li>
      </ul>

      <div className="space-y-2">
        <p className="text-xs font-medium uppercase tracking-wide text-amber-200/80">Special Edition ranking</p>
        {result.standings.length === 0 ? (
          <p className="text-center text-sm text-amber-100/60 py-2">No games played yet. The first win goes to the top.</p>
        ) : (
          result.standings.slice(0, 8).map((s, i) => (
            <div key={s.key} className="flex items-center gap-3 rounded-xl border border-amber-400/20 bg-neutral-950/40 px-3 py-2">
              <span className="w-6 text-center text-xs font-semibold text-amber-200/80">{MEDALS[i] ?? i + 1}</span>
              <span className="min-w-0 flex-1 truncate text-sm font-medium">{s.nickname}</span>
              <span className="text-xs text-neutral-400">
                {s.wins} {s.wins === 1 ? 'win' : 'wins'}
              </span>
              <span className="text-sm font-semibold tabular-nums">{s.points} pts</span>
            </div>
          ))
        )}
      </div>
    </div>
  )
}

/** During a game: a small reminder of what is at stake. */
export function SpecialEditionPill({ edition }: { edition: Edition }) {
  return (
    <div className="pointer-events-none fixed bottom-3 left-1/2 z-30 -translate-x-1/2 rounded-full border border-amber-400/40 bg-neutral-950/90 px-4 py-1.5 text-xs font-semibold text-amber-200 shadow-lg">
      ⭐ {edition.title} · 🏆 {naira(edition.prize)}
    </div>
  )
}
