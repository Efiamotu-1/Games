import { useEffect, useMemo, useRef, useState } from 'react'
import { loadDictionary } from './dictionary'
import { fetchDailyRack, type DailyRack } from './dailyApi'
import RackPlay from './RackPlay'
import { canMake, findAll, makeRack, pointsFor, randomSeed, scoreWords, tierFor, TIERS, type Rack } from './rules'

const LENGTHS = [60, 90, 120, 180, 240, 300] as const
type Kind = 'daily' | 'random'
type Phase = 'menu' | 'loading' | 'playing' | 'done'

const BEST_KEY = 'word-blitz:best'
const COUNTDOWN_MS = 3000

function loadBests(): Record<string, number> {
  try {
    return JSON.parse(localStorage.getItem(BEST_KEY) ?? '{}') as Record<string, number>
  } catch {
    return {}
  }
}

function saveBest(key: string, score: number): boolean {
  const bests = loadBests()
  if (score <= (bests[key] ?? 0)) return false
  bests[key] = score
  try {
    localStorage.setItem(BEST_KEY, JSON.stringify(bests))
  } catch {
    // Storage can be unavailable (private mode); the score just isn't kept.
  }
  return true
}

interface Round {
  kind: Kind
  seconds: number
  rack: Rack
  daily: DailyRack | null
  /** When the clock starts. */
  startsAt: number
}

