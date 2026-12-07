import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { play } from '../../shared/effects'
import { MIN_WORD_LENGTH, THEME_BONUS, pointsFor } from './rules'

interface RackPlayProps {
  rack: string[]
  /** Null while the word list is still loading. */
  dictionary: Set<string> | null
  /** When the round ends, on the clock given by `now`. */
  endsAt: number
  /** The clock `endsAt` is measured on. Defaults to this device's clock. */
  now?: () => number
  /** Total length of the round, for the timer bar. */
  roundSeconds: number
  themeWords?: ReadonlySet<string>
  /** Called after every accepted word with the player's score so far. */
  onScore?: (score: number, words: string[]) => void
  /** Called once when time runs out. */
  onEnd: (words: string[]) => void
  /** Shown beside the word list, such as the live standings. */
  aside?: ReactNode
}

type Feedback = { text: string; good: boolean; key: number }

function shuffleOrder(length: number): number[] {
  const order = Array.from({ length }, (_, i) => i)
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[order[i], order[j]] = [order[j], order[i]]
  }
  return order
}

/** Keeps only letters the rack has enough tiles for. */
function sanitize(value: string, rack: string[]): string {
  const left = new Map<string, number>()
  for (const ch of rack) left.set(ch, (left.get(ch) ?? 0) + 1)
  let out = ''
  for (const ch of value.toLowerCase()) {
    const n = left.get(ch) ?? 0
    if (n > 0) {
      out += ch
      left.set(ch, n - 1)
    }
  }
  return out
}

