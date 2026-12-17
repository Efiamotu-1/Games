import { useEffect, useRef, useState } from 'react'
import BackToLobbyButton from '../../arcade/BackToLobbyButton'
import { hasHostControls } from '../../shared/hosting'
import { recordGameResult } from '../../shared/ranking'
import { leaveRoom } from '../../shared/roomApi'
import { serverNow, syncServerTime } from '../../shared/serverTime'
import { useNow } from '../../shared/useNow'
import { useRaceProgress } from '../../shared/useRaceProgress'
import type { Room } from '../../shared/types'
import type { MultiplayerGameProps } from '../registry'
import RaceCountdown, { isCountingDown } from '../typing-wars/RaceCountdown'
import {
  NEW_RUN,
  fetchOwnRun,
  finishTimedRun,
  isRunFor,
  isTimedPayload,
  newTimedPayload,
  runScore,
  saveRun,
  startTimedRun,
  type Board,
  type TimedRun,
} from './runApi'

/** After time is up, how long the others' final results get to arrive before the game closes without them. */
const GRACE_MS = 6000

interface Config<M extends { seconds: number }> {
  title: string
  hint: string
  unit: string
  toMode: (mode: Record<string, unknown>) => M
  Board: Board<M>
}

/** A room playing a timed game: the same puzzles for everyone, live standings, most points wins. */
export default function makeTimedMatch<M extends { seconds: number }>(config: Config<M>) {
  const { title, hint, unit, toMode, Board: BoardComponent } = config

  function Match({ room, seed, startedAt, selfId, onExit }: MultiplayerGameProps & { seed: number; startedAt: number }) {
    const mode = toMode(room.mode)
    const progress = useRaceProgress(room.code)
    const isHost = hasHostControls(room.players.find((p) => p.id === selfId))
    const finished = room.status === 'finished'
    const [mine, setMine] = useState<TimedRun | null>(null)
    const [initial, setInitial] = useState<TimedRun | null>(null)
    const [error, setError] = useState<string | null>(null)
    const now = useNow(500, serverNow)
    const endsAt = startedAt + mode.seconds * 1000

    useEffect(() => {
      void syncServerTime()
      let cancelled = false
      fetchOwnRun(selfId, seed)
        .catch(() => null)
        .then((saved) => {
          if (cancelled) return
          const run: TimedRun = saved ?? NEW_RUN
          setInitial(run)
          setMine(run)
          if (!saved && room.status === 'in-game') saveRun(room.code, selfId, seed, NEW_RUN).catch(() => {})
        })
      return () => {
        cancelled = true
      }
      // Once per game.
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [seed, selfId])

    const rows = room.players
      .map((player) => {
        const saved = progress.find((p) => p.playerId === player.id)?.result
        const stored: TimedRun | null = isRunFor(saved, seed) ? saved : null
        // This device is ahead of the database for its own run.
        const run = (player.id === selfId ? mine : stored) ?? NEW_RUN
        return { player, run, saved: !!stored, score: runScore(run) }
      })
      .sort((a, b) => b.score - a.score)

    // The game closes once everyone has finished, or shortly after time is up for those who never reported back.
    // The host does it; anyone else covers if the host has not.
    const allDone = rows.length > 0 && rows.every((r) => r.run.done && (r.saved || r.player.id === selfId))
    const lateEnough = now > endsAt + GRACE_MS
    useEffect(() => {
      if (finished || !(allDone || lateEnough)) return
      const id = window.setTimeout(() => finishTimedRun(room.code).catch(() => {}), isHost ? 800 : 4000)
      return () => window.clearTimeout(id)
    }, [finished, allDone, lateEnough, isHost, room.code])

    // Add the game to the room's ranking. Every device may try; it is recorded once.
    const recorded = useRef(false)
    useEffect(() => {
      if (!finished || recorded.current) return
      // Wait for every player's saved run, so nobody is ranked as not having played; but not for ever.
      if (!rows.every((r) => r.saved) && serverNow() < endsAt + GRACE_MS + 4000) return
      recorded.current = true
      recordGameResult(room, rows).catch(() => {})
    })

    function save(run: TimedRun) {
      setMine(run)
      setError(null)
      saveRun(room.code, selfId, seed, run).catch(() => setError('Could not save your progress. Check your connection.'))
    }

    function leave() {
      leaveRoom(selfId).catch(() => {})
      onExit()
    }

    const top = rows[0]
    const tied = rows.length > 1 && rows[1].score === top.score
    const playing = !finished && initial && mine && !mine.done

    return (
      <div className="min-h-screen flex flex-col items-center px-4 py-8">
        <header className="w-full max-w-md flex items-center justify-between mb-6">
          <p className="text-sm font-semibold tracking-tight">{title}</p>
          {!finished && (
            <button onClick={leave} className="text-sm text-neutral-500 hover:text-neutral-300">
              ← Leave
            </button>
          )}
        </header>

        <main className="w-full max-w-md space-y-6 pb-24">
          {finished ? (
            <div className="text-center space-y-1 animate-pop-in">
              <p className="text-sm uppercase tracking-widest text-neutral-500">Game over</p>
              <h1 className="text-2xl font-semibold">{top.run.points <= 0 ? 'Thanks for playing! 🎉' : tied ? "It's a tie! 🤝" : `${top.player.nickname} wins! 🎉`}</h1>
            </div>
          ) : !initial || !mine ? (
            <p className="text-center text-neutral-400 animate-pulse">Loading…</p>
          ) : mine.done ? (
            <p className="text-center text-lg">
              You scored {mine.points} {unit}. <span className="text-neutral-400">Waiting for the others…</span>
            </p>
          ) : null}

          {playing && <BoardComponent seed={seed} startedAt={startedAt} mode={mode} initial={initial} onProgress={save} onDone={save} />}

          {error && <p className="text-center text-sm text-rose-400">{error}</p>}

          <div className="space-y-2">
            {rows.map(({ player, run }, i) => (
              <div
                key={player.id}
                className={`flex items-center gap-3 rounded-xl border border-neutral-800 bg-neutral-900/40 px-4 py-2.5 text-sm ${
                  player.id === selfId ? 'ring-1 ring-violet-400/40' : ''
                }`}
              >
                <span className="w-4 text-neutral-500 tabular-nums">{i + 1}</span>
                <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: player.color }} />
                <span className="min-w-0 flex-1 truncate font-medium">{player.nickname}</span>
                {!finished && run.done && <span className="text-xs text-neutral-500">done</span>}
                <span className="tabular-nums text-neutral-300">
                  {run.points} {unit}
                </span>
              </div>
            ))}
          </div>

          {finished && <Actions room={room} selfId={selfId} isHost={isHost} onLeave={leave} />}
        </main>
      </div>
    )
  }

  return function TimedMatch({ room, selfId, onExit }: MultiplayerGameProps) {
    const [, forceTick] = useState(0)
    const payload = isTimedPayload(room.roundPayload) ? room.roundPayload : null

    if (!payload || !room.startedAt) {
      return (
        <div className="min-h-screen flex items-center justify-center px-4">
          <p className="text-neutral-400 animate-pulse">Shuffling…</p>
        </div>
      )
    }
    if (room.status !== 'finished' && isCountingDown(room.startedAt)) {
      return <RaceCountdown startedAt={room.startedAt} label={title} hint={hint} onDone={() => forceTick((n) => n + 1)} />
    }
    return <Match key={`${payload.seed}:${room.startedAt}`} room={room} seed={payload.seed} startedAt={room.startedAt} selfId={selfId} onExit={onExit} />
  }
}

function Actions({ room, selfId, isHost, onLeave }: { room: Room; selfId: string; isHost: boolean; onLeave: () => void }) {
  const [busy, setBusy] = useState(false)
  return (
    <div className="flex flex-col gap-3">
      {isHost && (
        <button
          onClick={() => {
            setBusy(true)
            startTimedRun(room.code, newTimedPayload()).catch(() => setBusy(false))
          }}
          disabled={busy}
          className="w-full rounded-xl border border-neutral-700 py-3 text-sm font-medium hover:border-neutral-500 disabled:opacity-50"
        >
          {busy ? 'Starting…' : 'Play again'}
        </button>
      )}
      <div className="flex gap-3">
        <BackToLobbyButton room={room} selfId={selfId} />
        <button onClick={onLeave} className="flex-1 rounded-2xl bg-violet-500 py-3 font-semibold text-white hover:bg-violet-400">
          Leave room
        </button>
      </div>
    </div>
  )
}
