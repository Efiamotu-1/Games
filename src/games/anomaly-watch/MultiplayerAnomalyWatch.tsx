import { serverNow } from '../../shared/serverTime'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import BackToLobbyButton from '../../arcade/BackToLobbyButton'
import RoomLeaderboard from '../../arcade/RoomLeaderboard'
import { leaveRoom } from '../../shared/roomApi'
import { saveTournamentLeaderboardEntry } from '../../shared/roomLeaderboard'
import type { Room } from '../../shared/types'
import { useRaceProgress } from '../../shared/useRaceProgress'
import AnomalyStage, { StagePanel } from './AnomalyStage'
import HowToPlay from './HowToPlay'
import {
  fetchAnomalyScores,
  fetchOwnRecords,
  finishAnomalyGame,
  isProgressFor,
  saveAnomalyProgress,
  startAnomalyWatch,
} from './anomalyApi'
import { useNow } from '../../shared/useNow'
import { useReports } from './hooks'
import {
  PHASE_ORDER,
  PHASE_SECONDS,
  SHIFTS,
  SHIFT_SECONDS,
  isAnomalyPayload,
  newAnomalyPayload,
  totalScore,
  type AnomalyPayload,
  type Phase,
  type Records,
} from './rules'
import { captureMouse } from './view'
import { recordGameResult } from '../../shared/ranking'
import { hasHostControls } from '../../shared/hosting'
import { play } from '../../shared/effects'

interface Props {
  room: Room
  selfId: string
  onExit: () => void
}

/**
 * How long after the last shift to wait for stragglers' scores before closing the game anyway. The host goes
 * first; everyone else is the fallback, with enough slack that a fast device clock can't cut a match short.
 */
const HOST_GRACE_MS = 5000
const FALLBACK_GRACE_MS = 20000

export default function MultiplayerAnomalyWatch({ room, selfId, onExit }: Props) {
  const payload = isAnomalyPayload(room.roundPayload) ? room.roundPayload : null

  function leave() {
    leaveRoom(selfId).catch(() => {})
    onExit()
  }

  if (room.status === 'finished') {
    return <FinalResults room={room} totals={payload?.totals ?? {}} selfId={selfId} onExit={leave} />
  }
  if (!payload || !room.startedAt) {
    return <Notice text="Preparing the patrol…" />
  }
  return (
    <ResumeGate
      key={`${payload.seed}-${room.startedAt}`}
      room={room}
      payload={payload}
      startedAt={room.startedAt}
      selfId={selfId}
      onExit={leave}
    />
  )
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
  payload: AnomalyPayload
  startedAt: number
  selfId: string
  onExit: () => void
}

