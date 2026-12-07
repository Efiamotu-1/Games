import { serverNow } from '../../shared/serverTime'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import BackToLobbyButton from '../../arcade/BackToLobbyButton'
import RoomLeaderboard from '../../arcade/RoomLeaderboard'
import { leaveRoom } from '../../shared/roomApi'
import { saveTournamentLeaderboardEntry } from '../../shared/roomLeaderboard'
import type { Room } from '../../shared/types'
import { useNow } from '../../shared/useNow'
import { useRaceProgress } from '../../shared/useRaceProgress'
import HowToPlay from './HowToPlay'
import RedLightStage, { StagePanel } from './RedLightStage'
import { armAudio } from './audio'
import { progressOf } from './layout'
import { useLanePresence, type PeerState } from './presence'
import { fetchOwnRun, fetchRuns, finishRedLight, saveRun, startRedLight } from './redLightApi'
import {
  LANE_LENGTH,
  ROUND_SECONDS,
  compareRuns,
  emptyRun,
  formatSeconds,
  isRedLightPayload,
  isRunFor,
  newRedLightPayload,
  type RedLightPayload,
  type RunResult,
} from './rules'
import { emptyTrack, type Track } from './track'
import { runFrom, useRun, type RunState } from './useRun'
import { captureMouse } from './view'
import { inOrder, recordGameResult } from '../../shared/ranking'
import { hasHostControls } from '../../shared/hosting'

interface Props {
  room: Room
  selfId: string
  onExit: () => void
}

type RoomPlayer = Room['players'][number]

/**
 * How long after the round to wait for stragglers' results before closing the game anyway. The host goes first;
 * everyone else is the fallback, with enough slack that a fast device clock can't cut a round short.
 */
const HOST_GRACE_MS = 5000
const FALLBACK_GRACE_MS = 20000
/** How long a friend's catch is shown on the news ticker. */
const TICKER_MS = 4000
/** How long a player shows as "caught" to others after a catch. */
const CAUGHT_SHOWN_MS = 1600

export default function MultiplayerRedLight({ room, selfId, onExit }: Props) {
  const payload = isRedLightPayload(room.roundPayload) ? room.roundPayload : null

  function leave() {
    leaveRoom(selfId).catch(() => {})
    onExit()
  }

  if (room.status === 'finished') {
    return <FinalResults room={room} results={payload?.results ?? {}} selfId={selfId} onExit={leave} />
  }
  if (!payload || !room.startedAt) return <Notice text="Preparing the lane…" />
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
  payload: RedLightPayload
  startedAt: number
  selfId: string
  onExit: () => void
}

