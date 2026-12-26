import { useState } from 'react'
import { ROOM_GAMES, type GameDefinition } from '../games/registry'
import { isTouchOnly } from '../shared/touch'
import { useTruthOrDareEnabled } from '../shared/featureFlags'

/** In the lobby: the host picks the next game, everyone else sees what was picked. */
export default function GamePicker({
  current,
  allowed,
  roomCode,
  isHost,
  onPick,
}: {
  current: GameDefinition
  /** If given, only these games (and the current one) can be picked. */
  allowed?: string[]
  /** Used to remember which games the host removed from this room's list. */
  roomCode?: string
  isHost: boolean
  onPick: (game: GameDefinition) => void
}) {
  useTruthOrDareEnabled() // re-render if the switch is flipped in another tab
  const storeKey = `room-removed-games:${roomCode ?? ''}`
  const [removed, setRemoved] = useState<string[]>(() => {
    try {
      const v = JSON.parse(localStorage.getItem(storeKey) ?? '[]')
      return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []
    } catch {
      return []
    }
  })
  const saveRemoved = (next: string[]) => {
    setRemoved(next)
    try {
      localStorage.setItem(storeKey, JSON.stringify(next))
    } catch {
      /* private mode: removal just lasts until reload */
    }
  }
  const games = ROOM_GAMES.filter((game) => (game.id === current.id || !removed.includes(game.id)) && (!game.hidden || game.id === current.id) && (!allowed || allowed.includes(game.id) || game.id === current.id))

  return (
    <div className="rounded-2xl border border-neutral-800 bg-neutral-900/60 p-4 sm:p-5 space-y-3">
      <p className="text-sm font-medium text-neutral-300">
        Game {!isHost && <span className="text-neutral-500 font-normal">(picked by host)</span>}
      </p>

      {isHost && (
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
          {games.map((game) => {
            const noKeyboard = !!game.desktopOnly && isTouchOnly()
            const selected = game.id === current.id
            return (
              <div key={game.id} className="relative">
              <button
                type="button"
                disabled={noKeyboard}
                onClick={() => !selected && onPick(game)}
                aria-pressed={selected}
                className={`w-full rounded-xl border px-3 py-2.5 text-left text-sm font-medium transition-all disabled:opacity-40 disabled:cursor-not-allowed ${
                  selected
                    ? 'border-violet-400 bg-violet-500/15 text-violet-200'
                    : 'border-neutral-800 text-neutral-300 hover:border-neutral-600'
                }`}
              >
                {game.name}
                {game.desktopOnly && <span className="block text-[10px] font-normal text-neutral-500">Computer only</span>}
              </button>
              {!selected && (
                <button
                  type="button"
                  aria-label={`Remove ${game.name} from this room`}
                  title="Remove from this room"
                  onClick={() => saveRemoved([...removed, game.id])}
                  className="absolute top-1 right-1 h-5 w-5 rounded-full text-xs leading-none text-neutral-500 hover:bg-neutral-800 hover:text-red-300"
                >
                  ✕
                </button>
              )}
              </div>
            )
          })}
        </div>
      )}
      {isHost && removed.length > 0 && (
        <button type="button" onClick={() => saveRemoved([])} className="text-xs text-neutral-500 hover:text-neutral-300 underline">
          Restore {removed.length} removed {removed.length === 1 ? 'game' : 'games'}
        </button>
      )}

      <div>
        {!isHost && <p className="text-lg font-semibold text-violet-200">{current.name}</p>}
        <p className="text-xs text-neutral-400">{current.tagline}</p>
      </div>
    </div>
  )
}
