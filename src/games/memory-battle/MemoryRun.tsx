import { useEffect, useRef, useState } from 'react'
import {
  TILE_COUNT,
  TILE_GAP_MS,
  TILE_ON_MS,
  afterAttempt,
  isRunOver,
  lengthFor,
  numberShowMs,
  recallMs,
  sequenceFor,
  type MemoryMode,
  type RunState,
} from './rules'

const READY_MS = 1200
const FEEDBACK_MS = 1600

/** Plays levels one after another until the lives run out. */
export default function MemoryRun({
  seed,
  mode,
  initial,
  onChange,
}: {
  seed: number
  mode: MemoryMode
  initial: RunState
  /** Called after every attempt with the new state of the run. */
  onChange: (run: RunState) => void
}) {
  const [run, setRun] = useState(initial)

  if (isRunOver(run, mode.lives)) return null

  return (
    <div className="space-y-5 text-center">
      <p className="text-sm text-neutral-400">
        Level <span className="font-semibold text-neutral-100">{run.cleared + 1}</span> · {lengthFor(run.cleared + 1)} to remember ·{' '}
        <span aria-label={`${mode.lives - run.mistakes} lives left`}>{'❤️'.repeat(mode.lives - run.mistakes)}</span>
      </p>
      <Level
        key={`${run.cleared}-${run.tries}`}
        kind={mode.kind}
        sequence={sequenceFor(seed, mode.kind, run.cleared + 1, run.tries)}
        onDone={(correct, tookMs) => {
          const next = afterAttempt(run, correct, tookMs)
          setRun(next)
          onChange(next)
        }}
      />
    </div>
  )
}

function Level({ kind, sequence, onDone }: { kind: MemoryMode['kind']; sequence: number[]; onDone: (correct: boolean, tookMs: number) => void }) {
  const [phase, setPhase] = useState<'ready' | 'show' | 'recall' | 'right' | 'wrong'>('ready')
  /** Which item of the sequence is lit. -1 between items. */
  const [lit, setLit] = useState(-1)
  const [entry, setEntry] = useState<number[]>([])
  const startedAt = useRef(0)
  const took = useRef(0)
  const done = useRef(onDone)
  useEffect(() => {
    done.current = onDone
  })

  function judge(answer: number[]) {
    took.current = Date.now() - startedAt.current
    setPhase(answer.length === sequence.length && answer.every((v, i) => v === sequence[i]) ? 'right' : 'wrong')
  }

  useEffect(() => {
    const timers: number[] = []
    const later = (ms: number, f: () => void) => timers.push(window.setTimeout(f, ms))
    if (phase === 'ready') later(READY_MS, () => setPhase('show'))
    if (phase === 'show') {
      const recall = () => {
        startedAt.current = Date.now()
        setPhase('recall')
      }
      if (kind === 'numbers') later(numberShowMs(sequence.length), recall)
      else {
        const step = TILE_ON_MS + TILE_GAP_MS
        sequence.forEach((_, i) => {
          later(i * step, () => setLit(i))
          later(i * step + TILE_ON_MS, () => setLit(-1))
        })
        later(sequence.length * step, recall)
      }
    }
    if (phase === 'recall') later(recallMs(sequence.length), () => judge([]))
    if (phase === 'right' || phase === 'wrong') later(FEEDBACK_MS, () => done.current(phase === 'right', took.current))
    return () => timers.forEach(window.clearTimeout)
    // The sequence is fixed for the life of this component.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase])

  function tap(value: number) {
    if (phase !== 'recall') return
    const next = [...entry, value]
    setEntry(next)
    // A wrong tile ends the attempt at once.
    if (value !== sequence[next.length - 1]) judge(next)
    else if (next.length === sequence.length) judge(next)
  }

  // Number keys 1 to 9 pick tiles, left to right and top to bottom.
  useEffect(() => {
    if (kind !== 'tiles') return
    const onKey = (e: KeyboardEvent) => {
      const n = Number(e.key)
      // Not while typing in the room chat.
      if (n >= 1 && n <= TILE_COUNT && !(e.target instanceof HTMLInputElement)) tap(n - 1)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  const status =
    phase === 'ready' ? 'Get ready…' : phase === 'show' ? 'Watch carefully' : phase === 'recall' ? 'Your turn' : phase === 'right' ? 'Correct!' : 'Not quite'

  return (
    <div className="space-y-4">
      <p
        aria-live="polite"
        className={`text-xl font-semibold ${phase === 'right' ? 'text-emerald-300' : phase === 'wrong' ? 'text-rose-400' : ''}`}
      >
        {status}
      </p>

      {kind === 'tiles' ? (
        <div className="mx-auto grid max-w-xs grid-cols-3 gap-3">
          {Array.from({ length: TILE_COUNT }, (_, i) => (
            <button
              key={i}
              aria-label={`Tile ${i + 1}`}
              data-lit={lit >= 0 && sequence[lit] === i}
              disabled={phase !== 'recall'}
              // Pointer down rather than click, so quick tapping isn't lost.
              onPointerDown={() => tap(i)}
              className={`aspect-square touch-manipulation rounded-2xl transition-colors duration-100 ${
                lit >= 0 && sequence[lit] === i
                  ? 'bg-violet-400'
                  : phase === 'recall'
                    ? 'bg-neutral-800 hover:bg-neutral-700 active:bg-violet-500'
                    : 'bg-neutral-900'
              }`}
            />
          ))}
        </div>
      ) : (
        <div className="flex min-h-40 flex-col items-center justify-center gap-3">
          {phase === 'show' && <p className="break-all font-mono text-4xl font-bold tracking-widest text-violet-300">{sequence.join('')}</p>}
          {phase === 'recall' && (
            <input
              inputMode="numeric"
              autoFocus
              autoComplete="off"
              aria-label="Type the number"
              value={entry.join('')}
              onChange={(e) => {
                const digits = e.target.value.replace(/\D/g, '').slice(0, sequence.length).split('').map(Number)
                setEntry(digits)
                if (digits.length === sequence.length) judge(digits)
              }}
              onKeyDown={(e) => e.key === 'Enter' && judge(entry)}
              className="w-full rounded-xl border border-neutral-700 bg-neutral-950 px-4 py-3 text-center font-mono text-2xl tracking-widest outline-none focus:border-violet-400"
            />
          )}
          {phase === 'wrong' && <p className="break-all font-mono text-2xl tracking-widest text-neutral-400">It was {sequence.join('')}</p>}
        </div>
      )}

      {kind === 'tiles' && (
        <p className="text-xs text-neutral-500 tabular-nums">{phase === 'recall' ? `${entry.length} of ${sequence.length}` : ' '}</p>
      )}
    </div>
  )
}
