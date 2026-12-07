import { useEffect, useState } from 'react'

/** The current time, refreshed often enough to drive countdowns. */
export function useNow(intervalMs = 100, clock: () => number = Date.now): number {
  const [now, setNow] = useState(clock)
  useEffect(() => {
    setNow(clock())
    const id = window.setInterval(() => setNow(clock()), intervalMs)
    return () => window.clearInterval(id)
  }, [intervalMs, clock])
  return now
}
