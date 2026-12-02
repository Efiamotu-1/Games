import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useNow } from '../../shared/useNow'
import { useLatestScenes } from './scenes'
import HowToPlay from './HowToPlay'
import Interrogation, { DebriefCard } from './Interrogation'
import PhantomStage, { StagePanel } from './PhantomStage'
import { armAudio } from './audio'
import {
  INCIDENT_SECONDS,
  PHASE_SECONDS,
  QUESTIONS_PER_ROUND,
  ROUNDS,
  emptyRecord,
  makeRound,
  newPhantomPayload,
  pointsFor,
  roundPassed,
  totalScore,
  type Phase,
  type Records,
} from './incident'

type Status = 'briefing' | 'playing' | 'over'

interface Position {
  round: number
  phase: Phase
  /** When the phase began, in epoch milliseconds. */
  since: number
}

const BEST_KEY = 'party-arcade-phantom-witness-best'
/** The debrief replays the incident on a loop, with a pause between plays. */
const REPLAY_LOOP_SECONDS = INCIDENT_SECONDS + 1
/** A beat after the last answer before moving on, so the final reveal can be seen. */
const FILED_DELAY_MS = 1100

interface Best {
  streak: number
  score: number
}

function loadBest(): Best {
  try {
    const parsed = JSON.parse(localStorage.getItem(BEST_KEY) ?? '{}') as Partial<Best>
    return { streak: Number(parsed.streak) || 0, score: Number(parsed.score) || 0 }
  } catch {
    return { streak: 0, score: 0 }
  }
}

function saveBest(best: Best): void {
  try {
    localStorage.setItem(BEST_KEY, JSON.stringify(best))
  } catch {
    // storage unavailable; the best just isn't kept
  }
}

