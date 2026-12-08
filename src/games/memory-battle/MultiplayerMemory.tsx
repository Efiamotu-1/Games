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
  fetchOwnRun,
  finishMemoryBattle,
  isMemoryPayload,
  isRunFor,
  newMemoryPayload,
  saveRun,
  startMemoryBattle,
} from './memoryApi'
import MemoryRun from './MemoryRun'
import { NEW_RUN, isRunOver, runScore, toMemoryMode, type RunState } from './rules'

/** Longer than any one level takes. A player silent this long has gone, and the others stop waiting. */
const SILENT_MS = 90_000

export default function MultiplayerMemory({ room, selfId, onExit }: MultiplayerGameProps) {
  const [, forceTick] = useState(0)
  const payload = isMemoryPayload(room.roundPayload) ? room.roundPayload : null

  if (!payload || !room.startedAt) {
    return (
      <div className="min-h-screen flex items-center justify-center px-4">
        <p className="text-neutral-400 animate-pulse">Shuffling…</p>
      </div>
    )
  }
  if (room.status !== 'finished' && isCountingDown(room.startedAt)) {
    return <RaceCountdown startedAt={room.startedAt} label="Memory Battle" hint="Get ready to remember…" onDone={() => forceTick((n) => n + 1)} />
  }
  return <Match key={payload.seed} room={room} seed={payload.seed} selfId={selfId} onExit={onExit} />
}

function Match({ room, seed, selfId, onExit }: MultiplayerGameProps & { seed: number }) {
  const mode = toMemoryMode(room.mode)
  const progress = useRaceProgress(room.code)
  const isHost = hasHostControls(room.players.find((p) => p.id === selfId))
  const finished = room.status === 'finished'
  /** This player's run, once loaded. A reload carries on from here instead of starting with full lives. */
  const [mine, setMine] = useState<RunState | null>(null)
  const [initial, setInitial] = useState<RunState | null>(null)
  const [error, setError] = useState<string | null>(null)
  useNow(1000)

  useEffect(() => {
    void syncServerTime()
    let cancelled = false
    fetchOwnRun(selfId, seed)
      .catch(() => null)
      .then((saved) => {
        if (cancelled) return
        const run: RunState = saved ?? NEW_RUN
        setInitial(run)
        setMine(run)
        if (!saved && room.status === 'in-game') saveRun(room.code, selfId, seed, NEW_RUN, false).catch(() => {})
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
      const stored: RunState | null = isRunFor(saved, seed) ? saved : null
      // This device is ahead of the database for its own run.
      const run = (player.id === selfId ? mine : stored) ?? NEW_RUN
      const heardAt = isRunFor(saved, seed) ? saved.at : room.startedAt!
      const out = isRunOver(run, mode.lives)
      const gone = player.id !== selfId && !out && serverNow() - heardAt > SILENT_MS
      return { player, run, out, gone, saved: !!stored, score: runScore(run) }
    })
    .sort((a, b) => b.score - a.score)

  // The game closes once everyone is out. The host does it; anyone else covers if the host has not.
  const everyoneDone = rows.length > 0 && rows.every((r) => r.gone || (r.out && (r.saved || r.player.id === selfId)))
  useEffect(() => {
    if (finished || !everyoneDone) return
    const id = window.setTimeout(() => finishMemoryBattle(room.code).catch(() => {}), isHost ? 800 : 4000)
    return () => window.clearTimeout(id)
  }, [finished, everyoneDone, isHost, room.code])

  // Add the game to the room's ranking. Every device may try; it is recorded once.
  const recorded = useRef(false)
  useEffect(() => {
    // Wait until every player's saved run has arrived, so nobody is ranked as not having played.
    if (!finished || recorded.current || !rows.every((r) => r.saved || r.gone)) return
    recorded.current = true
    recordGameResult(room, rows).catch(() => {})
  })

  function onChange(run: RunState) {
    setMine(run)
    setError(null)
    saveRun(room.code, selfId, seed, run, isRunOver(run, mode.lives)).catch(() => setError('Could not save your progress. Check your connection.'))
  }

  function leave() {
    leaveRoom(selfId).catch(() => {})
    onExit()
  }

  const top = rows[0]

  return (
    <div className="min-h-screen flex flex-col items-center px-4 py-8">
      <header className="w-full max-w-md flex items-center justify-between mb-6">
        <p className="text-sm font-semibold tracking-tight">Memory Battle</p>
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
            <h1 className="text-2xl font-semibold">{top && top.run.cleared > 0 ? `${top.player.nickname} wins! 🎉` : 'Thanks for playing! 🎉'}</h1>
          </div>
        ) : !initial || !mine ? (
          <p className="text-center text-neutral-400 animate-pulse">Loading…</p>
        ) : isRunOver(mine, mode.lives) ? (
          <p className="text-center text-lg">
            You passed {mine.cleared} level{mine.cleared === 1 ? '' : 's'}. <span className="text-neutral-400">Waiting for the others…</span>
          </p>
        ) : (
          <MemoryRun seed={seed} mode={mode} initial={initial} onChange={onChange} />
        )}

        {error && <p className="text-center text-sm text-rose-400">{error}</p>}

        <Standings rows={rows} selfId={selfId} lives={mode.lives} finished={finished} />

        {finished && <Actions room={room} selfId={selfId} isHost={isHost} onLeave={leave} />}
      </main>
    </div>
  )
}

function Standings({
  rows,
  selfId,
  lives,
  finished,
}: {
  rows: { player: Room['players'][number]; run: RunState; out: boolean; gone: boolean }[]
  selfId: string
  lives: number
  finished: boolean
}) {
  return (
    <div className="space-y-2">
      {rows.map(({ player, run, out, gone }, i) => (
        <div
          key={player.id}
          className={`flex items-center gap-3 rounded-xl border border-neutral-800 bg-neutral-900/40 px-4 py-2.5 text-sm ${
            player.id === selfId ? 'ring-1 ring-violet-400/40' : ''
          }`}
        >
          <span className="w-4 text-neutral-500 tabular-nums">{i + 1}</span>
          <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: player.color }} />
          <span className="min-w-0 flex-1 truncate font-medium">{player.nickname}</span>
          {!finished && <span className="text-xs text-neutral-500">{gone ? 'away' : out ? 'out' : '❤️'.repeat(lives - run.mistakes)}</span>}
          <span className="tabular-nums text-neutral-300">
            {run.cleared} level{run.cleared === 1 ? '' : 's'}
          </span>
        </div>
      ))}
    </div>
  )
}

function Actions({ room, selfId, isHost, onLeave }: { room: Room; selfId: string; isHost: boolean; onLeave: () => void }) {
  const [busy, setBusy] = useState(false)
  return (
    <div className="flex flex-col gap-3">
      {isHost && (
        <button
          onClick={() => {
            setBusy(true)
            startMemoryBattle(room.code, newMemoryPayload()).catch(() => setBusy(false))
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
