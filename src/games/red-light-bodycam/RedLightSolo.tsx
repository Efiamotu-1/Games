import { useCallback, useEffect, useRef, useState } from 'react'
import { useNow } from '../../shared/useNow'
import HowToPlay from './HowToPlay'
import RedLightStage, { StagePanel } from './RedLightStage'
import { armAudio } from './audio'
import { LANE_LENGTH, ROUND_SECONDS, SOLO_COUNTDOWN_SECONDS, formatSeconds, newRedLightPayload } from './rules'
import { emptyTrack, type Track } from './track'
import { freshRun, useRun } from './useRun'
import { captureMouse } from './view'

type Status = 'briefing' | 'running' | 'over'
type Outcome = 'extracted' | 'out' | 'timeup'

const BEST_KEY = 'party-arcade-red-light-best'

function loadBest(): number | null {
  try {
    const value = Number(localStorage.getItem(BEST_KEY))
    return Number.isFinite(value) && value > 0 ? value : null
  } catch {
    return null
  }
}

function saveBest(seconds: number): void {
  try {
    localStorage.setItem(BEST_KEY, String(seconds))
  } catch {
    // storage unavailable; the best time just isn't kept
  }
}

/** Practice Solo: reach the door within a minute, with three lives. */
export default function RedLightSolo({ onExit }: { onExit: () => void }) {
  const [seed, setSeed] = useState(() => newRedLightPayload().seed)
  const [status, setStatus] = useState<Status>('briefing')
  const [outcome, setOutcome] = useState<Outcome>('timeup')
  const [roundKey, setRoundKey] = useState(0)
  const [best, setBest] = useState(loadBest)
  const [newBest, setNewBest] = useState(false)
  const { run, current, caught, finished, reset } = useRun(freshRun())
  const track = useRef<Track>(emptyTrack())
  // When the round's clock reads zero, in epoch milliseconds. Infinity means it has not been scheduled.
  const startsAt = useRef(Infinity)
  const getT = useCallback(() => (Date.now() - startsAt.current) / 1000, [])
  const outSince = useRef<number | null>(null)
  const now = useNow(100)

  const begin = useCallback(
    (nextSeed: number) => {
      armAudio()
      captureMouse()
      reset()
      setSeed(nextSeed)
      setRoundKey((k) => k + 1)
      setNewBest(false)
      outSince.current = null
      startsAt.current = Date.now() + SOLO_COUNTDOWN_SECONDS * 1000
      setStatus('running')
    },
    [reset],
  )

  // Ends the run when it is won, lost or out of time.
  useEffect(() => {
    if (status !== 'running') return
    const t = getT()
    const state = current.current
    if (state.finishedAt !== null) {
      // A short beat on the "Extracted" banner before the result.
      if (t - state.finishedAt < 1.4) return
      setOutcome('extracted')
      if (best === null || state.finishedAt < best) {
        saveBest(state.finishedAt)
        setBest(state.finishedAt)
        setNewBest(true)
      }
    } else if (state.out) {
      // Let the alert play out before the result.
      outSince.current ??= Date.now()
      if (Date.now() - outSince.current < 1600) return
      setOutcome('out')
    } else if (t >= ROUND_SECONDS) {
      setOutcome('timeup')
    } else return
    if (document.pointerLockElement) document.exitPointerLock()
    setStatus('over')
  }, [now, status, current, getT, best])

  const t = getT()
  const countdown = status === 'running' && t < 0 ? Math.ceil(-t) : 0

  return (
    <RedLightStage
      seed={seed}
      getT={getT}
      run={run}
      active={status === 'running' && !run.out && run.finishedAt === null}
      roundKey={roundKey}
      track={track}
      onCaught={caught}
      onFinish={finished}
      onExit={onExit}
    >
      {countdown > 0 && (
        <div className="pointer-events-none absolute inset-0 z-40 flex flex-col items-center justify-center gap-2">
          <p className="text-sm tracking-[0.4em] text-white/70 uppercase">Get ready</p>
          <p className="text-8xl font-bold tabular-nums">{countdown}</p>
        </div>
      )}

      {status === 'briefing' && (
        <StagePanel
          action={
            <button
              onClick={() => begin(seed)}
              className="w-full rounded-xl bg-violet-500 py-3 font-semibold text-white transition-colors hover:bg-violet-400"
            >
              Start run
            </button>
          }
        >
          <h1 className="text-2xl font-semibold tracking-tight">Red Light, Bodycam</h1>
          <HowToPlay mode="solo" />
        </StagePanel>
      )}

      {status === 'over' && (
        <StagePanel
          action={
            <>
              <button
                onClick={() => begin(newRedLightPayload().seed)}
                className="w-full rounded-xl bg-violet-500 py-3 font-semibold text-white transition-colors hover:bg-violet-400"
              >
                Run again
              </button>
              <button
                onClick={onExit}
                className="w-full rounded-xl border border-neutral-700 py-3 text-sm font-medium transition-colors hover:border-neutral-500"
              >
                Back to arcade
              </button>
            </>
          }
        >
          <p
            className={`text-sm font-semibold tracking-widest uppercase ${outcome === 'extracted' ? 'text-emerald-400' : 'text-red-400'}`}
          >
            {outcome === 'extracted' ? 'Extracted' : outcome === 'out' ? 'Out of lives' : "Time's up"}
          </p>
          {outcome === 'extracted' && run.finishedAt !== null ? (
            <>
              <h1 className="text-4xl font-semibold tracking-tight tabular-nums">{formatSeconds(run.finishedAt)}</h1>
              <p className="text-sm text-neutral-400">
                {newBest ? 'A new personal best!' : best !== null ? `Your best is ${formatSeconds(best)}.` : ''}
              </p>
            </>
          ) : (
            <>
              <h1 className="text-4xl font-semibold tracking-tight tabular-nums">
                {Math.floor(track.current.best)} / {LANE_LENGTH} m
              </h1>
              <p className="text-sm text-neutral-400">
                {outcome === 'out'
                  ? 'The spotlight caught you three times.'
                  : 'The timer ran out before you reached the door.'}
              </p>
            </>
          )}
          <p className="text-sm text-neutral-400">
            Caught {run.catches} {run.catches === 1 ? 'time' : 'times'}.
          </p>
        </StagePanel>
      )}
    </RedLightStage>
  )
}
