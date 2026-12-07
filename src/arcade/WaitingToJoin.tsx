import { useEffect } from 'react'
import { leaveRoom } from '../shared/roomApi'
import type { Room } from '../shared/types'

/** What a late joiner sees until the next round or game begins. */
export default function WaitingToJoin({
  room,
  gameName,
  selfId,
  onExit,
  message,
}: {
  room: Room
  gameName: string
  selfId: string
  onExit: () => void
  /** Replaces the usual explanation, e.g. for a phone sitting out a computer-only game. */
  message?: string
}) {
  useEffect(() => {
    function handleUnload() {
      leaveRoom(selfId).catch(() => {})
    }
    window.addEventListener('beforeunload', handleUnload)
    return () => window.removeEventListener('beforeunload', handleUnload)
  }, [selfId])

  return (
    <div className="min-h-screen flex flex-col items-center justify-center gap-5 px-4 text-center">
      <p className="text-xs uppercase tracking-widest text-neutral-500">
        {gameName} · Room {room.code}
      </p>
      <h1 className="text-2xl font-semibold tracking-tight">You&apos;re in!</h1>
      <p className="max-w-sm text-sm text-neutral-400">
        {message ?? (room.status === 'finished'
          ? 'The last game just ended. You’ll join when the host starts the next one.'
          : 'A game is under way. You’ll join automatically at the next round, or the next game if this one has no more rounds.')}
      </p>
      <div className="flex max-w-md flex-wrap justify-center gap-2">
        {room.players.map((p) => (
          <span key={p.id} className="flex items-center gap-2 rounded-full border border-neutral-800 px-3 py-1 text-xs text-neutral-300">
            <span className="h-2 w-2 rounded-full" style={{ backgroundColor: p.color }} />
            {p.nickname}
            {p.id === selfId && ' (you)'}
            {p.waiting && <span className="text-neutral-500">waiting</span>}
          </span>
        ))}
      </div>
      <button
        onClick={() => {
          leaveRoom(selfId).catch(() => {})
          onExit()
        }}
        className="text-sm text-neutral-500 hover:text-neutral-300"
      >
        ← Leave
      </button>
    </div>
  )
}
