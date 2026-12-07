import { useEffect, useRef, useState } from 'react'
import { play } from '../../shared/effects'
import Hint, { HINT_START_SECONDS } from './Hint'
import { ROUND_SECONDS } from './types'
import { getRandomPrompt, hintFor, isValidAnswer, wordsFor, type CategoryPrompt } from './wordBank'

const ROUND_CHOICES = [5, 10] as const
const BEST_KEY = 'categories:best'

interface RoundResult {
  prompt: CategoryPrompt
  /** The accepted answer, or null if none was given in time. */
  answer: string | null
  points: number
}

function loadBests(): Record<string, number> {
  try {
    return JSON.parse(localStorage.getItem(BEST_KEY) ?? '{}') as Record<string, number>
  } catch {
    return {}
  }
}

function saveBest(rounds: number, score: number): boolean {
  const bests = loadBests()
  if (score <= (bests[rounds] ?? 0)) return false
  try {
    localStorage.setItem(BEST_KEY, JSON.stringify({ ...bests, [rounds]: score }))
  } catch {
    // Storage can be unavailable (private mode); the score just isn't kept.
  }
  return true
}

/** A category and letter that hasn't come up yet in this game. */
function freshPrompt(done: RoundResult[]): CategoryPrompt {
  const seen = new Set(done.map((r) => `${r.prompt.category}:${r.prompt.letter}`))
  let prompt = getRandomPrompt(done.at(-1)?.prompt)
  for (let i = 0; i < 20 && seen.has(`${prompt.category}:${prompt.letter}`); i++) prompt = getRandomPrompt(prompt)
  return prompt
}

const totalOf = (results: RoundResult[]) => results.reduce((sum, r) => sum + r.points, 0)

