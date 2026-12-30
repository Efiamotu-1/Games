import { GAMES } from '../games/registry'
import SoundButton from './SoundButton'
import EventCountdown from './EventCountdown'
import { BUILT_BY, CONTACT } from '../shared/legal'
import { setTruthOrDareEnabled, useTruthOrDareEnabled } from '../shared/featureFlags'

interface HomeScreenProps {
  onPlaySolo: (gameId: string) => void
  onPlayWithFriends: (gameId: string) => void
  onStartRoom: () => void
  onJoinEvent: () => void
}

export default function HomeScreen({ onPlaySolo, onPlayWithFriends, onStartRoom, onJoinEvent }: HomeScreenProps) {
  // Subscribing re-renders this screen when the switch flips, so the card appears or disappears at once.
  const truthOrDare = useTruthOrDareEnabled()
  return (
    <div className="min-h-screen flex flex-col items-center px-4 py-6 sm:py-10">
      <header className="w-full max-w-4xl flex items-center justify-between mb-6 sm:mb-10">
        <div className="flex items-center gap-2 text-base sm:text-lg font-semibold tracking-tight">
          <span className="inline-block w-2 h-2 sm:w-2.5 sm:h-2.5 rounded-full bg-violet-400 shadow-[0_0_12px_2px_rgba(167,139,250,0.7)]" />
          Party Arcade
        </div>
        <div className="flex items-center gap-3">
          <button
            role="switch"
            aria-checked={truthOrDare}
            onClick={() => setTruthOrDareEnabled(!truthOrDare)}
            title="Shows or hides the Truth or Dare game on this device"
            className={`flex items-center gap-2.5 rounded-full border py-1.5 pl-3 pr-1.5 text-xs font-semibold transition-colors opacity-1 ${
              truthOrDare
                ? 'border-emerald-400/70 bg-emerald-500/15 text-emerald-200'
                : 'border-neutral-700 text-neutral-300 hover:border-neutral-500'
            }`}
          >
            {truthOrDare ? 'ON' : 'OFF'}
            <span
              className={`relative inline-block h-5 w-9 rounded-full transition-colors ${
                truthOrDare ? 'bg-emerald-400' : 'bg-neutral-700'
              }`}
            >
              <span
                className={`absolute top-0.5 h-4 w-4 rounded-full bg-white transition-all ${
                  truthOrDare ? 'left-[1.1rem]' : 'left-0.5'
                }`}
              />
            </span>
          </button>
          <SoundButton music inline />
        </div>
      </header>

      <main className="w-full max-w-4xl flex-1 space-y-6 sm:space-y-8">
        <EventCountdown onJoin={onJoinEvent} />
        <div className="text-center space-y-2">
          <h1 className="text-2xl sm:text-4xl font-semibold tracking-tight">We&apos;re bored. Open Party Arcade.</h1>
          <p className="text-sm sm:text-base text-neutral-400">Pick a game, invite friends, and keep score.</p>
          <button
            onClick={onStartRoom}
            className="mt-2 inline-block rounded-2xl bg-violet-500 hover:bg-violet-400 px-6 py-3 text-sm font-semibold text-white transition-colors"
          >
            Start or join a room
          </button>
          <p className="text-xs text-neutral-500">One link for your whole group. Switch games without leaving.</p>
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {/* Games that are not built yet are only listed while developing, never on the live site. */}
          {GAMES.filter((game) => !game.hidden && (game.available || import.meta.env.DEV)).map((game) => (
            <div
              key={game.id}
              className={`rounded-2xl border p-5 transition-all ${
                game.available
                  ? 'border-neutral-800 bg-neutral-900/60'
                  : 'border-neutral-900 bg-neutral-950/50 opacity-50'
              }`}
            >
              <div className="flex items-center justify-between mb-2">
                <h2 className="font-semibold text-lg">{game.name}</h2>
                {!game.available && (
                  <span className="text-[10px] uppercase tracking-wide text-neutral-500 border border-neutral-800 rounded-full px-2 py-0.5">
                    Coming soon
                  </span>
                )}
                {game.available && game.desktopOnly && (
                  <span
                    title="Played with a mouse and keyboard, so it isn't playable on a phone"
                    className="text-[10px] uppercase tracking-wide text-neutral-400 border border-neutral-700 rounded-full px-2 py-0.5"
                  >
                    Keyboard &amp; mouse
                  </span>
                )}
              </div>
              <p className="text-sm text-neutral-400 mb-3">{game.tagline}</p>
              <p className="text-xs text-neutral-500 mb-4">
                {game.minPlayers <= 1 ? 'Any number of players' : `${game.minPlayers}+ players`}
              </p>

              {game.available && (
                <div className="flex gap-2">
                  {game.supportsSolo && (
                    <button
                      onClick={() => onPlaySolo(game.id)}
                      className={`flex-1 py-2 rounded-lg text-xs transition-colors ${
                        // Solo is the primary action when there is no multiplayer mode.
                        game.multiplayerComponent
                          ? 'border border-neutral-700 hover:border-neutral-500 font-medium'
                          : 'bg-violet-500 hover:bg-violet-400 text-white font-semibold'
                      }`}
                    >
                      {game.soloLabel ?? 'Practice Solo'}
                    </button>
                  )}
                  {game.multiplayerComponent && (
                    <button
                      onClick={() => onPlayWithFriends(game.id)}
                      className="flex-1 py-2 rounded-lg bg-violet-500 hover:bg-violet-400 text-white text-xs font-semibold transition-colors"
                    >
                      Play with friends
                    </button>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      </main>

      <footer className="mt-10 space-y-1 text-center text-xs text-neutral-500 sm:mt-16">
        <p>Open → Join → Play.</p>
        <p>
          <a href="/terms" className="underline hover:text-neutral-300">Terms</a> ·{' '}
          <a href="/privacy" className="underline hover:text-neutral-300">Privacy</a>
          {CONTACT && (
            <>
              {' '}· <a href={`mailto:${CONTACT}`} className="underline hover:text-neutral-300">Contact</a>
            </>
          )}
        </p>
        <p className="pt-2 text-neutral-600">© {new Date().getFullYear()} Party Arcade{BUILT_BY ? ` · ${BUILT_BY}` : ''}</p>
      </footer>
    </div>
  )
}
