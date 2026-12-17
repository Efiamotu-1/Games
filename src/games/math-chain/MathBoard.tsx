import { useEffect, useMemo, useRef, useState } from 'react'
import { serverNow } from '../../shared/serverTime'
import TimerHeader from '../timed-run/TimerHeader'
import type { BoardProps } from '../timed-run/runApi'
import { useTimedRun } from '../timed-run/useTimedRun'
import { WRONG_FREEZE_MS, chainFor, type MathMode } from './rules'

/** A chain of sums to run through in your head. Type the answer; it is checked as soon as it is long enough. */
export default function MathBoard({ seed, startedAt, mode, initial, clock = serverNow, onProgress, onDone }: BoardProps<MathMode>) {
  const totalMs = mode.seconds * 1000
  const timed = useTimedRun({ startedAt, totalMs, initial, clock, onDone })
  const { run } = timed
  const chain = useMemo(() => chainFor(seed, run.step + 1, mode.level), [seed, run.step, mode.level])
  const [text, setText] = useState('')
  const [missed, setMissed] = useState(false)
  const frozenUntil = useRef(0)
  const input = useRef<HTMLInputElement>(null)

  useEffect(() => {
    input.current?.focus()
  }, [run.step, missed])

  function judge(correct: boolean) {
    const at = clock()
    if (!timed.canAct(at) || at < frozenUntil.current) return
    setText('')
    if (correct) {
      const next = { ...run, points: run.points + 1, step: run.step + 1, timeMs: at - startedAt }
      timed.update(next)
      onProgress(next)
      return
    }
    // A miss (or a skip) moves on to a new chain.
    const next = { ...run, mistakes: run.mistakes + 1, step: run.step + 1 }
    frozenUntil.current = at + WRONG_FREEZE_MS
    setMissed(true)
    window.setTimeout(() => setMissed(false), WRONG_FREEZE_MS)
    timed.update(next)
    onProgress(next)
  }

  function change(value: string) {
    const digits = value.replace(/\D/g, '').slice(0, 4)
    setText(digits)
    if (digits.length === String(chain.answer).length) judge(Number(digits) === chain.answer)
  }

  return (
    <div className="space-y-6 select-none">
      <TimerHeader left={timed.left} totalMs={totalMs} score={run.points} scoreLabel="Solved" />

      <div key={run.step} className={`rounded-2xl border border-neutral-800 bg-neutral-950/70 px-4 py-8 text-center animate-pop-in ${missed ? 'opacity-40' : ''}`}>
        <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-2 text-3xl font-bold tabular-nums sm:text-4xl">
          <span className="text-violet-300">{chain.start}</span>
          {chain.steps.map((s, i) => (
            <span key={i} className="text-neutral-100">
              {s.op}
              {s.n}
            </span>
          ))}
          <span className="text-neutral-500">=</span>
          <span className="text-neutral-500">?</span>
        </div>
      </div>

      <input
        ref={input}
        value={text}
        onChange={(e) => change(e.target.value)}
        disabled={timed.over}
        inputMode="numeric"
        autoComplete="off"
        aria-label="Your answer"
        placeholder="Type the answer"
        className="w-full rounded-2xl border border-neutral-700 bg-neutral-900 px-4 py-4 text-center text-3xl font-bold tabular-nums outline-none focus:border-violet-400"
      />

      <div className="flex items-center justify-between text-xs text-neutral-500">
        <span>{missed ? 'Not quite — new one!' : 'Work left to right, in order.'}</span>
        <button type="button" onClick={() => judge(false)} className="rounded-lg border border-neutral-800 px-2.5 py-1 hover:border-neutral-600">
          Skip
        </button>
      </div>
    </div>
  )
}
