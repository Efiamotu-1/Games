import { useEffect, useMemo, useRef, useState } from 'react'
import { serverNow } from '../../shared/serverTime'
import TimerHeader from '../timed-run/TimerHeader'
import type { BoardProps } from '../timed-run/runApi'
import { useTimedRun } from '../timed-run/useTimedRun'
import { COLOURS, WRONG_TAP_FREEZE_MS, questionFor, type ClashMode } from './rules'

/** A colour name written in another colour. Tap the colour it is written in, not what it says. */
export default function ClashBoard({ seed, startedAt, mode, initial, clock = serverNow, onProgress, onDone }: BoardProps<ClashMode>) {
  const totalMs = mode.seconds * 1000
  const timed = useTimedRun({ startedAt, totalMs, initial, clock, onDone })
  const { run } = timed
  const question = useMemo(() => questionFor(seed, run.step + 1), [seed, run.step])
  const [missed, setMissed] = useState(false)
  const frozenUntil = useRef(0)

  function answer(colour: number) {
    const at = clock()
    if (!timed.canAct(at) || at < frozenUntil.current) return
    if (colour === question.ink) {
      const next = { ...run, points: run.points + 1, step: run.step + 1, timeMs: at - startedAt }
      timed.update(next)
      onProgress(next)
      return
    }
    // A wrong answer costs a point (never below zero) and moves on to the next word.
    const next = { ...run, points: Math.max(0, run.points - 1), mistakes: run.mistakes + 1, step: run.step + 1 }
    frozenUntil.current = at + WRONG_TAP_FREEZE_MS
    setMissed(true)
    window.setTimeout(() => setMissed(false), WRONG_TAP_FREEZE_MS)
    timed.update(next)
    onProgress(next)
  }

  // Keys 1 to 4 answer too. The handler reads the latest question through a ref.
  const latest = useRef({ answer, options: question.options })
  latest.current = { answer, options: question.options }
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const n = Number(e.key)
      if (n >= 1 && n <= 4 && !(e.target instanceof HTMLInputElement)) latest.current.answer(latest.current.options[n - 1])
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  return (
    <div className="space-y-6 select-none" style={{ touchAction: 'manipulation' }}>
      <TimerHeader left={timed.left} totalMs={totalMs} score={run.points} scoreLabel="Score" />

      <div className={`rounded-2xl border border-neutral-800 bg-neutral-950/70 py-10 text-center ${missed ? 'opacity-40' : ''}`}>
        <p key={run.step} className="text-6xl font-extrabold tracking-wide animate-pop-in sm:text-7xl" style={{ color: COLOURS[question.ink].hex }}>
          {COLOURS[question.word].name}
        </p>
      </div>

      <div className="grid grid-cols-2 gap-3">
        {question.options.map((c, i) => (
          <button
            key={c}
            type="button"
            disabled={timed.over}
            onPointerDown={(e) => {
              e.preventDefault()
              answer(c)
            }}
            className="rounded-2xl border border-neutral-700 bg-neutral-900 py-4 text-lg font-bold tracking-wide text-neutral-100 hover:border-neutral-500 active:scale-95"
          >
            {COLOURS[c].name}
            <span className="ml-2 text-xs font-normal text-neutral-600">{i + 1}</span>
          </button>
        ))}
      </div>

      <p className="text-center text-xs font-semibold uppercase tracking-widest text-neutral-500">
        {missed ? 'Wrong! −1' : 'Tap the colour of the ink, not the word'}
      </p>
    </div>
  )
}
