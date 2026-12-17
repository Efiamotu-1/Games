import { useMemo, useRef, useState } from 'react'
import { serverNow } from '../../shared/serverTime'
import TimerHeader from '../timed-run/TimerHeader'
import type { BoardProps } from '../timed-run/runApi'
import { useTimedRun } from '../timed-run/useTimedRun'
import { WRONG_TAP_FREEZE_MS, puzzleFor, type OddMode } from './rules'

/** A grid of near-identical cells. Tap the one that is different. */
export default function OddBoard({ seed, startedAt, mode, initial, clock = serverNow, onProgress, onDone }: BoardProps<OddMode>) {
  const totalMs = mode.seconds * 1000
  const timed = useTimedRun({ startedAt, totalMs, initial, clock, onDone })
  const { run } = timed
  const puzzle = useMemo(() => puzzleFor(seed, run.step + 1), [seed, run.step])
  const [missed, setMissed] = useState(false)
  const frozenUntil = useRef(0)

  function tap(cell: number) {
    const at = clock()
    if (!timed.canAct(at) || at < frozenUntil.current) return
    if (cell === puzzle.odd) {
      const next = { ...run, points: run.points + 1, step: run.step + 1, timeMs: at - startedAt }
      timed.update(next)
      onProgress(next)
      return
    }
    // A miss moves on to a fresh puzzle, so it can't be beaten by guessing the same one again.
    const next = { ...run, mistakes: run.mistakes + 1, step: run.step + 1 }
    if (next.mistakes >= mode.lives) {
      timed.finish(next)
      return
    }
    frozenUntil.current = at + WRONG_TAP_FREEZE_MS
    setMissed(true)
    window.setTimeout(() => setMissed(false), WRONG_TAP_FREEZE_MS)
    timed.update(next)
    onProgress(next)
  }

  const livesLeft = mode.lives - run.mistakes

  return (
    <div className="space-y-5 select-none" style={{ touchAction: 'manipulation' }}>
      <TimerHeader left={timed.left} totalMs={totalMs} score={run.points} scoreLabel="Found" />

      <div
        key={run.step}
        style={{ gridTemplateColumns: `repeat(${puzzle.side}, minmax(0, 1fr))` }}
        className={`grid gap-1.5 rounded-2xl border border-neutral-800 bg-neutral-950/70 p-2.5 ${missed ? 'opacity-40' : 'animate-pop-in'}`}
      >
        {Array.from({ length: puzzle.side * puzzle.side }, (_, i) => {
          const value = i === puzzle.odd ? puzzle.different : puzzle.normal
          return (
            <button
              key={i}
              type="button"
              aria-label={`Cell ${i + 1}`}
              disabled={timed.over}
              onPointerDown={(e) => {
                e.preventDefault()
                tap(i)
              }}
              className={`aspect-square rounded-lg flex items-center justify-center active:scale-95 ${
                puzzle.kind === 'emoji' ? 'bg-neutral-800/70 ' + (puzzle.side > 5 ? 'text-xl' : 'text-3xl') : ''
              }`}
              style={puzzle.kind === 'emoji' ? undefined : { backgroundColor: value }}
            >
              {puzzle.kind === 'emoji' ? value : null}
            </button>
          )
        })}
      </div>

      <p className="text-center text-xs font-semibold uppercase tracking-widest text-neutral-500">
        {missed ? 'Wrong one!' : 'Tap the odd one out'}
        {mode.lives > 1 && <span className="ml-2 normal-case tracking-normal">{'❤️'.repeat(Math.max(0, livesLeft))}</span>}
      </p>
    </div>
  )
}
