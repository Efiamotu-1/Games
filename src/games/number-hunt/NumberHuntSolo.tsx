import { useState } from 'react'
import RaceCountdown, { isCountingDown } from '../typing-wars/RaceCountdown'
import HuntBoard from './HuntBoard'
import HuntModePicker from './HuntModePicker'
import { newSeed } from './huntApi'
import { DEFAULT_HUNT_MODE, NEW_RUN, seconds, toHuntMode, type HuntMode, type HuntRun } from './rules'

const bestKey = (mode: HuntMode) => `party-arcade-hunt-best-${mode.size}-${mode.seconds}`

interface Best {
  found: number
  timeMs: number
}

function loadBest(mode: HuntMode): Best | null {
  try {
    const raw = JSON.parse(localStorage.getItem(bestKey(mode)) ?? 'null') as Best | null
    return raw && typeof raw.found === 'number' ? raw : null
  } catch {
    return null
  }
}

const better = (a: Best, b: Best | null) => !b || a.found > b.found || (a.found === b.found && a.timeMs < b.timeMs)
const describe = (b: { found: number; timeMs: number }, size: number) => (b.found >= size ? `all ${size} in ${seconds(b.timeMs)}s` : `${b.found} of ${size}`)

export default function NumberHuntSolo({ onExit }: { onExit: () => void }) {
  const [mode, setMode] = useState(DEFAULT_HUNT_MODE)
  const [game, setGame] = useState<{ seed: number; startedAt: number } | null>(null)
  const [, tick] = useState(0)
  const [result, setResult] = useState<HuntRun | null>(null)
  const [record, setRecord] = useState(false)
  const best = loadBest(mode)

  function start() {
    setResult(null)
    setGame({ seed: newSeed(), startedAt: Date.now() + 3000 })
  }

  function onDone(run: HuntRun) {
    const mine = { found: run.found, timeMs: run.timeMs }
    const beat = run.found > 0 && better(mine, best)
    setRecord(beat)
    if (beat) {
      try {
        localStorage.setItem(bestKey(mode), JSON.stringify(mine))
      } catch {
        // Storage blocked: the best just isn't kept.
      }
    }
    setResult(run)
  }

  if (game && !result && isCountingDown(game.startedAt, Date.now)) {
    return <RaceCountdown startedAt={game.startedAt} now={Date.now} label="Number Hunt" hint={`Find 1 to ${mode.size}, in order`} onDone={() => tick((n) => n + 1)} />
  }

  return (
    <div className="min-h-screen flex flex-col items-center px-4 py-8">
      <header className="w-full max-w-md flex items-center justify-between mb-6">
        <p className="text-sm font-semibold tracking-tight">Number Hunt · Solo</p>
        <button onClick={onExit} className="text-sm text-neutral-500 hover:text-neutral-300">
          ← Back
        </button>
      </header>

      <main className="w-full max-w-md space-y-5">
        {!game && (
          <>
            <HuntModePicker mode={{ ...mode }} onChange={(m) => setMode(toHuntMode(m))} disabled={false} />
            {best && <p className="text-center text-sm text-neutral-400">Your best: {describe(best, mode.size)}</p>}
            <button onClick={start} className="w-full rounded-2xl bg-violet-500 py-3 font-semibold text-white hover:bg-violet-400">
              Start
            </button>
          </>
        )}

        {game && !result && (
          <HuntBoard key={game.seed} seed={game.seed} startedAt={game.startedAt} mode={mode} initial={NEW_RUN} clock={Date.now} onProgress={() => {}} onDone={onDone} />
        )}

        {result && (
          <div className="space-y-4 text-center animate-pop-in">
            <p className="text-sm uppercase tracking-widest text-neutral-500">{record ? 'New best!' : result.found >= mode.size ? 'All found!' : "Time's up"}</p>
            <h1 className="text-3xl font-semibold">{describe(result, mode.size)}</h1>
            {result.mistakes > 0 && <p className="text-sm text-neutral-400">{result.mistakes} wrong tap{result.mistakes === 1 ? '' : 's'}</p>}
            <div className="flex gap-3">
              <button onClick={start} className="flex-1 rounded-2xl bg-violet-500 py-3 font-semibold text-white hover:bg-violet-400">
                Play again
              </button>
              <button
                onClick={() => {
                  setGame(null)
                  setResult(null)
                }}
                className="flex-1 rounded-xl border border-neutral-700 py-3 text-sm font-medium hover:border-neutral-500"
              >
                Change settings
              </button>
            </div>
          </div>
        )}
      </main>
    </div>
  )
}