/** The playing surface: tiles, a word box, the found-word list and the clock. Used by solo and room play. */
export default function RackPlay({ rack, dictionary, endsAt, now = Date.now, roundSeconds, themeWords, onScore, onEnd, aside }: RackPlayProps) {
  const [order, setOrder] = useState(() => rack.map((_, i) => i))
  const [typed, setTyped] = useState('')
  const [found, setFound] = useState<string[]>([])
  const [score, setScore] = useState(0)
  const [feedback, setFeedback] = useState<Feedback | null>(null)
  const [remaining, setRemaining] = useState(() => Math.max(0, (endsAt - now()) / 1000))
  const foundRef = useRef<string[]>([])
  const ended = useRef(false)
  const lastTick = useRef(0)
  const inputRef = useRef<HTMLInputElement>(null)
  const onEndRef = useRef(onEnd)
  const onScoreRef = useRef(onScore)
  useEffect(() => {
    onEndRef.current = onEnd
    onScoreRef.current = onScore
  })

  useEffect(() => {
    inputRef.current?.focus()
  }, [])

  useEffect(() => {
    const interval = setInterval(() => {
      const left = (endsAt - now()) / 1000
      setRemaining(Math.max(0, left))
      const second = Math.ceil(left)
      if (second >= 1 && second <= 5 && second !== lastTick.current) {
        lastTick.current = second
        play('tick')
      }
      if (left <= 0 && !ended.current) {
        ended.current = true
        play('timeUp')
        onEndRef.current(foundRef.current)
      }
    }, 100)
    return () => {
      clearInterval(interval)
      // Never lose the words: if this is removed after time ran out but before the clock noticed, hand them in now.
      if (!ended.current && now() >= endsAt) {
        ended.current = true
        onEndRef.current(foundRef.current)
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [endsAt])

  // Which tiles the typed word is using right now.
  const usedTiles = useMemo(() => {
    const used = new Set<number>()
    for (const ch of typed) {
      const tile = rack.findIndex((letter, i) => letter === ch && !used.has(i))
      if (tile >= 0) used.add(tile)
    }
    return used
  }, [typed, rack])

  function say(text: string, good: boolean) {
    play(good ? 'right' : 'wrong')
    setFeedback({ text, good, key: Date.now() })
  }

  /** Keeps the cursor (and a phone's keyboard) in the word box, so no time is lost tapping it again. */
  function keepFocus() {
    inputRef.current?.focus({ preventScroll: true })
  }

  function submit(word: string = typed) {
    keepFocus()
    if (ended.current) return
    if (word.length === 0) return
    setTyped('')
    if (word.length < MIN_WORD_LENGTH) return say(`Use at least ${MIN_WORD_LENGTH} letters`, false)
    if (foundRef.current.includes(word)) return say('Already found', false)
    if (!dictionary) return say('Loading the word list…', false)
    if (!dictionary.has(word)) return say(`"${word}" isn't in the word list`, false)

    const bonus = themeWords?.has(word) ? THEME_BONUS : 0
    const points = pointsFor(word) + bonus
    foundRef.current = [word, ...foundRef.current]
    const next = score + points
    setFound(foundRef.current)
    setScore(next)
    say(`+${points}${bonus ? ' theme word!' : ''}`, true)
    onScoreRef.current?.(next, foundRef.current)
  }

  function addTile(tile: number) {
    if (usedTiles.has(tile) || ended.current) return
    play('key')
    setTyped((t) => t + rack[tile])
    keepFocus()
  }

  const urgent = remaining <= 10
  const share = Math.max(0, Math.min(1, remaining / roundSeconds))

  return (
    <div className="w-full max-w-3xl mx-auto space-y-5">
      <div className="space-y-2">
        <div className="flex items-end justify-between">
          <div>
            <p className="text-xs uppercase tracking-widest text-neutral-500">Score</p>
            <p className="text-3xl font-bold text-violet-300 tabular-nums">{score}</p>
          </div>
          <p className={`text-3xl font-bold tabular-nums ${urgent ? 'text-rose-400 animate-pulse' : 'text-neutral-200'}`}>
            {Math.ceil(remaining)}s
          </p>
        </div>
        <div className="h-1.5 rounded-full bg-neutral-800 overflow-hidden">
          <div
            className={`h-full rounded-full transition-[width] duration-100 ease-linear ${urgent ? 'bg-rose-400' : 'bg-violet-400'}`}
            style={{ width: `${share * 100}%` }}
          />
        </div>
      </div>

      <div className="rounded-2xl border border-neutral-800 bg-neutral-900/60 p-4 sm:p-6 space-y-4">
        <div className="grid grid-cols-9 gap-1.5 sm:gap-2">
          {order.map((tile) => (
            <button
              key={tile}
              type="button"
              onPointerDown={(e) => e.preventDefault()}
              onClick={() => addTile(tile)}
              className={`aspect-square rounded-lg sm:rounded-xl border text-xl sm:text-3xl font-bold uppercase transition-all select-none ${
                usedTiles.has(tile)
                  ? 'border-neutral-800 bg-neutral-900 text-neutral-700 scale-95'
                  : 'border-violet-400/40 bg-violet-500/15 text-violet-100 hover:bg-violet-500/30 active:scale-95'
              }`}
            >
              {rack[tile]}
            </button>
          ))}
        </div>

        <div className="relative">
          <input
            ref={inputRef}
            value={typed}
            onChange={(e) => {
              const raw = e.target.value
              // Phone keyboards often don't report Enter or Space as keys, so catch them in the text itself.
              if (/[\s\n]/.test(raw)) {
                submit(sanitize(raw, rack))
                return
              }
              setTyped(sanitize(raw, rack))
            }}
            enterKeyHint="send"
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault()
                submit()
              } else if (e.key === 'Tab') {
                e.preventDefault()
                setOrder(shuffleOrder(rack.length))
              }
            }}
            onPaste={(e) => e.preventDefault()}
            onDrop={(e) => e.preventDefault()}
            placeholder="Type a word…"
            spellCheck={false}
            autoComplete="off"
            autoCapitalize="off"
            autoCorrect="off"
            maxLength={rack.length}
            className="w-full rounded-xl border border-neutral-700 bg-neutral-950 px-4 py-3 text-2xl uppercase tracking-[0.3em] text-center outline-none focus:border-violet-400 transition-colors"
          />
          {feedback && (
            <span
              key={feedback.key}
              className={`absolute -top-3 right-3 rounded-full px-2.5 py-0.5 text-xs font-semibold animate-pop-in ${
                feedback.good ? 'bg-emerald-500/20 text-emerald-300' : 'bg-rose-500/20 text-rose-300'
              }`}
            >
              {feedback.text}
            </span>
          )}
        </div>

        <div className="grid grid-cols-3 gap-2">
          <button
            type="button"
            onPointerDown={(e) => e.preventDefault()}
            onClick={() => {
              setTyped('')
              keepFocus()
            }}
            className="py-2.5 rounded-xl border border-neutral-700 text-sm text-neutral-300 hover:border-neutral-500 transition-colors"
          >
            Clear
          </button>
          <button
            type="button"
            onPointerDown={(e) => e.preventDefault()}
            onClick={() => {
              setOrder(shuffleOrder(rack.length))
              keepFocus()
            }}
            className="py-2.5 rounded-xl border border-neutral-700 text-sm text-neutral-300 hover:border-neutral-500 transition-colors"
          >
            Shuffle <span className="hidden sm:inline text-neutral-600">(Tab)</span>
          </button>
          <button
            type="button"
            onPointerDown={(e) => e.preventDefault()}
            onClick={() => submit()}
            className="py-2.5 rounded-xl bg-violet-500 hover:bg-violet-400 text-sm font-semibold text-white transition-colors"
          >
            Enter
          </button>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="rounded-2xl border border-neutral-800 bg-neutral-900/40 p-4 min-h-24">
          <p className="text-xs text-neutral-500 mb-2">
            Found {found.length} {found.length === 1 ? 'word' : 'words'}
          </p>
          <div className="flex flex-wrap gap-1.5">
            {found.map((word) => (
              <span
                key={word}
                className={`rounded-full border px-2.5 py-0.5 text-xs ${
                  themeWords?.has(word)
                    ? 'border-amber-400/40 bg-amber-400/10 text-amber-200'
                    : 'border-neutral-700 text-neutral-300'
                }`}
              >
                {word} <span className="text-neutral-500">+{pointsFor(word) + (themeWords?.has(word) ? THEME_BONUS : 0)}</span>
              </span>
            ))}
            {found.length === 0 && <span className="text-xs text-neutral-600">Nothing yet. Type a word and press Enter.</span>}
          </div>
        </div>
        {aside}
      </div>

      <p className="text-center text-xs text-neutral-600">
        Every letter is a point: a 3 letter word is 3 points, an 8 letter word is 8
      </p>
    </div>
  )
}
