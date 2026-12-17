import { useCallback, useEffect, useRef, useState } from 'react'
import { serverNow } from '../../shared/serverTime'
import { useNow } from '../../shared/useNow'
import type { TimedRun } from './runApi'

interface Options {
  startedAt: number
  totalMs: number
  initial: TimedRun
  clock?: () => number
  onDone: (run: TimedRun) => void
}

/** The clock and bookkeeping every timed board shares. The board decides what a tap does. */
export function useTimedRun({ startedAt, totalMs, initial, clock = serverNow, onDone }: Options) {
  const [run, setRun] = useState(initial)
  const runRef = useRef(initial)
  const finished = useRef(false)
  const now = useNow(100, clock)
  const left = Math.max(0, startedAt + totalMs - now)
  const timeUp = left <= 0

  const update = useCallback((next: TimedRun) => {
    runRef.current = next
    setRun(next)
  }, [])

  /** Ends the run, once. */
  const finish = useCallback(
    (last: TimedRun) => {
      if (finished.current) return
      finished.current = true
      const final = { ...last, done: true }
      update(final)
      onDone(final)
    },
    [onDone, update],
  )

  useEffect(() => {
    if (timeUp) finish(runRef.current)
  }, [timeUp, finish])

  /** Whether a tap at this moment counts. */
  const canAct = (at: number) => !finished.current && at >= startedAt && at < startedAt + totalMs

  return { run, update, finish, canAct, left, over: timeUp || run.done, clock }
}
