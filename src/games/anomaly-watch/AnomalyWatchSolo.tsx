import { useEffect, useState } from 'react'
import AnomalyStage, { StagePanel } from './AnomalyStage'
import HowToPlay from './HowToPlay'
import { play } from '../../shared/effects'
import { useNow } from '../../shared/useNow'
import { useReports } from './hooks'
import {
  BATTERY_BARS,
  EMPTY_RECORD,
  PHASE_ORDER,
  PHASE_SECONDS,
  SHIFTS,
  isComplete,
  isPassed,
  newAnomalyPayload,
  planShift,
  totalScore,
  type Phase,
} from './rules'
import { captureMouse } from './view'

interface Run {
  status: 'briefing' | 'running' | 'over'
  shift: number
  phase: Phase
  endsAt: number
}

const BRIEFING: Run = { status: 'briefing', shift: 1, phase: 'patrol', endsAt: 0 }

const enter = (shift: number, phase: Phase): Run => ({
  status: 'running',
  shift,
  phase,
  endsAt: Date.now() + PHASE_SECONDS[phase] * 1000,
})

/** Practice Solo: ten escalating shifts on a three-bar bodycam battery. */
export default function AnomalyWatchSolo({ onExit }: { onExit: () => void }) {
  const [seed, setSeed] = useState(() => newAnomalyPayload().seed)
  const [run, setRun] = useState<Run>(BRIEFING)
  const now = useNow()
  const running = run.status === 'running'
  const { records, report, feedback, reset } = useReports(
    seed,
    running && run.phase === 'report' ? { shift: run.shift, endsAt: run.endsAt } : null,
  )

  // One bar is lost for each shift that has reached its debrief without passing.
  let battery = BATTERY_BARS
  let passed = 0
  for (let shift = 1; shift <= run.shift; shift++) {
    const settled = shift < run.shift || run.phase === 'debrief' || run.status === 'over'
    if (!settled) continue
    if (isPassed(records[shift] ?? EMPTY_RECORD, planShift(seed, shift))) passed++
    else battery--
  }

  // The camera cutting out, each report's verdict, and the end of the patrol.
  useEffect(() => {
    if (run.status === 'running' && run.phase === 'glitch') play('static')
    if (run.status === 'over') play('finish')
  }, [run.status, run.phase])
  useEffect(() => {
    if (feedback) play(feedback.outcome === 'false' ? 'wrong' : 'right')
  }, [feedback])

  const record = records[run.shift]
  const complete = !!record && isComplete(record, planShift(seed, run.shift))

  // Solo does not make you wait out the clock once the shift is solved.
  useEffect(() => {
    if (run.status !== 'running' || run.phase !== 'report' || !complete) return
    const id = window.setTimeout(() => setRun(enter(run.shift, 'debrief')), 900)
    return () => window.clearTimeout(id)
  }, [run.status, run.phase, run.shift, complete])

  useEffect(() => {
    if (run.status !== 'running' || now < run.endsAt) return
    const next = PHASE_ORDER[PHASE_ORDER.indexOf(run.phase) + 1]
    if (next) setRun(enter(run.shift, next))
    else if (battery <= 0 || run.shift >= SHIFTS) {
      if (document.pointerLockElement) document.exitPointerLock()
      setRun({ ...run, status: 'over' })
    } else setRun(enter(run.shift + 1, 'patrol'))
  }, [now, run, battery])

  function start() {
    captureMouse()
    setRun(enter(1, 'patrol'))
  }

  function restart() {
    reset()
    setSeed(newAnomalyPayload().seed)
    setRun(BRIEFING)
  }

  const score = totalScore(seed, records)
  const survived = battery > 0

  return (
    <AnomalyStage
      seed={seed}
      shift={run.shift}
      phase={running ? run.phase : 'waiting'}
      secondsLeft={Math.max(0, (run.endsAt - now) / 1000)}
      record={record}
      score={score}
      battery={Math.max(0, battery)}
      feedback={feedback}
      onReport={report}
      onExit={onExit}
    >
      {run.status === 'briefing' && (
        <StagePanel
          action={
            <button
              onClick={start}
              className="w-full rounded-xl bg-violet-500 py-3 font-semibold text-white transition-colors hover:bg-violet-400"
            >
              Begin shift 1
            </button>
          }
        >
          <h1 className="text-2xl font-semibold tracking-tight">Anomaly Watch</h1>
          <HowToPlay mode="solo" />
        </StagePanel>
      )}
      {run.status === 'over' && (
        <StagePanel>
          <p className="text-sm tracking-widest text-neutral-500 uppercase">
            {survived ? 'Patrol complete' : 'Battery dead'}
          </p>
          <h1 className="text-3xl font-semibold tracking-tight tabular-nums">{score} points</h1>
          <p className="text-sm text-neutral-400">
            You passed {passed} of {run.shift} shift{run.shift === 1 ? '' : 's'}.
          </p>
          <button
            onClick={restart}
            className="w-full rounded-xl bg-violet-500 py-3 font-semibold text-white transition-colors hover:bg-violet-400"
          >
            Patrol again
          </button>
        </StagePanel>
      )}
    </AnomalyStage>
  )
}