/** Practice alone: the same categories, letters, timer and hint as a room, with a point for answering before the hint. */
export default function CategoriesSolo({ onExit }: { onExit: () => void }) {
  const [rounds, setRounds] = useState<number>(ROUND_CHOICES[0])
  const [prompt, setPrompt] = useState<CategoryPrompt | null>(null)
  const [results, setResults] = useState<RoundResult[]>([])
  /** The round just played, while it is being shown. */
  const [shown, setShown] = useState<RoundResult | null>(null)
  const [newBest, setNewBest] = useState(false)

  function start() {
    setResults([])
    setShown(null)
    setNewBest(false)
    setPrompt(freshPrompt([]))
  }

  function endRound(answer: string | null, points: number) {
    if (!prompt || shown) return
    const result = { prompt, answer, points }
    const next = [...results, result]
    setResults(next)
    setShown(result)
    play(points ? 'right' : 'timeUp')
    if (next.length >= rounds) setNewBest(saveBest(rounds, totalOf(next)))
  }

  function nextRound() {
    setShown(null)
    if (results.length >= rounds) play('finish')
    else setPrompt(freshPrompt(results))
  }

  const finished = !shown && results.length >= rounds
  const score = totalOf(results)

  return (
    <div className="min-h-screen flex flex-col items-center px-4 py-6 sm:py-10">
      <header className="w-full max-w-xl flex items-center justify-between mb-5 text-sm text-neutral-500">
        <button onClick={onExit} className="hover:text-neutral-300 transition-colors">
          ← {prompt && !finished ? 'Quit' : 'Back to Arcade'}
        </button>
        {prompt && !finished && (
          <span>
            Round {shown ? results.length : results.length + 1} of {rounds} · {score} {score === 1 ? 'point' : 'points'}
          </span>
        )}
      </header>

      <main className="w-full max-w-xl space-y-6">
        {!prompt && (
          <div className="space-y-6 animate-pop-in">
            <div className="space-y-2">
              <h1 className="text-3xl font-semibold tracking-tight">Categories</h1>
              <p className="text-sm text-neutral-400 leading-relaxed">
                You get a topic and a letter. Type something that fits before the {ROUND_SECONDS} seconds are up. A correct
                answer is 1 point, plus 1 more if you get it before the hint appears.
              </p>
            </div>
            <div className="space-y-2">
              <p className="text-xs text-neutral-500">Rounds</p>
              <div className="grid grid-cols-2 gap-2">
                {ROUND_CHOICES.map((count) => (
                  <button
                    key={count}
                    type="button"
                    onClick={() => setRounds(count)}
                    aria-pressed={rounds === count}
                    className={`rounded-xl border py-2.5 text-sm font-medium transition-all ${
                      rounds === count
                        ? 'border-violet-400 bg-violet-500/15 text-violet-200'
                        : 'border-neutral-800 text-neutral-400 hover:border-neutral-700'
                    }`}
                  >
                    {count}
                  </button>
                ))}
              </div>
              <p className="text-xs text-neutral-500">Your best over {rounds} rounds: {loadBests()[rounds] ?? '—'}</p>
            </div>
            <button
              onClick={start}
              className="w-full rounded-2xl bg-violet-500 py-4 text-lg font-semibold text-white transition-colors hover:bg-violet-400"
            >
              Start
            </button>
          </div>
        )}

        {prompt && !shown && !finished && <Round key={results.length} prompt={prompt} onEnd={endRound} />}

        {shown && <Reveal result={shown} last={results.length >= rounds} onNext={nextRound} />}

        {prompt && finished && (
          <div className="space-y-5 animate-pop-in">
            <div className="text-center space-y-1">
              <p className="text-sm uppercase tracking-widest text-neutral-500">Game over</p>
              <h1 className="text-4xl font-semibold tabular-nums">
                {score} / {rounds * 2}
              </h1>
              {newBest && <p className="text-sm font-medium text-amber-300">🏆 New personal best!</p>}
            </div>
            <div className="space-y-2">
              {results.map((r, i) => (
                <div key={i} className="flex items-center justify-between gap-3 rounded-xl border border-neutral-800 bg-neutral-900/40 px-4 py-2.5">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">
                      {r.prompt.category} — {r.prompt.letter}
                    </p>
                    <p className="truncate text-xs text-neutral-500">{r.answer ? `"${r.answer}"` : 'No answer'}</p>
                  </div>
                  <span className={`shrink-0 text-sm font-semibold ${r.points ? 'text-emerald-400' : 'text-neutral-600'}`}>+{r.points}</span>
                </div>
              ))}
            </div>
            <div className="flex gap-3">
              <button onClick={start} className="flex-1 rounded-2xl bg-violet-500 py-3 font-semibold text-white hover:bg-violet-400">
                Play again
              </button>
              <button onClick={() => setPrompt(null)} className="flex-1 rounded-xl border border-neutral-700 py-3 text-sm font-medium hover:border-neutral-500">
                Change rounds
              </button>
            </div>
          </div>
        )}
      </main>
    </div>
  )
}

