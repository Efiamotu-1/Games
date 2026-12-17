import { useState, type ComponentType } from 'react'
import RaceCountdown, { isCountingDown } from '../typing-wars/RaceCountdown'
import type { ModePickerProps } from '../registry'
import { NEW_RUN, newSeed, type Board, type TimedRun } from './runApi'

interface Config<M extends { seconds: number }> {
  title: string
  hint: string
  unit: string
  defaultMode: M
  toMode: (mode: Record<string, unknown>) => M
  ModePicker: ComponentType<ModePickerProps>
  Board: Board<M>
  /** Where the personal best is kept: one per combination of settings. */
  bestKey: (mode: M) => string
}

interface Best {
  points: number
  timeMs: number
}

const better = (a: Best, b: Best | null) => !b || a.points > b.points || (a.points === b.points && a.timeMs < b.timeMs)

/** Practice on your own, with a personal best. */
export default function makeTimedSolo<M extends { seconds: number }>(config: Config<M>) {
  const { title, hint, unit, defaultMode, toMode, ModePicker, Board: BoardComponent, bestKey } = config

  function loadBest(mode: M): Best | null {
    try {
      const raw = JSON.parse(localStorage.getItem(bestKey(mode)) ?? 'null') as Best | null
      return raw && typeof raw.points === 'number' ? raw : null
    } catch {
      return null
    }
  }

  return function TimedSolo({ onExit }: { onExit: () => void }) {
    const [mode, setMode] = useState<M>(defaultMode)
    const [game, setGame] = useState<{ seed: number; startedAt: number } | null>(null)
    const [, tick] = useState(0)
    const [result, setResult] = useState<TimedRun | null>(null)
    const [record, setRecord] = useState(false)
    const best = loadBest(mode)

    function start() {
      setResult(null)
      setGame({ seed: newSeed(), startedAt: Date.now() + 3000 })
    }

    function onDone(run: TimedRun) {
      const mine = { points: run.points, timeMs: run.timeMs }
      const beat = run.points > 0 && better(mine, best)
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
      return <RaceCountdown startedAt={game.startedAt} now={Date.now} label={title} hint={hint} onDone={() => tick((n) => n + 1)} />
    }

    return (
      <div className="min-h-screen flex flex-col items-center px-4 py-8">
        <header className="w-full max-w-md flex items-center justify-between mb-6">
          <p className="text-sm font-semibold tracking-tight">{title} · Solo</p>
          <button onClick={onExit} className="text-sm text-neutral-500 hover:text-neutral-300">
            ← Back
          </button>
        </header>

        <main className="w-full max-w-md space-y-5">
          {!game && (
            <>
              <ModePicker mode={{ ...mode }} onChange={(m) => setMode(toMode(m))} disabled={false} />
              {best && <p className="text-center text-sm text-neutral-400">Your best: {best.points} {unit}</p>}
              <button onClick={start} className="w-full rounded-2xl bg-violet-500 py-3 font-semibold text-white hover:bg-violet-400">
                Start
              </button>
            </>
          )}

          {game && !result && (
            <BoardComponent key={game.seed} seed={game.seed} startedAt={game.startedAt} mode={mode} initial={NEW_RUN} clock={Date.now} onProgress={() => {}} onDone={onDone} />
          )}

          {result && (
            <div className="space-y-4 text-center animate-pop-in">
              <p className="text-sm uppercase tracking-widest text-neutral-500">{record ? 'New best!' : "Time's up"}</p>
              <h1 className="text-3xl font-semibold">
                {result.points} {unit}
              </h1>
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
}
