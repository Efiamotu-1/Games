import { ROOM_GAMES, type GameDefinition } from '../games/registry'
import { isTouchOnly } from '../shared/touch'
import { useTruthOrDareEnabled } from '../shared/featureFlags'

/** In the lobby: the host picks the next game, everyone else sees what was picked. */
export default function GamePicker({
  current,
  playerCount,
  isHost,
  onPick,
}: {
  current: GameDefinition
  playerCount: number
  isHost: boolean
  onPick: (game: GameDefinition) => void
}) {
  useTruthOrDareEnabled() // re-render if the switch is flipped in another tab
  const games = ROOM_GAMES.filter((game) => !game.hidden || game.id === current.id)

  return (
    <div className="rounded-2xl border border-neutral-800 bg-neutral-900/60 p-4 sm:p-5 space-y-3">
      <p className="text-sm font-medium text-neutral-300">
        Game {!isHost && <span className="text-neutral-500 font-normal">(picked by host)</span>}
      </p>

      {isHost && (
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
          {games.map((game) => {
            const tooMany = playerCount > game.maxPlayers
            const noKeyboard = !!game.desktopOnly && isTouchOnly()
            const selected = game.id === current.id
            return (
              <button
                key={game.id}
                type="button"
                disabled={tooMany || noKeyboard}
                onClick={() => !selected && onPick(game)}
                aria-pressed={selected}
                className={`rounded-xl border px-3 py-2.5 text-left text-sm font-medium transition-all disabled:opacity-40 disabled:cursor-not-allowed ${
                  selected
                    ? 'border-violet-400 bg-violet-500/15 text-violet-200'
                    : 'border-neutral-800 text-neutral-300 hover:border-neutral-600'
                }`}
              >
                {game.name}
                {(tooMany || game.desktopOnly) && (
                  <span className="block text-[10px] font-normal text-neutral-500">
                    {tooMany ? `Up to ${game.maxPlayers} players` : 'Computer only'}
                  </span>
                )}
              </button>
            )
          })}
        </div>
      )}

      <div>
        {!isHost && <p className="text-lg font-semibold text-violet-200">{current.name}</p>}
        <p className="text-xs text-neutral-400">{current.tagline}</p>
      </div>
    </div>
  )
}