/** One timed round. A wrong answer can be tried again until time runs out. */
function Round({ prompt, onEnd }: { prompt: CategoryPrompt; onEnd: (answer: string | null, points: number) => void }) {
  const [endsAt] = useState(() => Date.now() + ROUND_SECONDS * 1000)
  const [remaining, setRemaining] = useState<number>(ROUND_SECONDS)
  const [answer, setAnswer] = useState('')
  const [wrong, setWrong] = useState<string | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const done = useRef(false)
  const lastTick = useRef(0)
  const onEndRef = useRef(onEnd)
  useEffect(() => {
    onEndRef.current = onEnd
  })

  useEffect(() => {
    inputRef.current?.focus()
    const interval = setInterval(() => {
      const left = (endsAt - Date.now()) / 1000
      setRemaining(Math.max(0, left))
      const second = Math.ceil(left)
      if (second >= 1 && second <= 5 && second !== lastTick.current) {
        lastTick.current = second
        play('tick')
      }
      if (left <= 0 && !done.current) {
        done.current = true
        onEndRef.current(null, 0)
      }
    }, 100)
    return () => clearInterval(interval)
  }, [endsAt])

  const elapsed = ROUND_SECONDS - remaining
  const hintWord = hintFor(prompt)

  function submit() {
    const given = answer.trim()
    if (!given || done.current) return
    if (!isValidAnswer(prompt.category, prompt.letter, given)) {
      play('wrong')
      setWrong(given)
      setAnswer('')
      inputRef.current?.focus({ preventScroll: true })
      return
    }
    done.current = true
    onEnd(given, (Date.now() - (endsAt - ROUND_SECONDS * 1000)) / 1000 < HINT_START_SECONDS ? 2 : 1)
  }

  return (
    <div className="space-y-5 animate-pop-in">
      <div className="text-center space-y-3">
        <p className="text-xs uppercase tracking-widest text-neutral-500">{prompt.category}</p>
        <p className="text-5xl sm:text-6xl font-bold tracking-widest text-violet-300">{prompt.letter}</p>
        <p className={`text-2xl font-semibold ${remaining <= 10 ? 'text-rose-400' : 'text-neutral-300'}`}>{remaining.toFixed(1)}s</p>
      </div>
      <div className="rounded-2xl border border-neutral-800 bg-neutral-900/60 p-4 sm:p-6 space-y-3">
        {/* Right above the answer box, so it stays in view when a phone keyboard is open */}
        {hintWord &&
          (elapsed >= HINT_START_SECONDS ? (
            <Hint word={hintWord} elapsed={elapsed} />
          ) : (
            <p className="text-center text-xs text-neutral-600">Hint in {Math.ceil(HINT_START_SECONDS - elapsed)}s</p>
          ))}
        <input
          ref={inputRef}
          value={answer}
          onChange={(e) => setAnswer(e.target.value)}
          onKeyDown={(e) => {
            if (e.key !== 'Enter') return
            // Otherwise the same key press would also click the "Next" button that appears.
            e.preventDefault()
            submit()
          }}
          enterKeyHint="send"
          placeholder={`${prompt.category} starting with ${prompt.letter}...`}
          maxLength={40}
          spellCheck={false}
          autoComplete="off"
          autoCapitalize="off"
          autoCorrect="off"
          className="w-full rounded-xl border border-neutral-700 bg-neutral-950 px-4 py-3 text-lg outline-none focus:border-violet-400 transition-colors"
        />
        {wrong && <p className="text-center text-sm text-rose-300">"{wrong}" isn&apos;t accepted. Try another.</p>}
        <div className="flex gap-2">
          <button
            onClick={() => {
              if (done.current) return
              done.current = true
              onEnd(null, 0)
            }}
            className="rounded-xl border border-neutral-700 px-5 text-sm text-neutral-400 hover:border-neutral-500"
          >
            Skip
          </button>
          <button
            onPointerDown={(e) => e.preventDefault()}
            onClick={submit}
            className="flex-1 rounded-xl bg-violet-500 py-3 font-semibold text-white transition-colors hover:bg-violet-400"
          >
            Submit
          </button>
        </div>
      </div>
    </div>
  )
}

function Reveal({ result, last, onNext }: { result: RoundResult; last: boolean; onNext: () => void }) {
  const { prompt, answer, points } = result
  const others = wordsFor(prompt.category, prompt.letter)
    .filter((w) => w !== answer?.toLowerCase())
    .slice(0, 6)
  return (
    <div className="space-y-5 text-center animate-pop-in">
      <p className="text-sm uppercase tracking-widest text-neutral-500">
        {prompt.category} — {prompt.letter}
      </p>
      <h1 className={`text-3xl font-semibold ${points ? 'text-emerald-300' : 'text-neutral-300'}`}>
        {points ? `+${points} ${points === 1 ? 'point' : 'points'}` : 'No points this time'}
      </h1>
      {answer && (
        <p className="text-sm text-neutral-400">
          "{answer}"{points === 2 && ' · before the hint'}
        </p>
      )}
      {others.length > 0 && (
        <div className="rounded-xl border border-neutral-800 bg-neutral-900/40 p-4">
          <p className="mb-2 text-xs text-neutral-500">{answer ? 'Other answers that count:' : 'Answers that count:'}</p>
          <p className="text-sm capitalize text-neutral-300">{others.join(', ')}</p>
        </div>
      )}
      <button autoFocus onClick={onNext} className="w-full rounded-2xl bg-violet-500 py-3 font-semibold text-white hover:bg-violet-400">
        {last ? 'See results' : 'Next round'}
      </button>
    </div>
  )
}
