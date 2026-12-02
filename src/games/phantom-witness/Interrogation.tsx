import { useCallback, useEffect, useRef, useState } from 'react'
import { OptionKey, TimerRing } from '../rapid-run/RunPlayer'
import { playAnswer } from './audio'
import { INTERROGATION_SECONDS, QUESTIONS_PER_ROUND, type Question, type RoundRecord } from './incident'

const LETTERS = ['A', 'B', 'C', 'D']
/** How long the right answer is shown before the next question. */
const REVEAL_MS = 750

interface InterrogationProps {
  questions: Question[]
  /** What has been picked so far, -1 for unanswered. Comes from the parent so a refresh can restore it. */
  picks: number[]
  secondsLeft: number
  score: number
  /** The detective's opening line for this scene. */
  detective?: string
  onAnswer: (question: number, option: number, secondsLeft: number) => void
  /** Shown beside the questions, e.g. how friends are getting on. */
  aside?: React.ReactNode
}

/** Three rapid questions over the frozen feed, in the same style as Rapid-Run's cards. */
export default function Interrogation({ questions, picks, secondsLeft, score, detective, onAnswer, aside }: InterrogationProps) {
  const [reveal, setReveal] = useState<{ question: number; option: number } | null>(null)
  const [gain, setGain] = useState<{ id: number; amount: number } | null>(null)
  const revealTimer = useRef<number | undefined>(undefined)

  const open = picks.findIndex((p) => p < 0)
  // While an answer is being revealed, stay on that question; afterwards move to the next unanswered one.
  const index = reveal ? reveal.question : open
  const question = index >= 0 ? questions[index] : null
  const timeUp = secondsLeft <= 0

  const answer = useCallback(
    (option: number) => {
      if (!question || reveal || timeUp) return
      const right = option === question.correct
      playAnswer(right)
      setReveal({ question: index, option })
      onAnswer(index, option, secondsLeft)
      window.clearTimeout(revealTimer.current)
      revealTimer.current = window.setTimeout(() => setReveal(null), REVEAL_MS)
    },
    [question, reveal, timeUp, index, onAnswer, secondsLeft],
  )

  // The points just earned float up beside the score. Derived from the parent's score, so a resume shows none.
  const lastScore = useRef(score)
  useEffect(() => {
    if (score > lastScore.current) setGain({ id: score, amount: score - lastScore.current })
    lastScore.current = score
  }, [score])

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.repeat || e.metaKey || e.ctrlKey || e.altKey) return
      const key = e.key.toUpperCase()
      const option = LETTERS.indexOf(key) >= 0 ? LETTERS.indexOf(key) : Number(key) - 1
      if (option >= 0 && option < LETTERS.length) {
        e.preventDefault()
        answer(option)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [answer])

  useEffect(() => () => window.clearTimeout(revealTimer.current), [])

  const done = !question
  const wrong = reveal !== null && reveal.option !== questions[reveal.question].correct

  return (
    <div className="absolute inset-0 z-40 flex items-center justify-center overflow-y-auto bg-black/50 px-4 py-24">
      <div className="w-full max-w-2xl space-y-4">
        <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3 rounded-2xl border border-neutral-800 bg-neutral-900/80 px-4 py-3">
          <div>
            <p className="text-[10px] uppercase tracking-wider text-neutral-500">Question</p>
            <p className="text-2xl font-semibold tabular-nums sm:text-3xl">
              {Math.min(picks.filter((p) => p >= 0).length + (done ? 0 : 1), QUESTIONS_PER_ROUND)}
              <span className="text-base text-neutral-500"> / {QUESTIONS_PER_ROUND}</span>
            </p>
          </div>
          <TimerRing
            msLeft={Math.max(0, secondsLeft) * 1000}
            durationMs={INTERROGATION_SECONDS * 1000}
            secondsLeft={Math.ceil(Math.max(0, secondsLeft))}
          />
          <div className="relative text-right">
            <p className="text-[10px] uppercase tracking-wider text-neutral-500">Score</p>
            <p className="text-2xl font-semibold tabular-nums text-violet-200 sm:text-3xl">{score}</p>
            {gain && (
              <span key={gain.id} className="animate-score-float pointer-events-none absolute right-0 -top-1 text-sm font-bold text-emerald-400">
                +{gain.amount}
              </span>
            )}
          </div>
        </div>

        {aside}

        {detective && (
          <p className="px-2 text-center text-sm italic text-neutral-300">
            <span className="not-italic font-semibold text-amber-300">Detective:</span> “{detective}”
          </p>
        )}

        {done ? (
          <div className="rounded-3xl border border-neutral-800 bg-neutral-900/80 p-8 text-center animate-pop-in">
            <p className="text-lg font-semibold">{timeUp && picks.some((p) => p < 0) ? "Time's up" : 'Statement filed'}</p>
            <p className="mt-1 text-sm text-neutral-400">Watch the replay to see what really happened.</p>
          </div>
        ) : (
          <div
            key={index}
            className={`relative overflow-hidden rounded-3xl border border-neutral-800 bg-neutral-900/85 p-5 sm:p-8 ${wrong ? 'animate-shake' : 'animate-pop-in'}`}
          >
            <div className="pointer-events-none absolute -top-24 left-1/2 h-48 w-96 -translate-x-1/2 rounded-full bg-amber-500/10 blur-3xl" />
            <div className="relative">
              <div className="flex items-center justify-between text-[11px] uppercase tracking-wider text-neutral-500">
                <span className="rounded-full bg-amber-500/15 px-2.5 py-1 font-semibold text-amber-300">Witness statement</span>
                <span>
                  {index + 1} / {QUESTIONS_PER_ROUND}
                </span>
              </div>
              <h2 className="flex min-h-24 items-center justify-center py-5 text-center text-xl font-semibold leading-snug tracking-tight sm:min-h-32 sm:text-3xl">
                {question.text}
              </h2>
              <div className="grid gap-3 sm:grid-cols-2">
                {question.options.map((label, i) => (
                  <OptionKey
                    key={i}
                    index={i}
                    label={label}
                    state={
                      reveal === null
                        ? 'idle'
                        : i === reveal.option
                          ? i === question.correct
                            ? 'right'
                            : 'wrong'
                          : i === question.correct
                            ? 'reveal'
                            : 'dim'
                    }
                    onClick={() => answer(i)}
                  />
                ))}
              </div>
            </div>
          </div>
        )}
        <p className="hidden text-center text-xs text-neutral-500 sm:block">Hit A B C D or 1 2 3 4</p>
      </div>
    </div>
  )
}