export default function WordBlitzSolo({ onExit }: { onExit: () => void }) {
  const [phase, setPhase] = useState<Phase>('menu')
  const [seconds, setSeconds] = useState<number>(60)
  const [dictionary, setDictionary] = useState<Set<string> | null>(null)
  const [daily, setDaily] = useState<DailyRack | null>(null)
  const [round, setRound] = useState<Round | null>(null)
  const [words, setWords] = useState<string[]>([])
  const [newBest, setNewBest] = useState(false)
  const [, tick] = useState(0)
  const [bests, setBests] = useState(loadBests)

  useEffect(() => {
    loadDictionary().then(setDictionary).catch(() => {})
    fetchDailyRack(canMake).then(setDaily)
  }, [])

  const dailyRef = useRef(daily)
  useEffect(() => {
    dailyRef.current = daily
  })

  async function start(kind: Kind) {
    setPhase('loading')
    const dict = dictionary ?? (await loadDictionary())
    setDictionary(dict)
    const today = kind === 'daily' ? (dailyRef.current ?? (await fetchDailyRack(canMake))) : null
    setDaily(today ?? dailyRef.current)
    const rack = today ? today.rack : makeRack(randomSeed())
    setRound({ kind, seconds, rack, daily: today, startsAt: Date.now() + COUNTDOWN_MS })
    setPhase('playing')
  }

  function finish(found: string[]) {
    if (!round) return
    setWords(found)
    const themeWords = new Set(round.daily?.themeWords ?? [])
    const score = scoreWords(found, round.rack.letters, themeWords)
    const key = `${round.kind}:${round.seconds}`
    setNewBest(saveBest(key, score))
    setBests(loadBests())
    setPhase('done')
  }

  if (phase === 'playing' && round) {
    if (Date.now() < round.startsAt) {
      return <Countdown startsAt={round.startsAt} onDone={() => tick((n) => n + 1)} onExit={onExit} />
    }
    return (
      <div className="min-h-screen flex flex-col items-center px-4 py-6 sm:py-10">
        <header className="w-full max-w-3xl flex items-center justify-between mb-5 text-sm text-neutral-500">
          <button onClick={onExit} className="hover:text-neutral-300 transition-colors">
            ← Quit
          </button>
          <span>
            {round.kind === 'daily' ? `Daily rack${round.daily?.theme ? ` · ${round.daily.theme}` : ''}` : 'Random rack'}
          </span>
        </header>
        <RackPlay
          key={round.startsAt}
          rack={round.rack.letters}
          dictionary={dictionary}
          endsAt={round.startsAt + round.seconds * 1000}
          roundSeconds={round.seconds}
          themeWords={new Set(round.daily?.themeWords ?? [])}
          onEnd={finish}
        />
      </div>
    )
  }

  if (phase === 'done' && round) {
    return (
      <Results
        round={round}
        words={words}
        dictionary={dictionary}
        newBest={newBest}
        best={bests[`${round.kind}:${round.seconds}`] ?? 0}
        onAgain={() => start(round.kind)}
        onMenu={() => setPhase('menu')}
        onExit={onExit}
      />
    )
  }

  const hasDaily = daily?.source === 'ai'
  return (
    <div className="min-h-screen flex flex-col items-center px-4 py-6 sm:py-10">
      <main className="w-full max-w-xl space-y-6 animate-pop-in">
        <button onClick={onExit} className="text-sm text-neutral-500 hover:text-neutral-300 transition-colors">
          ← Back to Arcade
        </button>
        <div className="space-y-2">
          <h1 className="text-3xl font-semibold tracking-tight">Word Blitz</h1>
          <p className="text-sm text-neutral-400 leading-relaxed">
            Nine letter tiles. Make as many words as you can before the clock runs out. Every letter is a point, so longer words score more, and every
            rack hides a long word worth finding.
          </p>
        </div>

        <div className="space-y-2">
          <p className="text-xs text-neutral-500">Round length</p>
          <div className="grid grid-cols-3 gap-2">
            {LENGTHS.map((s) => (
              <button
                key={s}
                onClick={() => setSeconds(s)}
                className={`py-2.5 rounded-xl border text-sm font-medium transition-all ${
                  seconds === s
                    ? 'border-violet-400 bg-violet-500/15 text-violet-200'
                    : 'border-neutral-800 text-neutral-400 hover:border-neutral-700 hover:text-neutral-200'
                }`}
              >
                {s < 180 ? `${s} seconds` : `${s / 60} minutes`}
              </button>
            ))}
          </div>
        </div>

        <button
          onClick={() => start('daily')}
          disabled={phase === 'loading'}
          className="w-full text-left rounded-2xl border border-amber-400/30 bg-amber-400/5 hover:bg-amber-400/10 px-5 py-4 transition-colors disabled:opacity-50"
        >
          <p className="font-semibold text-amber-200">Daily Rack</p>
          <p className="text-xs text-neutral-400 mt-1">
            {daily
              ? hasDaily && daily.theme
                ? `Today's theme: ${daily.theme}. Theme words earn +3 bonus points.`
                : "Everyone gets the same letters today. Come back tomorrow for a new rack."
              : 'Loading today’s rack…'}
          </p>
          <p className="text-xs text-neutral-500 mt-1">Your best at {seconds}s: {bests[`daily:${seconds}`] ?? '—'}</p>
        </button>

        <button
          onClick={() => start('random')}
          disabled={phase === 'loading'}
          className="w-full text-left rounded-2xl border border-neutral-800 bg-neutral-900/60 hover:border-neutral-600 px-5 py-4 transition-colors disabled:opacity-50"
        >
          <p className="font-semibold">Random Rack</p>
          <p className="text-xs text-neutral-400 mt-1">A fresh set of letters every time. Practice as long as you like.</p>
          <p className="text-xs text-neutral-500 mt-1">Your best at {seconds}s: {bests[`random:${seconds}`] ?? '—'}</p>
        </button>

        <p className="text-xs text-neutral-600">{phase === 'loading' ? 'Loading the word list…' : 'Want to play against friends? Pick Word Blitz from the arcade and create a room.'}</p>
      </main>
    </div>
  )
}

