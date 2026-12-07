import { serverNow } from '../../shared/serverTime'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import BackToLobbyButton from '../../arcade/BackToLobbyButton'
import RoomLeaderboard from '../../arcade/RoomLeaderboard'
import { leaveRoom } from '../../shared/roomApi'
import { saveTournamentLeaderboardEntry } from '../../shared/roomLeaderboard'
import type { Room } from '../../shared/types'
import { useNow } from '../../shared/useNow'
import { useRaceProgress } from '../../shared/useRaceProgress'
import { NO_SCENES, scenePool, useSceneBatch } from './scenes'
import type { SceneSpec } from './sceneSpec'
import HowToPlay from './HowToPlay'
import Interrogation, { DebriefCard } from './Interrogation'
import PhantomStage, { StagePanel } from './PhantomStage'
import { armAudio } from './audio'
import {
  INCIDENT_SECONDS,
  INTERROGATION_SECONDS,
  PHASE_SECONDS,
  ROUNDS,
  ROUND_SECONDS,
  emptyRecord,
  isPhantomPayload,
  isProgressFor,
  makeRound,
  newPhantomPayload,
  pointsFor,
  totalScore,
  type PhantomPayload,
  type Phase,
  type Records,
} from './incident'
import { fetchOwnRecords, fetchScores, finishPhantom, saveProgress, startPhantom } from './phantomApi'
import { recordGameResult } from '../../shared/ranking'
import { hasHostControls } from '../../shared/hosting'

interface Props {
  room: Room
  selfId: string
  onExit: () => void
}

type RoomPlayer = Room['players'][number]

/**
 * How long after the last round to wait for stragglers' scores before closing the game anyway. The host goes
 * first; everyone else is the fallback, with enough slack that a fast device clock can't cut a game short.
 */
const HOST_GRACE_MS = 5000
const FALLBACK_GRACE_MS = 20000

export default function MultiplayerPhantom({ room, selfId, onExit }: Props) {
  const payload = isPhantomPayload(room.roundPayload) ? room.roundPayload : null

  function leave() {
    leaveRoom(selfId).catch(() => {})
    onExit()
  }

  if (room.status === 'finished') {
    return <FinalResults room={room} totals={payload?.totals ?? {}} selfId={selfId} onExit={leave} />
  }
  if (!payload || !room.startedAt) return <Notice text="Preparing the incident…" />
  return (
    <SceneGate
      key={`${payload.seed}-${room.startedAt}`}
      room={room}
      payload={payload}
      startedAt={room.startedAt}
      selfId={selfId}
      onExit={leave}
    />
  )
}

/** Waits for the exact AI-written scenes the host pinned, so every device builds the same game. */
function SceneGate(props: MatchProps) {
  const batch = useSceneBatch(props.payload.batch)
  const generated = batch.status === 'ready' ? batch.scenes : NO_SCENES
  const pool = useMemo(() => scenePool(generated), [generated])
  if (batch.status === 'loading') return <Notice text="Setting the scene…" />
  if (batch.status === 'error') {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-4 px-4 text-center">
        <p className="text-neutral-300">Couldn&apos;t load this game&apos;s scenes.</p>
        <button onClick={batch.retry} className="rounded-xl bg-violet-500 px-5 py-2 text-sm font-semibold text-white hover:bg-violet-400">
          Try again
        </button>
      </div>
    )
  }
  return <ResumeGate {...props} pool={pool} />
}

function Notice({ text }: { text: string }) {
  return (
    <div className="min-h-screen flex items-center justify-center px-4">
      <p className="text-neutral-400 animate-pulse">{text}</p>
    </div>
  )
}

interface MatchProps {
  room: Room
  payload: PhantomPayload
  startedAt: number
  selfId: string
  onExit: () => void
}

/** Restores this player's saved answers before play, so a refresh can't let them answer a question twice. */
function ResumeGate(props: MatchProps & { pool: SceneSpec[] }) {
  const { payload, selfId } = props
  const [saved, setSaved] = useState<Records | null>(null)

  useEffect(() => {
    let cancelled = false
    let retry = 0
    function load() {
      fetchOwnRecords(selfId, payload.seed)
        .then((records) => {
          if (!cancelled) setSaved(records)
        })
        .catch(() => {
          if (!cancelled) retry = window.setTimeout(load, 1000)
        })
    }
    load()
    return () => {
      cancelled = true
      window.clearTimeout(retry)
    }
  }, [selfId, payload.seed])

  return saved ? <Match {...props} saved={saved} /> : <Notice text="Syncing with the room…" />
}

