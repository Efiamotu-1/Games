import { useState } from 'react'
import { returnRoomToLobby } from '../shared/roomApi'
import type { Room } from '../shared/types'

/**
 * For the host on a game's final results: takes the whole room back to the lobby to change the settings (or
 * the game mode) and start again. Everyone else is moved there automatically when the host does it.
 */
export default function BackToLobbyButton({ room, selfId }: { room: Room; selfId: string }) {
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  const isHost = room.players.find((p) => p.id === selfId)?.isHost ?? false

  if (!isHost) return null

  async function go() {
    setBusy(true)
    setFailed(false)
    try {
      await returnRoomToLobby(room.code)
    } catch {
      setFailed(true)
      setBusy(false)
    }
  }

  return (
    <button
      onClick={go}
      disabled={busy}
      className="flex-1 rounded-xl border border-neutral-700 py-3 text-sm font-medium transition-colors hover:border-neutral-500 disabled:opacity-50"
    >
      {busy ? 'Opening lobby…' : failed ? 'Try again: change settings' : 'Change settings'}
    </button>
  )
}
