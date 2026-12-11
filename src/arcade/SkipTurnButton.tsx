import { useEffect, useState } from 'react'

/** How long the host waits on a player before they can move the game past them. */
export const SKIP_AFTER_SECONDS = 120

/**
 * For the host of a turn-based game: once the player whose move it is has held everyone up for two minutes, offers to
 * skip them. Give it a `key` that changes whenever the game is waiting on someone new, so the wait starts again.
 */
export default function SkipTurnButton({
  name,
  onSkip,
  disabled = false,
  afterSeconds = SKIP_AFTER_SECONDS,
}: {
  name: string
  onSkip: () => void
  disabled?: boolean
  afterSeconds?: number
}) {
  const [since] = useState(() => Date.now())
  const [waited, setWaited] = useState(0)

  useEffect(() => {
    const id = window.setInterval(() => setWaited(Math.floor((Date.now() - since) / 1000)), 1000)
    return () => window.clearInterval(id)
  }, [since])

  if (waited < afterSeconds) return null
  return (
    <div className="space-y-1 pt-2">
      <p className="text-xs text-neutral-500">{name} hasn't played for {Math.floor(waited / 60)} minutes.</p>
      <button
        onClick={onSkip}
        disabled={disabled}
        className="rounded-xl border border-amber-400/50 px-4 py-2 text-sm font-medium text-amber-200 hover:border-amber-300 disabled:opacity-50"
      >
        Skip {name}'s turn
      </button>
    </div>
  )
}