/** Where in the shared timeline a moment falls. */
function whereIs(elapsed: number): { round: number; phase: Phase | 'waiting'; left: number } {
  if (elapsed < 0 || elapsed >= ROUNDS * ROUND_SECONDS) return { round: Math.min(ROUNDS - 1, Math.max(0, Math.floor(elapsed / ROUND_SECONDS))), phase: 'waiting', left: 0 }
  const round = Math.floor(elapsed / ROUND_SECONDS)
  let within = elapsed - round * ROUND_SECONDS
  for (const phase of ['incident', 'interrogation', 'debrief'] as const) {
    if (within < PHASE_SECONDS[phase]) return { round, phase, left: PHASE_SECONDS[phase] - within }
    within -= PHASE_SECONDS[phase]
  }
  return { round, phase: 'debrief', left: 0 }
}

/**
 * The game runs on one shared timeline measured from startedAt, so every player sees the same incident at the
 * same moment, with the same questions, and no client has to advance the room.
 */
function Match({ room, payload, startedAt, selfId, onExit, saved, pool }: MatchProps & { saved: Records; pool: SceneSpec[] }) {
  const { seed } = payload
  const now = useNow(100, serverNow)
  const elapsed = (now - startedAt) / 1000
  const over = elapsed >= ROUNDS * ROUND_SECONDS
  const place = whereIs(elapsed)
  const round = useMemo(() => makeRound(seed, place.round, pool), [seed, place.round, pool])

  // The scene clock follows the shared timeline: live while recording, held still while interrogated, replayed after.
  const getT = useCallback(() => {
    const e = (serverNow() - startedAt) / 1000
    if (e < 0 || e >= ROUNDS * ROUND_SECONDS) return 0
    const within = e % ROUND_SECONDS
    if (within < INCIDENT_SECONDS) return within
    if (within < INCIDENT_SECONDS + INTERROGATION_SECONDS) return INCIDENT_SECONDS
    return Math.min(INCIDENT_SECONDS, within - INCIDENT_SECONDS - INTERROGATION_SECONDS)
  }, [startedAt])

  // Saves are chained so an older state can never overwrite a newer one.
  const saving = useRef<Promise<unknown>>(Promise.resolve())
  const save = useCallback(
    (records: Records, finished: boolean) => {
      const progress = { seed, records, score: totalScore(records) }
      saving.current = saving.current
        .catch(() => {})
        .then(() => saveProgress(room.code, selfId, progress, finished))
        .catch(() => {})
      return saving.current
    },
    [seed, room.code, selfId],
  )

  const [records, setRecords] = useState<Records>(saved)
  const recordsRef = useRef(records)
  const answer = useCallback(
    (question: number, option: number, left: number) => {
      const current = recordsRef.current
      const existing = current[place.round] ?? emptyRecord()
      if (existing.picks[question] >= 0) return
      const picks = [...existing.picks]
      const points = [...existing.points]
      picks[question] = option
      points[question] = pointsFor(option === round.questions[question].correct, left)
      const next = { ...current, [place.round]: { picks, points } }
      recordsRef.current = next
      setRecords(next)
      void save(next, false)
    },
    [place.round, round, save],
  )

  // Puts the player on the board at the start, and retries any dropped save at each debrief and at the end.
  const checkpoint = over ? 'over' : place.phase === 'debrief' ? `debrief-${place.round}` : 'start'
  useEffect(() => {
    void save(recordsRef.current, checkpoint === 'over')
  }, [checkpoint, save])

  const progress = useRaceProgress(room.code)
  const live = useMemo(() => {
    const result: Record<string, { score: number; answered: number }> = {}
    for (const p of progress) {
      const own = p.result as unknown
      if (isProgressFor(own, seed)) {
        result[p.playerId] = { score: own.score, answered: (own.records[place.round]?.picks ?? []).filter((x) => x >= 0).length }
      }
    }
    return result
  }, [progress, seed, place.round])

  const score = totalScore(records)
  const answeredNow = (records[place.round]?.picks ?? []).filter((x) => x >= 0).length
  const standings = { ...live, [selfId]: { score, answered: answeredNow } }

  const allDone = room.players.every((p) => {
    const row = progress.find((x) => x.playerId === p.id)
    return row?.finished && isProgressFor(row.result as unknown, seed)
  })
  const isHost = room.players.find((p) => p.id === selfId)?.isHost ?? false
  const grace = isHost ? HOST_GRACE_MS : FALLBACK_GRACE_MS
  const graceOver = now >= startedAt + ROUNDS * ROUND_SECONDS * 1000 + grace
  const readyToClose = over && (allDone || graceOver)

  // Any client may close the game. The guard in finishPhantom lets only the first one record results.
  const closing = useRef(false)
  const players = useRef(room.players)
  useEffect(() => {
    players.current = room.players
  }, [room.players])
  useEffect(() => {
    if (!readyToClose || closing.current) return
    closing.current = true
    ;(async () => {
      try {
        await saving.current
        const totals = await fetchScores(room.code, seed)
        const won = await finishPhantom(room.code, { seed, totals })
        if (!won) return
        recordGameResult(room, rank(players.current, totals).map((player) => ({ player, score: totals[player.id] ?? 0 }))).catch(() => {})
        await Promise.all(
          rank(players.current, totals).map((player, i) =>
            saveTournamentLeaderboardEntry({
              roomCode: room.code,
              gameId: room.gameId,
              playerId: player.id,
              nickname: player.nickname,
              placement: i + 1,
              roundsPlayed: ROUNDS,
              mode: room.mode,
            }).catch(() => {}),
          ),
        )
      } catch {
        // Try again shortly.
        window.setTimeout(() => (closing.current = false), 2000)
      }
    })()
  // The room details used here don't change during a game.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [readyToClose, now, room.code, room.gameId, room.mode, seed])

  const record = records[place.round] ?? emptyRecord()
  const phase = over ? 'waiting' : place.phase

  return (
    <PhantomStage
      scene={round.scene}
      incident={round.incident}
      getT={getT}
      phase={phase}
      secondsLeft={place.left}
      round={place.round + 1}
      score={score}
      onExit={onExit}
    >
      {phase !== 'waiting' && <Standings players={room.players} scores={standings} selfId={selfId} showAnswered={phase === 'interrogation'} />}

      {phase === 'interrogation' && (
        <Interrogation questions={round.questions} picks={record.picks} secondsLeft={place.left} score={score} detective={round.scene.detective} onAnswer={answer} />
      )}
      {phase === 'debrief' && <DebriefCard questions={round.questions} record={record} />}

      {elapsed < 0 && (
        <StagePanel
          action={
            <>
              <p className="text-sm tracking-widest text-neutral-400 uppercase">
                The first incident starts in <span className="text-lg font-bold text-white tabular-nums">{Math.ceil(-elapsed)}</span>
              </p>
              <button
                onClick={armAudio}
                className="w-full rounded-xl bg-violet-500 py-3 font-semibold text-white transition-colors hover:bg-violet-400"
              >
                Enable sound
              </button>
            </>
          }
        >
          <h1 className="text-2xl font-semibold tracking-tight">Phantom Witness</h1>
          <HowToPlay mode="friends" />
        </StagePanel>
      )}
      {over && (
        <StagePanel>
          <p className="text-neutral-300 animate-pulse">Tallying the final standings…</p>
        </StagePanel>
      )}
    </PhantomStage>
  )
}

/* -------------------------------- Standings -------------------------------- */

function rank(players: RoomPlayer[], totals: Record<string, number>): RoomPlayer[] {
  return [...players].sort((a, b) => (totals[b.id] ?? 0) - (totals[a.id] ?? 0) || (a.id < b.id ? -1 : 1))
}

/** Everyone's score, and during the interrogation how many of this round's questions they have answered. */
function Standings({
  players,
  scores,
  selfId,
  showAnswered,
}: {
  players: RoomPlayer[]
  scores: Record<string, { score: number; answered: number }>
  selfId: string
  showAnswered: boolean
}) {
  const totals = Object.fromEntries(Object.entries(scores).map(([id, s]) => [id, s.score]))
  return (
    <ol className="pointer-events-none absolute top-36 right-8 z-50 hidden w-52 space-y-1 font-mono text-xs sm:block">
      {rank(players, totals).map((player, i) => {
        const entry = scores[player.id]
        return (
          <li key={player.id} className="flex items-center gap-2 rounded bg-black/60 px-2 py-1">
            <span className="w-3 text-right text-white/50">{i + 1}</span>
            <span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: player.color }} />
            <span className="min-w-0 flex-1 truncate">
              {player.nickname}
              {player.id === selfId && <span className="text-white/50"> (you)</span>}
            </span>
            {showAnswered && (
              <span aria-label={`${entry?.answered ?? 0} of 3 answered`} className="tracking-widest text-amber-300">
                {'●'.repeat(entry?.answered ?? 0)}
                <span className="text-white/25">{'●'.repeat(3 - (entry?.answered ?? 0))}</span>
              </span>
            )}
            <span className="w-10 text-right tabular-nums">{entry?.score ?? 0}</span>
          </li>
        )
      })}
    </ol>
  )
}