/** What the player said against what happened, shown while the incident replays. */
export function DebriefCard({ questions, record, children }: { questions: Question[]; record: RoundRecord; children?: React.ReactNode }) {
  const points = record.points.reduce((a, b) => a + b, 0)
  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-24 z-40 flex justify-center px-4">
      <div className="pointer-events-auto w-full max-w-lg rounded-lg border border-white/20 bg-black/80 p-4 text-sm">
        <p className="font-mono text-xs font-bold tracking-widest text-cyan-300 uppercase">The truth · +{points}</p>
        <ul className="mt-2 space-y-1.5">
          {questions.map((q, i) => {
            const picked = record.picks[i]
            const right = picked === q.correct
            return (
              <li key={i} className="flex items-start gap-2">
                <span className={right ? 'text-emerald-400' : 'text-red-400'}>{right ? '✓' : '✗'}</span>
                <span className="min-w-0 flex-1">
                  <span className="text-white/70">{q.text}</span>{' '}
                  <b>{q.options[q.correct]}</b>
                  {!right && (
                    <span className="text-white/50">
                      {' '}
                      · you said {picked < 0 ? 'nothing' : q.options[picked]}
                    </span>
                  )}
                </span>
                <span className="tabular-nums text-white/60">{record.points[i] > 0 ? `+${record.points[i]}` : ''}</span>
              </li>
            )
          })}
        </ul>
        {children}
      </div>
    </div>
  )
}
