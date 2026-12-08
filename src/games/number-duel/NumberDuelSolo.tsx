import { useEffect, useState } from 'react'
import { play } from '../../shared/effects'
import AnswerForm from './AnswerForm'
import { ROUND_OPTIONS, ROUND_SECONDS, newNumberDuelPayload, questionFor, soloPoints, type Question } from './rules'

const BEST_KEY = 'party-arcade-numberduel-best'

function readBest(rounds: number): number | null {
  try {
    const value = localStorage.getItem(`${BEST_KEY}:${rounds}`)
    return value === null ? null : Number(value)
  } catch {
    return null
  }
}

function saveBest(rounds: number, score: number): void {
  if (score <= (readBest(rounds) ?? 0)) return
  try {
    localStorage.setItem(`${BEST_KEY}:${rounds}`, String(score))
  } catch {
    // Storage unavailable: the best score lasts only for this visit.
  }
}

export default function NumberDuelSolo({ onExit }: { onExit: () => void }) {
  const [rounds, setRounds] = useState<number>(10)
  const [seed, setSeed] = useState<number | null>(null)
  const [results, setResults] = useState<number[]>([])

  const score = results.reduce((sum, points) => sum + points, 0)
  const round = results.length + 1

  function start() {
    setSeed(newNumberDuelPayload().seed)
    setResults([])
  }

  function next(points: number) {
    const all = [...results, points]
    setResults(all)
    if (all.length === rounds) {
      saveBest(rounds, all.reduce((sum, p) => sum + p, 0))
      play('finish')
    }
  }

  return (
    <div className="min-h-screen flex flex-col items-center px-4 py-6 sm:py-10">
      <main className="w-full max-w-xl space-y-5 animate-pop-in">
        <button onClick={onExit} className="text-sm text-neutral-500 hover:text-neutral-300">
          ← Back to Arcade
        </button>
        <h1 className="text-3xl font-semibold tracking-tight">Number Duel</h1>

        {seed === null ? (
          <>
            <p className="text-sm text-neutral-400">
              Solve each sum before the {ROUND_SECONDS} seconds are up. The faster you are, the more you score, and the
              sums get harder as you go.
            </p>
            <div className="space-y-2">
              <p className="text-xs uppercase tracking-wide text-neutral-500">Questions</p>
              <div className="grid grid-cols-4 gap-2">
                {ROUND_OPTIONS.map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setRounds(n)}
                    className={`rounded-xl border py-2.5 text-sm font-medium transition-colors ${
                      rounds === n ? 'border-violet-400 bg-violet-500/15 text-violet-200' : 'border-neutral-800 text-neutral-400 hover:border-neutral-700'
                    }`}
                  >
                    {n}
                  </button>
                ))}
              </div>
              <p className="text-xs text-neutral-500">Your best: {readBest(rounds) ?? '—'}</p>
            </div>
            <button onClick={start} className="w-full rounded-2xl bg-violet-500 py-4 text-lg font-semibold text-white hover:bg-violet-400">
              Start
            </button>
          </>
        ) : results.length < rounds ? (
          <>
            <div className="flex justify-between text-xs text-neutral-500">
              <span>
                Question {round} of {rounds}
              </span>
              <span>Score {score}</span>
            </div>
            <SoloQuestion key={`${seed}-${round}`} question={questionFor(seed, round, rounds)} onDone={next} />
          </>
        ) : (
          <>
            <div className="rounded-3xl border border-neutral-800 bg-neutral-900/60 p-6 text-center space-y-1">
              <p className="text-5xl font-bold text-violet-300 tabular-nums">{score}</p>
              <p className="text-sm text-neutral-400">
                {results.filter((p) => p > 0).length} of {rounds} solved · best {Math.max(score, readBest(rounds) ?? 0)}
              </p>
            </div>
            <div className="flex gap-3">
              <button onClick={start} className="flex-1 rounded-2xl bg-violet-500 py-3 font-semibold text-white hover:bg-violet-400">
                Play again
              </button>
              <button onClick={() => setSeed(null)} className="flex-1 rounded-2xl border border-neutral-700 py-3 text-sm hover:border-neutral-500">
                Change settings
              </button>
            </div>
          </>
        )}
      </main>
    </div>
  )
}

function SoloQuestion({ question, onDone }: { question: Question; onDone: (points: number) => void }) {
  const [startedAt] = useState(() => Date.now())
  const [left, setLeft] = useState(ROUND_SECONDS)
  /** Set once the question is over: the points won, or 0. */
  const [points, setPoints] = useState<number | null>(null)
  const over = points !== null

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

  return (
    <div className="rounded-3xl border border-neutral-800 bg-neutral-900/60 p-5 sm:p-8 text-center space-y-4">
      <p className="text-xs uppercase tracking-widest text-neutral-500">{question.level}</p>
      <p className="text-4xl sm:text-6xl font-semibold tabular-nums">
        {question.text} = {over ? question.answer : '?'}
      </p>
      {over ? (
        <>
          <p className={points ? 'font-semibold text-emerald-400' : 'text-neutral-500'}>{points ? `Correct! +${points}` : 'Missed that one'}</p>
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
          <p className={`text-xl font-semibold tabular-nums ${left <= 5 ? 'text-rose-400' : 'text-neutral-300'}`}>{Math.max(0, Math.ceil(left))}s</p>
          <AnswerForm question={question} onCorrect={() => setPoints(soloPoints(left))} />
          <button onClick={() => setPoints(0)} className="text-xs text-neutral-500 hover:text-neutral-300">
            Skip and show the answer
          </button>
        </>
      )}
    </div>
  )
}
