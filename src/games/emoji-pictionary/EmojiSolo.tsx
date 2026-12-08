import { useEffect, useState } from 'react'
import { play } from '../../shared/effects'
import { KINDS, type Kind, type Puzzle } from './puzzles'
import { HINT_SECONDS, ROUND_OPTIONS, ROUND_SECONDS, hintFor, isCorrect, markSeen, pickPuzzles, pointsFor } from './rules'

const BEST_KEY = 'party-arcade-emoji-best'

function readBest(rounds: number, kind: Kind | null): number | null {
  try {
    const value = localStorage.getItem(`${BEST_KEY}:${rounds}:${kind ?? 'Mix'}`)
    return value === null ? null : Number(value)
  } catch {
    return null
  }
}

function saveBest(rounds: number, kind: Kind | null, score: number): void {
  if (score <= (readBest(rounds, kind) ?? 0)) return
  try {
    localStorage.setItem(`${BEST_KEY}:${rounds}:${kind ?? 'Mix'}`, String(score))
  } catch {
    // Storage unavailable: the best score lasts only for this visit.
  }
}

export default function EmojiSolo({ onExit }: { onExit: () => void }) {
  const [rounds, setRounds] = useState<number>(10)
  const [kind, setKind] = useState<Kind | null>(null)
  const [puzzles, setPuzzles] = useState<Puzzle[] | null>(null)
  const [index, setIndex] = useState(0)
  const [results, setResults] = useState<number[]>([])

  const score = results.reduce((sum, points) => sum + points, 0)

  function start() {
    setPuzzles(pickPuzzles(rounds, kind))
    setIndex(0)
    setResults([])
  }

  function next(points: number) {
    const all = [...results, points]
    setResults(all)
    setIndex(index + 1)
    if (puzzles && all.length === puzzles.length) {
      saveBest(rounds, kind, all.reduce((sum, p) => sum + p, 0))
      play('finish')
    }
  }

  const chip = (active: boolean) =>
    `rounded-xl border px-3 py-2.5 text-sm font-medium transition-colors ${
      active ? 'border-violet-400 bg-violet-500/15 text-violet-200' : 'border-neutral-800 text-neutral-400 hover:border-neutral-700'
    }`

  return (
    <div className="min-h-screen flex flex-col items-center px-4 py-6 sm:py-10">
      <main className="w-full max-w-xl space-y-5 animate-pop-in">
        <button onClick={onExit} className="text-sm text-neutral-500 hover:text-neutral-300">
          ← Back to Arcade
        </button>
        <h1 className="text-3xl font-semibold tracking-tight">Emoji Pictionary</h1>

        {!puzzles ? (
          <>
            <p className="text-sm text-neutral-400">
              Work out what the emojis mean before the 30 seconds are up. Guess as often as you like; the faster you get
              it, the more you score.
            </p>
            <div className="space-y-2">
              <p className="text-xs uppercase tracking-wide text-neutral-500">What to guess</p>
              <div className="grid grid-cols-3 gap-2">
                {[null, ...KINDS].map((k) => (
                  <button key={k ?? 'Mix'} type="button" onClick={() => setKind(k)} className={chip(kind === k)}>
                    {k ?? 'Mix'}
                  </button>
                ))}
              </div>
            </div>
            <div className="space-y-2">
              <p className="text-xs uppercase tracking-wide text-neutral-500">Puzzles</p>
              <div className="grid grid-cols-4 gap-2">
                {ROUND_OPTIONS.map((n) => (
                  <button key={n} type="button" onClick={() => setRounds(n)} className={chip(rounds === n)}>
                    {n}
                  </button>
                ))}
              </div>
              <p className="text-xs text-neutral-500">Your best: {readBest(rounds, kind) ?? '—'}</p>
            </div>
            <button onClick={start} className="w-full rounded-2xl bg-violet-500 py-4 text-lg font-semibold text-white hover:bg-violet-400">
              Start
            </button>
          </>
        ) : index < puzzles.length ? (
          <>
            <div className="flex justify-between text-xs text-neutral-500">
              <span>
                Puzzle {index + 1} of {puzzles.length}
              </span>
              <span>Score {score}</span>
            </div>
            <SoloPuzzle key={index} puzzle={puzzles[index]} onDone={next} />
          </>
        ) : (
          <>
            <div className="rounded-3xl border border-neutral-800 bg-neutral-900/60 p-6 text-center space-y-1">
              <p className="text-5xl font-bold text-violet-300 tabular-nums">{score}</p>
              <p className="text-sm text-neutral-400">
                {results.filter((p) => p > 0).length} of {puzzles.length} solved · best {Math.max(score, readBest(rounds, kind) ?? 0)}
              </p>
            </div>
            <div className="space-y-2">
              {puzzles.map((p, i) => (
                <div key={i} className="flex items-center gap-3 rounded-xl border border-neutral-800 px-3 py-2 text-sm">
                  <span className="shrink-0 text-lg">{p.emojis}</span>
                  <span className="min-w-0 flex-1">{p.answer}</span>
                  <span className={results[i] ? 'font-semibold text-emerald-400' : 'text-neutral-600'}>+{results[i]}</span>
                </div>
              ))}
            </div>
            <div className="flex gap-3">
              <button onClick={start} className="flex-1 rounded-2xl bg-violet-500 py-3 font-semibold text-white hover:bg-violet-400">
                Play again
              </button>
              <button onClick={() => setPuzzles(null)} className="flex-1 rounded-2xl border border-neutral-700 py-3 text-sm hover:border-neutral-500">
                Change settings
              </button>
            </div>
          </>
        )}
      </main>
    </div>
  )
}