/** Restores this player's saved reports before play, so a refresh cannot lose or double-count them. */
function ResumeGate(props: MatchProps) {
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

/**
 * The match runs on one shared timeline measured from startedAt, so every player sees the same seeded shift
 * at the same moment without any client having to advance the room.
 */
function Match({ room, payload, startedAt, selfId, onExit, saved }: MatchProps & { saved: Records }) {
  const { seed } = payload
  const now = useNow(100, serverNow)
  const elapsed = (now - startedAt) / 1000
  const over = elapsed >= SHIFTS * SHIFT_SECONDS

  const shift = Math.min(SHIFTS, Math.max(1, Math.floor(elapsed / SHIFT_SECONDS) + 1))
  let phase: Phase | 'waiting' = 'waiting'
  let phaseEndsAt = startedAt
  if (elapsed >= 0 && !over) {
    let end = (shift - 1) * SHIFT_SECONDS
    for (const candidate of PHASE_ORDER) {
      end += PHASE_SECONDS[candidate]
      if (elapsed < end) {
        phase = candidate
        phaseEndsAt = startedAt + end * 1000
        break
      }
    }
  }

  // Saves are chained so an older state can never overwrite a newer one.
  const saving = useRef<Promise<unknown>>(Promise.resolve())
  const save = useCallback(
    (records: Records, finished: boolean) => {
      const progress = { seed, records, score: totalScore(seed, records) }
      saving.current = saving.current
        .catch(() => {})
        .then(() => saveAnomalyProgress(room.code, selfId, progress, finished))
        .catch(() => {})
      return saving.current
    },
    [seed, room.code, selfId],
  )

  const { records, report, feedback } = useReports(
    seed,
    phase === 'report' ? { shift, endsAt: phaseEndsAt } : null,
    saved,
    (next) => save(next, false),
  )

  const recordsRef = useRef(records)
  useEffect(() => {
    recordsRef.current = records
  }, [records])

  // Puts the player on the board at the start, and retries any dropped save at each debrief.
  // The camera cutting out, and each report's verdict.
  useEffect(() => {
    if (phase === 'glitch') play('static')
  }, [phase])
  useEffect(() => {
    if (feedback) play(feedback.outcome === 'false' ? 'wrong' : 'right')
  }, [feedback])

  const checkpoint = over ? 'over' : phase === 'debrief' ? `debrief-${shift}` : 'start'
  useEffect(() => {
    save(recordsRef.current, checkpoint === 'over')
  }, [checkpoint, save])

  const progress = useRaceProgress(room.code)
  const scores = useMemo(() => {
    const result: Record<string, number> = {}
    for (const p of progress) {
      const own = p.result as unknown
      if (isProgressFor(own, seed)) result[p.playerId] = own.score
    }
    return result
  }, [progress, seed])

  const allDone = room.players.every((p) => {
    const row = progress.find((x) => x.playerId === p.id)
    return row?.finished && isProgressFor(row.result as unknown, seed)
  })
  const isHost = room.players.find((p) => p.id === selfId)?.isHost ?? false
  const grace = isHost ? HOST_GRACE_MS : FALLBACK_GRACE_MS
  const graceOver = now >= startedAt + SHIFTS * SHIFT_SECONDS * 1000 + grace
  const readyToClose = over && (allDone || graceOver)

  // Any client may close the game. The guard in finishAnomalyGame lets only the first one record results.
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
        const totals = await fetchAnomalyScores(room.code, seed)
        const won = await finishAnomalyGame(room.code, { seed, totals })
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
              roundsPlayed: SHIFTS,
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

  const score = totalScore(seed, records)

  return (
    <AnomalyStage
      seed={seed}
      shift={shift}
      phase={phase}
      secondsLeft={Math.max(0, (phaseEndsAt - now) / 1000)}
      record={records[shift]}
      score={score}
      feedback={feedback}
      onReport={report}
      onExit={onExit}
      debriefExtra={
        <div className="mt-3 border-t border-white/15 pt-3">
          <Standings players={room.players} scores={{ ...scores, [selfId]: score }} selfId={selfId} />
        </div>
      }
    >
      {elapsed < 0 && (
        <StagePanel
          action={
            <>
              <p className="text-sm tracking-widest text-neutral-400 uppercase">
                First patrol starts in{' '}
                <span className="text-lg font-bold text-white tabular-nums">{Math.ceil(-elapsed)}</span>
              </p>
              <button
                onClick={captureMouse}
                className="w-full rounded-xl bg-violet-500 py-3 font-semibold text-white transition-colors hover:bg-violet-400"
              >
                Capture mouse
              </button>
            </>
          }
        >
          <h1 className="text-2xl font-semibold tracking-tight">Anomaly Watch</h1>
          <HowToPlay mode="friends" />
        </StagePanel>
      )}
      {over && (
        <StagePanel>
          <p className="text-neutral-300 animate-pulse">Tallying the final standings…</p>
        </StagePanel>
      )}
    </AnomalyStage>
  )
}

function rank(players: Room['players'], totals: Record<string, number>): Room['players'] {
  return [...players].sort((a, b) => (totals[b.id] ?? 0) - (totals[a.id] ?? 0) || (a.id < b.id ? -1 : 1))
}

function Standings({ players, scores, selfId }: { players: Room['players']; scores: Record<string, number>; selfId: string }) {
  return (
    <ol className="space-y-1 text-left text-sm">
      {rank(players, scores).map((player, i) => (
        <li key={player.id} className="flex items-center gap-2">
          <span className="w-4 text-right text-xs text-neutral-500">{i + 1}</span>
          <span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: player.color }} />
          <span className="min-w-0 flex-1 truncate">
            {player.nickname}
            {player.id === selfId && <span className="text-neutral-500"> (you)</span>}
          </span>
          <span className="font-semibold tabular-nums">{scores[player.id] ?? 0}</span>
        </li>
      ))}
    </ol>
  )
}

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
      await startAnomalyWatch(room.code, newAnomalyPayload())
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
          <p className="text-sm text-neutral-500 uppercase tracking-widest">Final standings</p>
          {winner && (
            <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight">
              {tied ? "It's a tie at the top" : `🏆 ${winner.nickname} wins${winner.id === selfId ? " — that's you!" : ''}`}
            </h1>
          )}
          <p className="text-xs text-neutral-500">{SHIFTS} shifts played</p>
        </div>

        <div className="rounded-2xl border border-neutral-800 bg-neutral-900/60 p-4 sm:p-5">
          <Standings players={room.players} scores={totals} selfId={selfId} />
        </div>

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