/* ------------------------------ Final results ------------------------------ */

function FinalResults({
  room,
  totals,
  selfId,
  onExit,
}: {
  room: Room
  totals: Record<string, number>
  selfId: string
  onExit: () => void
}) {
  const isHost = hasHostControls(room.players.find((p) => p.id === selfId))
  const [rematching, setRematching] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const ranked = rank(room.players, totals)
  const winner = ranked[0]
  const tied = ranked.filter((p) => (totals[p.id] ?? 0) === (totals[winner?.id] ?? 0)).length > 1

  async function rematch() {
    setRematching(true)
    setError(null)
    try {
      await startPhantom(room.code, newPhantomPayload())
    } catch {
      setError('Could not start a new game. Try again.')
    } finally {
      setRematching(false)
    }
  }

  return (
    <div className="min-h-screen flex flex-col items-center px-4 py-6 sm:py-10">
      <main className="w-full max-w-2xl flex-1 space-y-6 animate-pop-in">
        <div className="text-center space-y-2">
          <p className="text-sm text-neutral-500 uppercase tracking-widest">Phantom Witness · final standings</p>
          {winner && (
            <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight">
              {tied ? "It's a tie at the top" : `🏆 ${winner.nickname} is the best witness${winner.id === selfId ? " — that's you!" : ''}`}
            </h1>
          )}
          <p className="text-xs text-neutral-500">{ROUNDS} incidents</p>
        </div>

        <ol className="space-y-2 rounded-2xl border border-neutral-800 bg-neutral-900/60 p-4 sm:p-5">
          {ranked.map((player, i) => (
            <li key={player.id} className="flex items-center gap-3 text-sm">
              <span className="w-5 text-right text-xs text-neutral-500">{i + 1}</span>
              <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: player.color }} />
              <span className="min-w-0 flex-1 truncate">
                {player.nickname}
                {player.id === selfId && <span className="text-neutral-500"> (you)</span>}
              </span>
              <span className="font-semibold tabular-nums">{totals[player.id] ?? 0}</span>
            </li>
          ))}
        </ol>

        <RoomLeaderboard roomCode={room.code} />

        {error && <p className="text-center text-sm text-rose-300">{error}</p>}
        <div className="flex flex-col gap-3 sm:flex-row">
          {isHost && (
            <button
              onClick={rematch}
              disabled={rematching}
              className="flex-1 rounded-xl border border-neutral-700 py-3 text-sm font-medium transition-colors hover:border-neutral-500 disabled:opacity-50"
            >
              {rematching ? 'Starting…' : 'Play again'}
            </button>
          )}
          <BackToLobbyButton room={room} selfId={selfId} />
          <button
            onClick={onExit}
            className="flex-1 rounded-2xl bg-violet-500 py-3 font-semibold text-white transition-colors hover:bg-violet-400"
          >
            Leave room
          </button>
        </div>
      </main>
    </div>
  )
}
