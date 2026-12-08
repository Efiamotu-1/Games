import { useState } from 'react'
import { newSeed } from './memoryApi'
import MemoryRun from './MemoryRun'
import MemoryModePicker from './MemoryModePicker'
import { DEFAULT_MEMORY_MODE, NEW_RUN, isRunOver, toMemoryMode, type MemoryMode, type RunState } from './rules'

const bestKey = (mode: MemoryMode) => `party-arcade-memory-best-${mode.kind}-${mode.lives}`

function loadBest(mode: MemoryMode): number {
  try {
    return Number(localStorage.getItem(bestKey(mode))) || 0
  } catch {
    return 0
  }
}

export default function MemoryBattleSolo({ onExit }: { onExit: () => void }) {
  const [mode, setMode] = useState(DEFAULT_MEMORY_MODE)
  const [seed, setSeed] = useState<number | null>(null)
  const [result, setResult] = useState<RunState | null>(null)
  const [record, setRecord] = useState(false)
  const best = loadBest(mode)

  function start() {
    setResult(null)
    setSeed(newSeed())
  }

  function onChange(run: RunState) {
    if (!isRunOver(run, mode.lives)) return
    setResult(run)
    setRecord(run.cleared > best)
    if (run.cleared > best) {
      try {
        localStorage.setItem(bestKey(mode), String(run.cleared))
      } catch {
        // Storage blocked: the best just isn't kept.
      }
    }
  }

  return (
    <div className="min-h-screen flex flex-col items-center px-4 py-8">
      <header className="w-full max-w-md flex items-center justify-between mb-6">
        <p className="text-sm font-semibold tracking-tight">Memory Battle · Solo</p>
        <button onClick={onExit} className="text-sm text-neutral-500 hover:text-neutral-300">
          ← Back
        </button>
      </header>

      <main className="w-full max-w-md space-y-5">
        {seed === null && (
          <>
            <MemoryModePicker mode={{ ...mode }} onChange={(m) => setMode(toMemoryMode(m))} disabled={false} />
            {best > 0 && <p className="text-center text-sm text-neutral-400">Your best: level {best}</p>}
            <button onClick={start} className="w-full rounded-2xl bg-violet-500 py-3 font-semibold text-white hover:bg-violet-400">
              Start
            </button>
          </>
        )}

        {seed !== null && !result && <MemoryRun key={seed} seed={seed} mode={mode} initial={NEW_RUN} onChange={onChange} />}

        {result && (
          <div className="space-y-4 text-center animate-pop-in">
            <p className="text-sm uppercase tracking-widest text-neutral-500">{record ? 'New best!' : 'Game over'}</p>
            <h1 className="text-3xl font-semibold">
              You passed {result.cleared} level{result.cleared === 1 ? '' : 's'}
            </h1>
            <div className="flex gap-3">
              <button onClick={start} className="flex-1 rounded-2xl bg-violet-500 py-3 font-semibold text-white hover:bg-violet-400">
                Play again
              </button>
              <button
                onClick={() => setSeed(null)}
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
