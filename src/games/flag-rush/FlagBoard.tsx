import { useEffect, useMemo, useRef, useState } from 'react'
import { serverNow } from '../../shared/serverTime'
import TimerHeader from '../timed-run/TimerHeader'
import type { BoardProps } from '../timed-run/runApi'
import { useTimedRun } from '../timed-run/useTimedRun'
import { WRONG_FREEZE_MS, flagEmoji, flagUrl, questionFor, type FlagMode } from './rules'

/** A flag (or a country) and four answers. Tap the right one, as fast as you can. */
export default function FlagBoard({ seed, startedAt, mode, initial, clock = serverNow, onProgress, onDone }: BoardProps<FlagMode>) {
  const totalMs = mode.seconds * 1000
  const timed = useTimedRun({ startedAt, totalMs, initial, clock, onDone })
  const { run } = timed
  const question = useMemo(() => questionFor(seed, run.step + 1, mode.kind), [seed, run.step, mode.kind])
  const [missed, setMissed] = useState<string | null>(null)
  const [pictureFailed, setPictureFailed] = useState(false)
  const frozenUntil = useRef(0)

  function answer(option: string) {
    const at = clock()
    if (!timed.canAct(at) || at < frozenUntil.current) return
    if (option === question.answer) {
      const next = { ...run, points: run.points + 1, step: run.step + 1, timeMs: at - startedAt }
      timed.update(next)
      onProgress(next)
      return
    }
    // A wrong answer shows the right one for a moment, then moves on.
    const next = { ...run, mistakes: run.mistakes + 1, step: run.step + 1 }
    frozenUntil.current = at + WRONG_FREEZE_MS
    setMissed(question.answer)
    window.setTimeout(() => setMissed(null), WRONG_FREEZE_MS)
    timed.update(next)
    onProgress(next)
  }

  // Keys 1 to 4 answer too.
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

  useEffect(() => setPictureFailed(false), [run.step])

  return (
    <div className="space-y-6 select-none" style={{ touchAction: 'manipulation' }}>
      <TimerHeader left={timed.left} totalMs={totalMs} score={run.points} scoreLabel="Correct" />

      <div key={run.step} className="rounded-2xl border border-neutral-800 bg-neutral-950/70 py-6 text-center animate-pop-in">
        {question.type === 'flag' ? (
          pictureFailed ? (
            <p className="text-8xl leading-none">{flagEmoji(question.country.code)}</p>
          ) : (
            <img
              src={flagUrl(question.country.code)}
              alt="Which country's flag is this?"
              onError={() => setPictureFailed(true)}
              className="mx-auto h-32 max-w-[80%] rounded-md object-contain shadow-lg"
              draggable={false}
            />
          )
        ) : (
          <div className="space-y-1 px-4">
            <p className="text-xs uppercase tracking-widest text-neutral-500">Capital of</p>
            <p className="text-3xl font-bold">{question.country.name}</p>
          </div>
        )}
        {missed && <p className="mt-3 text-sm text-rose-300">It was {missed}</p>}
      </div>

      <div className="grid grid-cols-2 gap-3">
        {question.options.map((o, i) => (
          <button
            key={o}
            type="button"
            disabled={timed.over}
            onPointerDown={(e) => {
              e.preventDefault()
              answer(o)
            }}
            className={`rounded-2xl border bg-neutral-900 px-2 py-4 text-base font-semibold text-neutral-100 active:scale-95 ${
              missed === o ? 'border-emerald-400' : 'border-neutral-700 hover:border-neutral-500'
            }`}
          >
            {o}
            <span className="ml-2 text-xs font-normal text-neutral-600">{i + 1}</span>
          </button>
        ))}
      </div>
    </div>
  )
}