/** Practice Solo: five rounds, and a round is passed with two of three answers right. Fail one and the streak ends. */
export default function PhantomSolo({ onExit }: { onExit: () => void }) {
  const [seed, setSeed] = useState(() => newPhantomPayload().seed)
  // The scenes a run plays are fixed when it starts, so AI scenes arriving late can't change one mid-run.
  const available = useLatestScenes()
  const [runScenes, setRunScenes] = useState<typeof available | null>(null)
  const pool = runScenes ?? available
  const [status, setStatus] = useState<Status>('briefing')
  const [position, setPosition] = useState<Position>({ round: 0, phase: 'incident', since: 0 })
  const [records, setRecords] = useState<Records>({})
  const [best, setBest] = useState(loadBest)
  const [newBest, setNewBest] = useState(false)
  const now = useNow(100)
  const filedAt = useRef<number | null>(null)

  const round = useMemo(() => makeRound(seed, position.round, pool), [seed, position.round, pool])
  const record = records[position.round] ?? emptyRecord()
  const playing = status === 'playing'

  const elapsed = playing ? (now - position.since) / 1000 : 0
  // In the debrief the replay loops, so the clock counts down each play instead of running out.
  const secondsLeft = !playing
    ? 0
    : position.phase === 'debrief'
      ? Math.min(INCIDENT_SECONDS, REPLAY_LOOP_SECONDS - (Math.max(0, elapsed) % REPLAY_LOOP_SECONDS))
      : Math.min(PHASE_SECONDS[position.phase], Math.max(0, PHASE_SECONDS[position.phase] - elapsed))

  // The scene clock: live during the incident, held still while interrogated, and looping in the replay.
  const clock = useRef({ status, position })
  useEffect(() => {
    clock.current = { status, position }
  })
  const getT = useCallback(() => {
    const { status, position } = clock.current
    if (status !== 'playing') return 0
    const seconds = (Date.now() - position.since) / 1000
    if (position.phase === 'incident') return Math.min(INCIDENT_SECONDS, seconds)
    if (position.phase === 'interrogation') return INCIDENT_SECONDS
    return Math.min(INCIDENT_SECONDS, seconds % REPLAY_LOOP_SECONDS)
  }, [])

  const passes = (n: number) => roundPassed(records[n], makeRound(seed, n, pool).questions)
  // The streak so far: every round before this one was passed, or the run would be over.
  const cleared = position.phase === 'debrief' && passes(position.round) ? position.round + 1 : position.round

  // Moves through the phases.
  useEffect(() => {
    if (!playing) return
    if (position.phase === 'incident' && elapsed >= PHASE_SECONDS.incident) {
      setPosition({ ...position, phase: 'interrogation', since: Date.now() })
    } else if (position.phase === 'interrogation') {
      const answered = record.picks.every((p) => p >= 0)
      if (answered) {
        filedAt.current ??= Date.now()
        if (Date.now() - filedAt.current < FILED_DELAY_MS) return
      }
      if (answered || elapsed >= PHASE_SECONDS.interrogation) {
        filedAt.current = null
        setPosition({ ...position, phase: 'debrief', since: Date.now() })
      }
    }
  }, [now, playing, position, elapsed, record])

  const answer = useCallback(
    (question: number, option: number, left: number) => {
      setRecords((all) => {
        const current = all[position.round] ?? emptyRecord()
        if (current.picks[question] >= 0) return all
        const picks = [...current.picks]
        const points = [...current.points]
        picks[question] = option
        points[question] = pointsFor(option === round.questions[question].correct, left)
        return { ...all, [position.round]: { picks, points } }
      })
    },
    [position.round, round],
  )

  function begin() {
    armAudio()
    setRunScenes(available)
    setRecords({})
    setNewBest(false)
    filedAt.current = null
    setPosition({ round: 0, phase: 'incident', since: Date.now() })
    setStatus('playing')
  }

  function again() {
    setSeed(newPhantomPayload().seed)
    begin()
  }

  const score = totalScore(records)
  function finishRun() {
    const result = { streak: passes(position.round) ? position.round + 1 : position.round, score }
    const improved = result.streak > best.streak || (result.streak === best.streak && result.score > best.score)
    if (improved) {
      saveBest(result)
      setBest(result)
      setNewBest(true)
    }
    setStatus('over')
  }

  function next() {
    if (!passes(position.round) || position.round >= ROUNDS - 1) {
      finishRun()
      return
    }
    filedAt.current = null
    setPosition({ round: position.round + 1, phase: 'incident', since: Date.now() })
  }

  const failed = position.phase === 'debrief' && !passes(position.round)
  const finished = status === 'over'
  const streak = finished ? (failed ? position.round : position.round + 1) : cleared
  const correct = round.questions.filter((q, i) => record.picks[i] === q.correct).length

  return (
    <PhantomStage
      scene={round.scene}
      incident={round.incident}
      getT={getT}
      phase={playing ? position.phase : 'waiting'}
      secondsLeft={secondsLeft}
      round={position.round + 1}
      score={score}
      streak={cleared}
      onExit={onExit}
    >
      {playing && position.phase === 'interrogation' && (
        <Interrogation questions={round.questions} picks={record.picks} secondsLeft={secondsLeft} score={score} detective={round.scene.detective} onAnswer={answer} />
      )}

      {playing && position.phase === 'debrief' && (
        <DebriefCard questions={round.questions} record={record}>
          <p className={`mt-3 text-xs font-bold tracking-widest uppercase ${failed ? 'text-red-400' : 'text-emerald-400'}`}>
            {failed
              ? `Round failed · ${correct} of ${QUESTIONS_PER_ROUND} right`
              : `Round passed · ${correct} of ${QUESTIONS_PER_ROUND} right · streak ${cleared}`}
          </p>
          <button
            onClick={next}
            className="mt-3 w-full rounded-xl bg-violet-500 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-violet-400"
          >
            {failed ? 'See results' : position.round >= ROUNDS - 1 ? 'Finish' : `Next incident (${position.round + 2}/${ROUNDS})`}
          </button>
        </DebriefCard>
      )}

      {status === 'briefing' && (
        <StagePanel
          action={
            <button
              onClick={begin}
              className="w-full rounded-xl bg-violet-500 py-3 font-semibold text-white transition-colors hover:bg-violet-400"
            >
              Start recording
            </button>
          }
        >
          <h1 className="text-2xl font-semibold tracking-tight">Phantom Witness</h1>
          <HowToPlay mode="solo" />
        </StagePanel>
      )}

      {finished && (
        <StagePanel
          action={
            <>
              <button
                onClick={again}
                className="w-full rounded-xl bg-violet-500 py-3 font-semibold text-white transition-colors hover:bg-violet-400"
              >
                Try again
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
          <p className={`text-sm font-semibold tracking-widest uppercase ${streak >= ROUNDS ? 'text-emerald-400' : 'text-amber-300'}`}>
            {streak >= ROUNDS ? 'Certified witness' : 'Streak broken'}
          </p>
          <h1 className="text-4xl font-semibold tracking-tight tabular-nums">
            {streak} / {ROUNDS} <span className="text-base font-normal text-neutral-400">rounds in a row</span>
          </h1>
          <p className="text-lg tabular-nums text-neutral-200">{score} points</p>
          <p className="text-sm text-neutral-400">
            {newBest ? 'A new personal best!' : `Your best is ${best.streak} in a row, ${best.score} points.`}
          </p>
        </StagePanel>
      )}
    </PhantomStage>
  )
}
