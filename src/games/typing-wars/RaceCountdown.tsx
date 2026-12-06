import { useEffect, useState } from 'react'

interface RaceCountdownProps {
  startedAt: number
  label?: string
  hint?: string
  onDone?: () => void
  /** The clock `startedAt` is measured on. Defaults to this device's clock. */
  now?: () => number
}

/**
 * Shows a synced countdown to `startedAt` (a shared server timestamp, so
 * every player sees the same number regardless of their own clock drift).
 */
export default function RaceCountdown({ startedAt, label, hint = 'Get ready to type…', onDone, now = Date.now }: RaceCountdownProps) {
  const [secondsLeft, setSecondsLeft] = useState(() => Math.max(0, Math.ceil((startedAt - now()) / 1000)))

  useEffect(() => {
    const interval = setInterval(() => {
      const remaining = Math.max(0, Math.ceil((startedAt - now()) / 1000))
      setSecondsLeft(remaining)
      if (now() >= startedAt) {
        clearInterval(interval)
        onDone?.()
      }
    }, 100)
    return () => clearInterval(interval)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [startedAt])

  return (
    <div className="min-h-screen flex flex-col items-center justify-center px-4 text-center space-y-4">
      {label && <p className="text-sm text-neutral-500 uppercase tracking-widest">{label}</p>}
      <p key={secondsLeft} className="text-7xl font-bold text-violet-300 animate-pop-in">
        {secondsLeft > 0 ? secondsLeft : 'Go!'}
      </p>
      <p className="text-sm text-neutral-500">{hint}</p>
    </div>
  )
}

export function isCountingDown(startedAt: number | null, now: () => number = Date.now): boolean {
  return startedAt !== null && now() < startedAt
}