/** Restores this player's saved run before play, so a refresh can't hand back lives or erase a finish. */
function ResumeGate(props: MatchProps) {
  const { payload, selfId } = props
  const [saved, setSaved] = useState<{ run: RunResult | null } | null>(null)

  useEffect(() => {
    let cancelled = false
    let retry = 0
    function load() {
      fetchOwnRun(selfId, payload.seed)
        .then((run) => {
          if (!cancelled) setSaved({ run })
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

  return saved ? <Match {...props} saved={saved.run} /> : <Notice text="Syncing with the room…" />
}

interface FeedItem {
  id: number
  text: string
}

/**
 * Everyone runs one shared timeline measured from startedAt, so each device sees the same light at the same
 * moment without any client advancing the room. Positions travel over a broadcast channel; the database only
 * holds each player's saved run.
 */
function Match({ room, payload, startedAt, selfId, onExit, saved }: MatchProps & { saved: RunResult | null }) {
  const { seed } = payload
  const now = useNow(100, serverNow)
  const getT = useCallback(() => (serverNow() - startedAt) / 1000, [startedAt])
  const t = getT()
  const over = t >= ROUND_SECONDS
  // Players start side by side across the line, in the order they joined. Fixed when the match loads, so a friend
  // leaving later can't move everyone else back to the line.
  const [spawnX] = useState(() => {
    const seat = Math.max(0, room.players.findIndex((p) => p.id === selfId))
    return room.players.length < 2 ? 0 : -2.4 + (4.8 / (room.players.length - 1)) * seat
  })
  const track = useRef<Track>(emptyTrack(spawnX))
  const others = useMemo(() => room.players.filter((p) => p.id !== selfId), [room.players, selfId])

  // Saves are chained so an older state can never overwrite a newer one.
  const saving = useRef<Promise<unknown>>(Promise.resolve())
  const save = useCallback(
    (run: RunResult, finished: boolean) => {
      saving.current = saving.current
        .catch(() => {})
        .then(() => saveRun(room.code, selfId, run, finished))
        .catch(() => {})
      return saving.current
    },
    [room.code, selfId],
  )
  const resultOf = useCallback(
    (state: RunState): RunResult => ({
      seed,
      finishedAt: state.finishedAt,
      distance: Math.max(track.current.best, state.finishedAt !== null ? LANE_LENGTH : 0),
      catches: state.catches,
      lives: state.lives,
      out: state.out,
    }),
    [seed],
  )

  const announceRef = useRef<() => void>(() => {})
  const caughtAt = useRef(0)
  const lastAlert = useRef(0)
  const { run, current, caught, finished } = useRun(runFrom(saved), (next) => {
    if (next.alertId !== lastAlert.current) {
      lastAlert.current = next.alertId
      caughtAt.current = Date.now()
    }
    void save(resultOf(next), next.out || next.finishedAt !== null)
    announceRef.current()
  })

  const [feed, setFeed] = useState<FeedItem[]>([])
  const feedId = useRef(0)
  const namesRef = useRef(new Map<string, string>())
  useEffect(() => {
    namesRef.current = new Map(room.players.map((p) => [p.id, p.nickname]))
  }, [room.players])
  const onPeerCaught = useCallback((id: string) => {
    const item = { id: ++feedId.current, text: `${namesRef.current.get(id) ?? 'A friend'} was spotted!` }
    setFeed((items) => [...items.slice(-2), item])
    window.setTimeout(() => setFeed((items) => items.filter((x) => x.id !== item.id)), TICKER_MS)
  }, [])

  const { peers, announce } = useLanePresence({
    roomCode: room.code,
    selfId,
    track,
    onPeerCaught,
    local: () => {
      const state = current.current
      const stateName: PeerState =
        Date.now() - caughtAt.current < CAUGHT_SHOWN_MS ? 'caught' : state.out ? 'out' : state.finishedAt !== null ? 'done' : 'run'
      return { state: stateName, lives: state.lives }
    },
  })
  useEffect(() => {
    announceRef.current = announce
  }, [announce])

  // Puts the player on the board at the start, and saves their final distance when time runs out.
  const checkpoint = over ? 'over' : 'start'
  useEffect(() => {
    void save(resultOf(current.current), checkpoint === 'over' || current.current.out || current.current.finishedAt !== null)
  }, [checkpoint, save, resultOf, current])

  const progress = useRaceProgress(room.code)
  const allDone = room.players.every((p) => {
    const row = progress.find((x) => x.playerId === p.id)
    return row?.finished && isRunFor(row.result as unknown, seed)
  })
  const isHost = room.players.find((p) => p.id === selfId)?.isHost ?? false
  const grace = isHost ? HOST_GRACE_MS : FALLBACK_GRACE_MS
  const graceOver = now >= startedAt + ROUND_SECONDS * 1000 + grace
  // Everyone being done ends the game early; otherwise it ends a moment after the timer.
  const readyToClose = t >= 0 && (allDone || (over && graceOver))

  // Any client may close the game. The guard in finishRedLight lets only the first one record results.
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
        const results = await fetchRuns(room.code, seed)
        const won = await finishRedLight(room.code, { seed, results })
        if (!won) return
        recordGameResult(room, inOrder(rank(players.current, results))).catch(() => {})
        await Promise.all(
          rank(players.current, results).map((player, i) =>
            saveTournamentLeaderboardEntry({
              roomCode: room.code,
              gameId: room.gameId,
              playerId: player.id,
              nickname: player.nickname,
              placement: i + 1,
              roundsPlayed: 1,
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

  const active = t >= 0 && !over && !run.out && run.finishedAt === null
  const countdown = t < 0 ? Math.ceil(-t) : 0
  const standings = liveStandings(room.players, selfId, track.current, run, progress, seed, peers.current)

  return (
    <RedLightStage
      seed={seed}
      getT={getT}
      run={run}
      active={active}
      roundKey={0}
      spawnX={spawnX}
      track={track}
      onCaught={caught}
      onFinish={finished}
      onExit={onExit}
      peers={peers}
      others={others}
    >
      <Standings rows={standings} />
      <div className="pointer-events-none absolute top-36 left-8 z-40 space-y-1 font-mono text-xs tracking-widest text-red-300 uppercase">
        {feed.map((item) => (
          <p key={item.id} className="rounded bg-black/60 px-2 py-1">
            {item.text}
          </p>
        ))}
      </div>

      {t < 0 && (
        <StagePanel
          action={
            <>
              <p className="text-sm tracking-widest text-neutral-400 uppercase">
                The run starts in <span className="text-lg font-bold text-white tabular-nums">{countdown}</span>
              </p>
              <button
                onClick={() => {
                  armAudio()
                  captureMouse()
                }}
                className="w-full rounded-xl bg-violet-500 py-3 font-semibold text-white transition-colors hover:bg-violet-400"
              >
                Capture mouse and enable sound
              </button>
            </>
          }
        >
          <h1 className="text-2xl font-semibold tracking-tight">Red Light, Bodycam</h1>
          <HowToPlay mode="friends" />
        </StagePanel>
      )}
      {t >= 0 && t < 3 && (
        <p className="pointer-events-none absolute inset-x-0 top-1/3 z-40 text-center text-5xl font-bold tracking-[0.3em] uppercase">
          Go!
        </p>
      )}
      {(run.finishedAt !== null || run.out) && !over && (
        <p className="pointer-events-none absolute inset-x-0 bottom-24 z-40 px-4 text-center text-sm tracking-widest text-white/80 uppercase">
          {run.finishedAt !== null ? `You made it in ${formatSeconds(run.finishedAt)}.` : 'You are out.'} Watching the others…
        </p>
      )}
      {over && (
        <StagePanel>
          <p className="text-neutral-300 animate-pulse">Tallying the results…</p>
        </StagePanel>
      )}
    </RedLightStage>
  )
}

/* -------------------------------- Standings -------------------------------- */

interface Row {
  player: RoomPlayer
  you: boolean
  run: RunResult
  /** Shown when they have finished: their time. */
  note: string
}

/** Everyone's best-known state right now: saved runs from the database, topped up with live positions. */
function liveStandings(
  players: RoomPlayer[],
  selfId: string,
  own: Track,
  ownRun: RunState,
  progress: ReturnType<typeof useRaceProgress>,
  seed: number,
  peers: ReturnType<typeof useLanePresence>['peers']['current'],
): Row[] {
  const rows = players.map((player): Row => {
    const you = player.id === selfId
    const saved = progress.find((p) => p.playerId === player.id)?.result as unknown
    const base = isRunFor(saved, seed) ? saved : emptyRun(seed)
    const peer = peers.get(player.id)
    const run: RunResult = you
      ? {
          ...base,
          finishedAt: ownRun.finishedAt ?? base.finishedAt,
          catches: ownRun.catches,
          out: ownRun.out,
          distance: Math.max(own.best, base.distance),
        }
      : { ...base, distance: Math.max(base.distance, peer ? progressOf(peer.z) : 0) }
    return {
      player,
      you,
      run,
      note: run.finishedAt !== null ? formatSeconds(run.finishedAt) : run.out ? 'OUT' : `${Math.floor(run.distance)} m`,
    }
  })
  return rows.sort((a, b) => compareRuns(a.run, b.run) || (a.player.id < b.player.id ? -1 : 1))
}

function Standings({ rows }: { rows: Row[] }) {
  return (
    <ol className="pointer-events-none absolute top-28 right-8 z-30 hidden w-44 space-y-1 font-mono text-xs sm:block">
      {rows.map((row, i) => (
        <li key={row.player.id} className="flex items-center gap-2 rounded bg-black/55 px-2 py-1">
          <span className="w-3 text-right text-white/50">{i + 1}</span>
          <span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: row.player.color }} />
          <span className="min-w-0 flex-1 truncate">
            {row.player.nickname}
            {row.you && <span className="text-white/50"> (you)</span>}
          </span>
          <span className={`tabular-nums ${row.run.out ? 'text-red-400' : row.run.finishedAt !== null ? 'text-emerald-300' : ''}`}>
            {row.note}
          </span>
        </li>
      ))}
    </ol>
  )
}

/* ------------------------------ Final results ------------------------------ */

function rank(players: RoomPlayer[], results: Record<string, RunResult>): RoomPlayer[] {
  return [...players].sort((a, b) => compareRuns(results[a.id], results[b.id]) || (a.id < b.id ? -1 : 1))
}

function describe(run: RunResult | undefined): string {
  if (!run) return 'Did not run'
  if (run.finishedAt !== null) return `Extracted in ${formatSeconds(run.finishedAt)}`
  return `${run.out ? 'Out of lives' : "Time's up"} at ${Math.floor(run.distance)} m`
}

function FinalResults({
  room,
  results,
  selfId,
  onExit,
}: {
  room: Room
  results: Record<string, RunResult>
  selfId: string
  onExit: () => void
}) {
  const isHost = hasHostControls(room.players.find((p) => p.id === selfId))
  const [rematching, setRematching] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const ranked = rank(room.players, results)
  const winner = ranked[0]
  const winnerRun = winner ? results[winner.id] : undefined
  const anyFinished = ranked.some((p) => results[p.id]?.finishedAt !== null && results[p.id]?.finishedAt !== undefined)
  const tied = ranked.length > 1 && compareRuns(results[ranked[0].id], results[ranked[1].id]) === 0

  async function rematch() {
    setRematching(true)
    setError(null)
    try {
      await startRedLight(room.code, newRedLightPayload())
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
          <p className="text-sm text-neutral-500 uppercase tracking-widest">Red Light, Bodycam</p>
          {winner && (
            <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight">
              {tied
                ? "It's a tie at the top"
                : `🏆 ${winner.nickname} ${anyFinished ? 'escaped first' : 'got furthest'}${winner.id === selfId ? " — that's you!" : ''}`}
            </h1>
          )}
          {winnerRun && <p className="text-xs text-neutral-500">{describe(winnerRun)}</p>}
        </div>

        <ol className="space-y-2 rounded-2xl border border-neutral-800 bg-neutral-900/60 p-4 sm:p-5">
          {ranked.map((player, i) => {
            const run = results[player.id]
            return (
              <li key={player.id} className="flex items-center gap-3 text-sm">
                <span className="w-5 text-right text-xs text-neutral-500">{i + 1}</span>
                <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: player.color }} />
                <span className="min-w-0 flex-1 truncate">
                  {player.nickname}
                  {player.id === selfId && <span className="text-neutral-500"> (you)</span>}
                </span>
                <span className="text-right text-xs text-neutral-400">
                  {describe(run)}
                  {run && run.catches > 0 ? ` · caught ${run.catches}×` : ''}
                </span>
              </li>
            )
          })}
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