function Countdown({ startsAt, onDone, onExit }: { startsAt: number; onDone: () => void; onExit: () => void }) {
  const [left, setLeft] = useState(() => Math.max(1, Math.ceil((startsAt - Date.now()) / 1000)))
  useEffect(() => {
    const interval = setInterval(() => {
      const remaining = Math.ceil((startsAt - Date.now()) / 1000)
      setLeft(Math.max(1, remaining))
      if (remaining <= 0) {
        clearInterval(interval)
        onDone()
      }
    }, 100)
    return () => clearInterval(interval)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [startsAt])
  return (
    <div className="min-h-screen flex flex-col items-center justify-center px-4 text-center space-y-4">
      <p className="text-sm text-neutral-500 uppercase tracking-widest">Get ready</p>
      <p key={left} className="text-7xl font-bold text-violet-300 animate-pop-in">
        {left}
      </p>
      <button onClick={onExit} className="text-sm text-neutral-600 hover:text-neutral-300 transition-colors">
        Cancel
      </button>
    </div>
  )
}

function Results({
  round,
  words,
  dictionary,
  newBest,
  best,
  onAgain,
  onMenu,
  onExit,
}: {
  round: Round
  words: string[]
  dictionary: Set<string> | null
  newBest: boolean
  best: number
  onAgain: () => void
  onMenu: () => void
  onExit: () => void
}) {
  const themeWords = useMemo(() => new Set(round.daily?.themeWords ?? []), [round])
  const score = scoreWords(words, round.rack.letters, themeWords)
  const all = useMemo(() => (dictionary ? findAll(round.rack.letters, dictionary) : []), [dictionary, round])
  const possible = all.reduce((sum, w) => sum + pointsFor(w), 0)
  const { tier, next } = tierFor(score, possible)
  const foundSet = new Set(words)
  const missed = all.filter((w) => !foundSet.has(w)).slice(0, 14)
  const longest = [...words].sort((a, b) => b.length - a.length)[0]
  const nextPoints = next ? Math.ceil(next.from * possible) : 0

  return (
    <div className="min-h-screen flex flex-col items-center px-4 py-6 sm:py-10">
      <main className="w-full max-w-xl space-y-6 animate-pop-in">
        <div className="text-center space-y-1">
          <p className="text-sm text-neutral-500 uppercase tracking-widest">Time's up</p>
          <p className="text-6xl font-bold text-violet-300 tabular-nums">{score}</p>
          <p className="text-lg font-semibold text-amber-200">{tier.name}</p>
          {newBest && score > 0 && <p className="text-sm text-emerald-300 animate-pop-in">New personal best!</p>}
          {next && possible > 0 && (
            <p className="text-xs text-neutral-500">
              {Math.max(1, nextPoints - score)} more points for {next.name}
            </p>
          )}
        </div>

        <div className="grid grid-cols-3 gap-3 text-center">
          <Stat label="Words" value={String(words.length)} />
          <Stat label="Longest" value={longest ? longest.toUpperCase() : '—'} />
          <Stat label="Best" value={String(Math.max(best, score))} />
        </div>

        <div className="rounded-2xl border border-neutral-800 bg-neutral-900/60 p-4 space-y-3">
          <p className="text-xs text-neutral-500">
            The best words in this rack{round.rack.seedWord ? ` (it was built around "${round.rack.seedWord}")` : ''}
            {all.length > 0 && ` · ${all.length} words possible, you found ${words.length}`}
          </p>
          <div className="flex flex-wrap gap-1.5">
            {all.slice(0, 14).map((w) => (
              <span
                key={w}
                className={`rounded-full border px-2.5 py-0.5 text-xs ${
                  foundSet.has(w) ? 'border-emerald-400/40 bg-emerald-400/10 text-emerald-200' : 'border-neutral-700 text-neutral-400'
                }`}
              >
                {w} <span className="text-neutral-500">+{pointsFor(w)}</span>
              </span>
            ))}
          </div>
          {missed.length > 0 && <p className="text-xs text-neutral-600">Green words are the ones you found.</p>}
        </div>

        <p className="text-center text-xs text-neutral-600">
          Ranks: {TIERS.map((t) => t.name).join(' › ')}
        </p>

        <div className="flex flex-col sm:flex-row gap-3">
          <button
            onClick={onAgain}
            className="flex-1 py-3 rounded-2xl bg-violet-500 hover:bg-violet-400 transition-colors text-white font-semibold"
          >
            {round.kind === 'daily' ? 'Try the daily again' : 'New rack'}
          </button>
          <button onClick={onMenu} className="flex-1 py-3 rounded-xl border border-neutral-700 hover:border-neutral-500 transition-colors text-sm font-medium">
            Change mode
          </button>
          <button onClick={onExit} className="flex-1 py-3 rounded-xl border border-neutral-700 hover:border-neutral-500 transition-colors text-sm font-medium">
            Back to Arcade
          </button>
        </div>
      </main>
    </div>
  )
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-neutral-800 bg-neutral-900/40 px-3 py-3">
      <p className="text-lg font-semibold truncate">{value}</p>
      <p className="text-xs text-neutral-500">{label}</p>
    </div>
  )
}