function SoloPuzzle({ puzzle, onDone }: { puzzle: Puzzle; onDone: (points: number) => void }) {
  const [startedAt] = useState(() => Date.now())
  const [left, setLeft] = useState(ROUND_SECONDS)
  const [guess, setGuess] = useState('')
  const [wrong, setWrong] = useState<string | null>(null)
  /** Set once the puzzle is over: the points won, or 0. */
  const [points, setPoints] = useState<number | null>(null)
  const over = points !== null

  useEffect(() => markSeen(puzzle), [puzzle])

  useEffect(() => {
    if (over) return
    const timer = window.setInterval(() => {
      const remaining = ROUND_SECONDS - (Date.now() - startedAt) / 1000
      setLeft(remaining)
      if (remaining <= 0) {
        play('timeUp')
        setPoints(0)
      }
    }, 200)
    return () => window.clearInterval(timer)
  }, [startedAt, over])

  function submit() {
    const typed = guess.trim()
    if (!typed || over) return
    setGuess('')
    if (isCorrect(puzzle, typed)) {
      play('right')
      setPoints(pointsFor(left))
    } else {
      play('wrong')
      setWrong(typed)
    }
  }

  return (
    <div className="rounded-3xl border border-neutral-800 bg-neutral-900/60 p-5 sm:p-8 text-center space-y-4">
      <p className="text-xs uppercase tracking-widest text-neutral-500">{puzzle.kind}</p>
      <p className="text-5xl sm:text-6xl leading-tight break-words">{puzzle.emojis}</p>
      {over ? (
        <>
          <h2 className="text-2xl font-semibold">{puzzle.answer}</h2>
          <p className={points ? 'font-semibold text-emerald-400' : 'text-neutral-500'}>{points ? `You got it! +${points}` : 'Missed that one'}</p>
          <button
            autoFocus
            onClick={() => onDone(points)}
            className="w-full rounded-2xl bg-violet-500 py-3 font-semibold text-white hover:bg-violet-400"
          >
            Continue
          </button>
        </>
      ) : (
        <>
          <p className={`text-xl font-semibold tabular-nums ${left <= 10 ? 'text-rose-400' : 'text-neutral-300'}`}>{Math.max(0, Math.ceil(left))}s</p>
          <p className="min-h-6 text-sm tracking-widest text-amber-300">{ROUND_SECONDS - left >= HINT_SECONDS ? hintFor(puzzle.answer) : ''}</p>
          <form
            onSubmit={(e) => {
              e.preventDefault()
              submit()
            }}
            className="flex gap-2"
          >
            <input
              value={guess}
              onChange={(e) => setGuess(e.target.value)}
              autoFocus
              maxLength={60}
              spellCheck={false}
              autoComplete="off"
              autoCorrect="off"
              placeholder="Your guess…"
              className="min-w-0 flex-1 rounded-xl border border-neutral-700 bg-neutral-950 px-4 py-3 text-base outline-none focus:border-violet-400"
            />
            <button
              type="submit"
              onPointerDown={(e) => e.preventDefault()}
              disabled={!guess.trim()}
              className="rounded-xl bg-violet-500 px-5 py-3 font-semibold text-white hover:bg-violet-400 disabled:opacity-40"
            >
              Guess
            </button>
          </form>
          {wrong && <p className="text-sm text-rose-300 break-words">Not “{wrong}”. Try again.</p>}
          <button onClick={() => setPoints(0)} className="text-xs text-neutral-500 hover:text-neutral-300">
            Skip and show the answer
          </button>
        </>
      )}
    </div>
  )
}
