import { useCallback, useEffect, useRef, useState } from 'react'
import { playAlert, playExtract } from './audio'
import { LIVES, type RunResult } from './rules'

/** One player's run so far. */
export interface RunState {
  lives: number
  catches: number
  /** Seconds into the round when they reached the door. */
  finishedAt: number | null
  out: boolean
  /** Goes up on every catch, so the alert can replay. */
  alertId: number
}

export const freshRun = (): RunState => ({ lives: LIVES, catches: 0, finishedAt: null, out: false, alertId: 0 })

export const runFrom = (saved: RunResult | null): RunState =>
  saved ? { lives: saved.lives, catches: saved.catches, finishedAt: saved.finishedAt, out: saved.out, alertId: 0 } : freshRun()

/**
 * Lives, catches and finishing for one runner. `onChange` fires after each catch or finish with the new state,
 * for things like saving it; it is called from outside React's render, so it may do anything.
 */
export function useRun(initial: RunState, onChange?: (run: RunState) => void) {
  const [run, setRun] = useState(initial)
  const ref = useRef(run)
  const changed = useRef(onChange)
  useEffect(() => {
    changed.current = onChange
  })

  const apply = useCallback((next: RunState) => {
    ref.current = next
    setRun(next)
    changed.current?.(next)
  }, [])

  const caught = useCallback(() => {
    const now = ref.current
    if (now.out || now.finishedAt !== null) return
    const lives = now.lives - 1
    playAlert()
    apply({ ...now, lives, catches: now.catches + 1, out: lives <= 0, alertId: now.alertId + 1 })
  }, [apply])

  const finished = useCallback(
    (t: number) => {
      const now = ref.current
      if (now.out || now.finishedAt !== null) return
      playExtract()
      apply({ ...now, finishedAt: t })
    },
    [apply],
  )

  const reset = useCallback(() => {
    ref.current = freshRun()
    setRun(ref.current)
  }, [])

  return { run, current: ref, caught, finished, reset }
}
