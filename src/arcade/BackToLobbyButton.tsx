import { useState } from 'react'
import { returnRoomToLobby } from '../shared/roomApi'
import type { Room } from '../shared/types'
import { hasHostControls } from '../shared/hosting'

/**
 * On a game's final results: the host takes the whole room back to the lobby to pick the next game (or change the
 * settings). Everyone else is told to stay, and is moved there automatically when the host does it.
 */
export default function BackToLobbyButton({ room, selfId }: { room: Room; selfId: string }) {
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  const isHost = hasHostControls(room.players.find((p) => p.id === selfId))

  if (!isHost) {
    return <p className="flex-1 self-center text-center text-xs text-neutral-500">Stay here: the host picks the next game.</p>
  }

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
      {busy ? 'Opening lobby…' : failed ? 'Try again: next game' : 'Pick next game'}
    </button>
  )
}
