import { useEffect, useMemo, useRef, useState } from 'react'
import { serverNow } from '../../shared/serverTime'
import { useNow } from '../../shared/useNow'
import { WRONG_TAP_FREEZE_MS, columnsFor, gridFor, roundMs, tileColor, type HuntMode, type HuntRun } from './rules'

interface Props {
  seed: number
  /** When the round begins, on `clock`. The timer and each player's finishing time are measured from here. */
  startedAt: number
  mode: HuntMode
  initial: HuntRun
  /** Defaults to the server's clock, so every player has the same time left. */
  clock?: () => number
  /** After every correct or wrong tap. */
  onProgress: (run: HuntRun) => void
  /** Once, when all numbers are found or time runs out. */
  onDone: (run: HuntRun) => void
}

/** The grid itself: tap 1 to N in order against the clock. */
export default function HuntBoard({ seed, startedAt, mode, initial, clock = serverNow, onProgress, onDone }: Props) {
  const grid = useMemo(() => gridFor(seed, mode.size), [seed, mode.size])
  const [run, setRun] = useState(initial)
  const [wrong, setWrong] = useState<number | null>(null)
  const frozenUntil = useRef(0)
  const finished = useRef(false)
  const now = useNow(100, clock)
  const total = roundMs(mode)
  const left = Math.max(0, startedAt + total - now)
  const timeUp = left <= 0
  const allFound = run.found >= mode.size
  const over = timeUp || allFound

  useEffect(() => {
    if (!over || finished.current) return
    finished.current = true
    const final = { ...run, done: true }
    setRun(final)
    onDone(final)
    // Reported once.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [over])

  function tap(n: number) {
    const at = clock()
    if (over || at < startedAt || at < frozenUntil.current || at >= startedAt + total) return
    if (n === run.found + 1) {
      const next = { ...run, found: run.found + 1, timeMs: at - startedAt }
      setRun(next)
      onProgress(next)
    } else if (n > run.found) {
      const next = { ...run, mistakes: run.mistakes + 1 }
      frozenUntil.current = at + WRONG_TAP_FREEZE_MS
      setWrong(n)
      window.setTimeout(() => setWrong((w) => (w === n ? null : w)), WRONG_TAP_FREEZE_MS)
      setRun(next)
      onProgress(next)
    }
  }

  const secondsLeft = Math.ceil(left / 1000)
  const frozen = wrong !== null

  return (
    <div className="space-y-5 select-none" style={{ touchAction: 'manipulation' }}>
      <div className="text-center space-y-2">
        {mode.seconds === 0 ? (
          <>
            <p className="text-xs font-semibold uppercase tracking-widest text-amber-300/90">Find</p>
            <p className="text-6xl font-bold tabular-nums">{Math.min(run.found + 1, mode.size)}</p>
          </>
        ) : (
          <>
            <p className="text-xs font-semibold uppercase tracking-widest text-amber-300/90">Seconds left</p>
            <p className={`text-6xl font-bold tabular-nums ${secondsLeft <= 5 ? 'text-rose-300' : ''}`}>{secondsLeft}</p>
          </>
        )}
        <div className="mx-auto h-1.5 w-full max-w-xs overflow-hidden rounded-full bg-neutral-800">
          <div
            className="h-full rounded-full bg-amber-400 transition-[width] duration-100 ease-linear"
            style={{ width: `${mode.seconds === 0 ? (run.found / mode.size) * 100 : (left / total) * 100}%` }}
          />
        </div>
      </div>

      <div style={{ gridTemplateColumns: `repeat(${columnsFor(mode.size)}, minmax(0, 1fr))` }} className={`grid gap-2 rounded-2xl border border-neutral-800 bg-neutral-950/70 p-2.5 ${frozen ? 'animate-pulse' : ''}`}>
        {grid.map((n, i) => {
          const done = n <= run.found
          return (
            <button
              key={n}
              type="button"
              aria-label={`Number ${n}`}
              disabled={over}
              onPointerDown={(e) => {
                e.preventDefault()
                tap(n)
              }}
              className={`aspect-square rounded-xl font-bold text-white shadow-md transition-all ${mode.size > 25 ? 'text-lg sm:text-2xl' : 'text-2xl sm:text-3xl'} ${
                done ? 'scale-90 opacity-15' : wrong === n ? 'ring-4 ring-white' : 'active:scale-95'
              }`}
              style={{ backgroundColor: tileColor(i, mode.size), textShadow: '0 1px 2px rgba(0,0,0,0.4)' }}
            >
              {n}
            </button>
          )
        })}
      </div>

      <p className="text-center text-xs font-semibold uppercase tracking-widest text-neutral-500">
        {frozen ? 'Wrong number!' : `Find 1 to ${mode.size}, in order`}
      </p>
    </div>
  )
}
