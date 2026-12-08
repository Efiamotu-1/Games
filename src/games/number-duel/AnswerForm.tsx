import { useEffect, useState } from 'react'
import { play } from '../../shared/effects'
import { LOCK_SECONDS, isCorrect, type Question } from './rules'

export default function AnswerForm({ question, onCorrect }: { question: Question; onCorrect: (typed: string) => void }) {
  const [typed, setTyped] = useState('')
  const [wrong, setWrong] = useState<string | null>(null)
  const [locked, setLocked] = useState(false)

  useEffect(() => {
    if (!locked) return
    const timer = window.setTimeout(() => setLocked(false), LOCK_SECONDS * 1000)
    return () => window.clearTimeout(timer)
  }, [locked])

  function submit() {
    if (!typed || locked) return
    setTyped('')
    if (isCorrect(question, typed)) {
      play('right')
      onCorrect(typed)
      return
    }
    play('wrong')
    setWrong(typed)
    setLocked(true)
  }

  return (
    <>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          submit()
        }}
        className="flex gap-2"
      >
        <input
          value={typed}
          onChange={(e) => setTyped(e.target.value.replace(/\D/g, ''))}
          autoFocus
          inputMode="numeric"
          maxLength={6}
          autoComplete="off"
          placeholder="Your answer…"
          className="min-w-0 flex-1 rounded-xl border border-neutral-700 bg-neutral-950 px-4 py-3 text-center text-xl tabular-nums outline-none focus:border-violet-400"
        />
        <button
          type="submit"
          // Keeps a phone's keyboard open between answers.
          onPointerDown={(e) => e.preventDefault()}
          disabled={!typed || locked}
          className="rounded-xl bg-violet-500 px-5 py-3 font-semibold text-white hover:bg-violet-400 disabled:opacity-40"
        >
          Answer
        </button>
      </form>
      <p className="min-h-5 text-sm text-rose-300">{wrong && `Not ${wrong}. ${locked ? 'Wait a moment…' : 'Try again.'}`}</p>
    </>
  )
}
