import { useEffect, useMemo, useRef, useState } from 'react'
import BackToLobbyButton from '../../arcade/BackToLobbyButton'
import RoomLeaderboard from '../../arcade/RoomLeaderboard'
import { ShowChat } from '../../arcade/chatSlot'
import { leaveRoom } from '../../shared/roomApi'
import { saveWordBlitzLeaderboardEntry } from '../../shared/roomLeaderboard'
import { useNow } from '../../shared/useNow'
import { serverNow, syncServerTime } from '../../shared/serverTime'
import { useRaceProgress } from '../../shared/useRaceProgress'
import type { Room } from '../../shared/types'
import RaceCountdown, { isCountingDown } from '../typing-wars/RaceCountdown'
import { advanceBlitzRound, finishWordBlitz, newBlitzPayload, pushLiveScore, startWordBlitz, submitRoundWords } from './blitzApi'
import { loadDictionary } from './dictionary'
import RackPlay from './RackPlay'
import { UNIQUE_BONUS, findAll, rackFor } from './rules'
import { computeStandings, freezeRound, type Standing } from './standings'
import { isBlitzPayload, toBlitzMode, type BlitzPayload } from './types'
import { recordGameResult } from '../../shared/ranking'
import { hasHostControls } from '../../shared/hosting'

/** How long a round's results stay up before the game moves on by itself. */
const RESULTS_SECONDS = 10
/** The host's device moves the game on; everyone else steps in this much later if it hasn't. */
const FALLBACK_SECONDS = 3
/** How long to wait for a player who hasn't submitted (closed tab, bad connection) before scoring without them. */
const SUBMIT_GRACE_SECONDS = 8
const LIVE_THROTTLE_MS = 400

interface Props {
  room: Room
  selfId: string
  onExit: () => void
}

export default function MultiplayerWordBlitz({ room, selfId, onExit }: Props) {
  const [, forceTick] = useState(0)
  const [clockReady, setClockReady] = useState(false)

  // Everything is timed on the server's clock, so a device with the wrong time can't get more or less of the round.
  useEffect(() => {
    syncServerTime().then(() => setClockReady(true))
  }, [])

  if (!isBlitzPayload(room.roundPayload) || !room.startedAt || !clockReady) {
    return (
      <div className="min-h-screen flex items-center justify-center px-4">
        <p className="text-neutral-400 animate-pulse">Preparing the round…</p>
      </div>
    )
  }

  if (room.status !== 'finished' && isCountingDown(room.startedAt, serverNow)) {
    return <RaceCountdown startedAt={room.startedAt} label={`Round ${room.roundNumber} starting`} hint="Get ready to find words…" onDone={() => forceTick((n) => n + 1)} now={serverNow} />
  }

  return <RoundScreen key={`${room.roundNumber}-${room.startedAt}`} room={room} payload={room.roundPayload} selfId={selfId} onExit={onExit} />
}

function RoundScreen({ room, payload, selfId, onExit }: { room: Room; payload: BlitzPayload; selfId: string; onExit: () => void }) {
  const seed = payload.seed
  const mode = toBlitzMode(room.mode)
  const round = room.roundNumber
  const rack = useMemo(() => rackFor(payload, round), [payload.seed, payload.racks, round]) // eslint-disable-line react-hooks/exhaustive-deps
  const [startedAt] = useState(() => room.startedAt ?? Date.now())
  const endsAt = startedAt + mode.roundSeconds * 1000
  useNow(250) // re-renders often enough to drive the clock below
  const now = serverNow()
  const progress = useRaceProgress(room.code)
  const [dictionary, setDictionary] = useState<Set<string> | null>(null)
  const [myWords, setMyWords] = useState<string[] | null>(null)
  const lastLive = useRef(0)

  const players = useMemo(() => room.players.filter((p) => !p.waiting), [room.players])
  const selfPlaying = players.some((p) => p.id === selfId)

  // Totals from the rounds before this one, so the live board shows the running total.
  const previousTotals = useMemo(() => {
    const totals = new Map<string, number>()
    if (round > 1) for (const s of computeStandings(players, progress, payload, round - 1)) totals.set(s.player.id, s.total)
    return totals
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [players, seed, round, progress.map((p) => JSON.stringify(p.result)).join('|')])

  useEffect(() => {
    loadDictionary().then(setDictionary).catch(() => {})
    function handleUnload() {
      leaveRoom(selfId).catch(() => {})
    }
    window.addEventListener('beforeunload', handleUnload)
    return () => window.removeEventListener('beforeunload', handleUnload)
  }, [selfId])

  const standings = computeStandings(players, progress, payload, round)
  const mySubmitted = standings.find((s) => s.player.id === selfId)?.submitted ?? false
  const allSubmitted = standings.length > 0 && standings.every((s) => s.submitted)
  const timeUp = now >= endsAt
  const gaveUp = now >= endsAt + SUBMIT_GRACE_SECONDS * 1000
  const showResults = room.status === 'finished' || (timeUp && (allSubmitted || gaveUp))

  // Keep trying to hand in the words until the server has them.
  useEffect(() => {
    if (!myWords || mySubmitted || !selfPlaying) return
    let cancelled = false
    const attempt = () => {
      if (!cancelled) submitRoundWords(room.code, selfId, seed, round, myWords).catch(() => {})
    }
    attempt()
    const interval = setInterval(attempt, 2000)
    return () => {
      cancelled = true
      clearInterval(interval)
    }
  }, [myWords, mySubmitted, selfPlaying, room.code, selfId, round, seed])

  function handleScore(score: number, words: string[]) {
    const stamp = Date.now()
    if (stamp - lastLive.current < LIVE_THROTTLE_MS) return
    lastLive.current = stamp
    pushLiveScore(room.code, selfId, (previousTotals.get(selfId) ?? 0) + score, words.length, round).catch(() => {})
  }

  if (showResults) {
    return <Results room={room} payload={payload} selfId={selfId} standings={standings} dictionary={dictionary} onExit={onExit} />
  }

  // The play area stays up until it has handed in this player's words; swapping it out earlier could lose them.
  if ((timeUp && myWords !== null) || !selfPlaying) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center px-4 text-center space-y-3">
        <p className="text-2xl font-semibold">{timeUp ? "Time's up!" : 'Round in progress'}</p>
        <p className="text-neutral-400 animate-pulse">
          {selfPlaying ? 'Waiting for everyone to hand in their words…' : 'You will join in at the next game.'}
        </p>
        <div className="flex flex-wrap justify-center gap-2 pt-2">
          {standings.map((s) => (
            <span
              key={s.player.id}
              className={`text-xs px-2.5 py-1 rounded-full border ${
                s.submitted ? 'border-emerald-400/30 text-emerald-300 bg-emerald-400/5' : 'border-neutral-800 text-neutral-500'
              }`}
            >
              {s.player.nickname} {s.submitted ? '✓' : '…'}
            </span>
          ))}
        </div>
      </div>
    )
  }

  const live = players
    .map((p) => {
      const row = progress.find((r) => r.playerId === p.id)
      // A pushed score only counts if it belongs to this round; otherwise show the total from earlier rounds.
      return { player: p, score: row && row.accuracy === round ? row.charsTyped : (previousTotals.get(p.id) ?? 0) }
    })
    .sort((a, b) => b.score - a.score)
  const myScore = live.find((l) => l.player.id === selfId)

  return (
    <div className="min-h-screen flex flex-col items-center px-4 py-6 sm:py-10">
      <header className="w-full max-w-3xl flex items-center justify-between gap-3 mb-5">
        <div className="flex items-center gap-2 text-base sm:text-lg font-semibold tracking-tight">
          <span className="inline-block w-2.5 h-2.5 rounded-full bg-violet-400 shadow-[0_0_12px_2px_rgba(167,139,250,0.7)]" />
          Word Blitz
        </div>
        <p className="text-xs text-neutral-500">
          Round {round} of {mode.totalRounds}
        </p>
      </header>
      <RackPlay
        rack={rack.letters}
        dictionary={dictionary}
        endsAt={endsAt}
        now={serverNow}
        roundSeconds={mode.roundSeconds}
        onScore={handleScore}
        onEnd={(words) => setMyWords(words)}
        aside={
          <div className="rounded-2xl border border-neutral-800 bg-neutral-900/40 p-4">
            <p className="text-xs text-neutral-500 mb-2">Live board</p>
            <div className="space-y-1.5">
              {live.map((l, i) => (
                <div
                  key={l.player.id}
                  className={`flex items-center gap-2 text-sm rounded-lg px-2 py-1 ${l.player.id === selfId ? 'bg-violet-500/10' : ''}`}
                >
                  <span className="w-5 text-xs text-neutral-500">{i + 1}</span>
                  <span className="flex-1 truncate">{l.player.nickname}</span>
                  <span className="tabular-nums font-semibold text-neutral-300">{l.score}</span>
                </div>
              ))}
            </div>
            {myScore && live[0] && live[0].player.id !== selfId && (
              <p className="text-xs text-neutral-500 mt-2">{live[0].score - myScore.score} behind {live[0].player.nickname}</p>
            )}
          </div>
        }
      />
    </div>
  )
}

function Results({
  room,
  payload,
  selfId,
  standings,
  dictionary,
  onExit,
}: {
  room: Room
  payload: BlitzPayload
  selfId: string
  standings: Standing[]
  dictionary: Set<string> | null
  onExit: () => void
}) {
  const mode = toBlitzMode(room.mode)
  const isLastRound = room.roundNumber >= mode.totalRounds
  const finished = room.status === 'finished'
  const isHost = room.players.find((p) => p.id === selfId)?.isHost ?? false
  const controls = hasHostControls(room.players.find((p) => p.id === selfId))
  const [nextIn, setNextIn] = useState(RESULTS_SECONDS)
  const [busy, setBusy] = useState(false)
  const ranked = useMemo(() => [...standings].sort((a, b) => b.total - a.total || b.roundScore - a.roundScore), [standings])
  const roundRanked = useMemo(() => [...standings].sort((a, b) => b.roundScore - a.roundScore), [standings])
  const rack = useMemo(() => rackFor(payload, room.roundNumber), [payload.seed, payload.racks, room.roundNumber]) // eslint-disable-line react-hooks/exhaustive-deps
  const rankedRef = useRef(ranked)
  // What gets saved when the round ends: this round's scores, frozen.
  const frozenRef = useRef(freezeRound(payload, room.roundNumber, standings))
  useEffect(() => {
    rankedRef.current = ranked
    if (room.status === 'in-game') frozenRef.current = freezeRound(payload, room.roundNumber, standings)
  })

  async function next() {
    if (isLastRound) {
      const won = await finishWordBlitz(room.code, room.roundNumber, frozenRef.current)
      if (!won) return
      recordGameResult(room, rankedRef.current.map((r) => ({ player: r.player, score: r.total }))).catch(() => {})
      await Promise.all(
        rankedRef.current.map((r, i) =>
          saveWordBlitzLeaderboardEntry({
            roomCode: room.code,
            gameId: room.gameId,
            playerId: r.player.id,
            nickname: r.player.nickname,
            placement: i + 1,
            roundsPlayed: mode.totalRounds,
            mode: room.mode,
          }).catch(() => {}),
        ),
      )
    } else {
      await advanceBlitzRound(room.code, room.roundNumber, frozenRef.current)
    }
  }
  const nextRef = useRef(next)
  useEffect(() => {
    nextRef.current = next
  })

  // The game moves on by itself. The round guard in the API means only the first client to try has any effect.
  useEffect(() => {
    if (room.status !== 'in-game') return
    const shownAt = Date.now()
    let moving = false
    const interval = setInterval(() => {
      const waited = (Date.now() - shownAt) / 1000
      setNextIn(Math.max(0, Math.ceil(RESULTS_SECONDS - waited)))
      if (moving || waited < RESULTS_SECONDS + (isHost ? 0 : FALLBACK_SECONDS)) return
      moving = true
      nextRef.current().catch(() => {
        moving = false
      })
    }, 250)
    return () => clearInterval(interval)
  }, [room.status, room.roundNumber, isHost])

  async function rematch() {
    setBusy(true)
    try {
      await startWordBlitz(room.code, newBlitzPayload())
    } finally {
      setBusy(false)
    }
  }

  function handleExit() {
    leaveRoom(selfId).catch(() => {})
    onExit()
  }

  const medals = ['🥇', '🥈', '🥉']

  if (finished) {
    const winner = ranked[0]
    return (
      <div className="min-h-screen flex flex-col items-center px-4 py-6 sm:py-10">
        <main className="w-full max-w-2xl flex-1 space-y-6 animate-pop-in">
          <div className="text-center space-y-2">
            <p className="text-sm text-neutral-500 uppercase tracking-widest">Final Results</p>
            {winner && (
              <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight">
                🏆 {winner.player.nickname} wins{winner.player.id === selfId ? " — that's you!" : ''}
              </h1>
            )}
          </div>
          <div className="space-y-2">
            {ranked.map((r, i) => (
              <div
                key={r.player.id}
                className={`flex items-center gap-4 rounded-xl border px-4 py-3 ${
                  i < 3 ? 'border-amber-400/20 bg-amber-400/5' : 'border-neutral-800 bg-neutral-900/40'
                } ${r.player.id === selfId ? 'ring-1 ring-violet-400/40' : ''}`}
              >
                <span className="w-7 text-center text-sm font-semibold text-neutral-500 shrink-0">{medals[i] ?? i + 1}</span>
                <p className="flex-1 min-w-0 font-medium truncate">
                  {r.player.nickname}
                  {r.player.id === selfId && <span className="text-neutral-500 font-normal"> (you)</span>}
                </p>
                <span className="font-semibold tabular-nums">{r.total} pts</span>
              </div>
            ))}
          </div>
          <RoomLeaderboard roomCode={room.code} />
          <div className="flex flex-col sm:flex-row gap-3">
            {controls && (
              <button
                onClick={rematch}
                disabled={busy}
                className="flex-1 py-3 rounded-xl border border-neutral-700 hover:border-neutral-500 disabled:opacity-50 transition-colors text-sm font-medium"
              >
                {busy ? 'Starting…' : 'Rematch'}
              </button>
            )}
            <BackToLobbyButton room={room} selfId={selfId} />
            <button onClick={handleExit} className="flex-1 py-3 rounded-2xl bg-violet-500 hover:bg-violet-400 transition-colors text-white font-semibold">
              Leave room
            </button>
          </div>
        </main>
      </div>
    )
  }

  const me = standings.find((s) => s.player.id === selfId)
  const best = dictionary ? bestWords(rack.letters, dictionary) : []
  const foundByAnyone = new Set(standings.flatMap((s) => s.roundWords))

  return (
    <div className="min-h-screen flex flex-col items-center px-4 py-6 sm:py-10">
      <ShowChat />
      <main className="w-full max-w-2xl flex-1 space-y-6 animate-pop-in">
        <div className="text-center space-y-1">
          <p className="text-sm text-neutral-500 uppercase tracking-widest">
            Round {room.roundNumber} of {mode.totalRounds}
          </p>
          <h1 className="text-xl sm:text-2xl font-semibold tracking-tight">Round results</h1>
        </div>

        <div className="space-y-2">
          {roundRanked.map((r, i) => (
            <div
              key={r.player.id}
              className={`rounded-xl border px-4 py-3 ${i === 0 && r.roundScore > 0 ? 'border-amber-400/20 bg-amber-400/5' : 'border-neutral-800 bg-neutral-900/40'} ${
                r.player.id === selfId ? 'ring-1 ring-violet-400/40' : ''
              }`}
            >
              <div className="flex items-center justify-between gap-3">
                <p className="font-medium truncate">
                  {medals[i] ?? i + 1} {r.player.nickname}
                </p>
                <p className="text-sm shrink-0">
                  <span className="font-semibold text-emerald-300">+{r.roundScore}</span>
                  <span className="text-neutral-500"> · total {r.total}</span>
                </p>
              </div>
              <p className="text-xs text-neutral-500 mt-1 truncate">
                {r.submitted
                  ? `${r.roundWords.length} words${r.roundUnique.length ? ` · ${r.roundUnique.length} only they found (+${r.roundUnique.length * UNIQUE_BONUS})` : ''}${
                      r.roundWords[0] ? ` · best: ${r.roundWords[0]}` : ''
                    }`
                  : 'No words handed in'}
              </p>
            </div>
          ))}
        </div>

        {me && me.roundUnique.length > 0 && (
          <div className="rounded-xl border border-violet-400/20 bg-violet-400/5 p-4">
            <p className="text-xs text-neutral-400 mb-2">Words only you found (+{UNIQUE_BONUS} each)</p>
            <p className="text-sm text-violet-200">{me.roundUnique.join(', ')}</p>
          </div>
        )}

        {best.length > 0 && (
          <div className="rounded-xl border border-neutral-800 bg-neutral-900/40 p-4 space-y-2">
            <p className="text-xs text-neutral-500">Best words in this rack (built around "{rack.seedWord}")</p>
            <div className="flex flex-wrap gap-1.5">
              {best.map((w) => (
                <span
                  key={w}
                  className={`rounded-full border px-2.5 py-0.5 text-xs ${
                    foundByAnyone.has(w) ? 'border-emerald-400/40 bg-emerald-400/10 text-emerald-200' : 'border-neutral-700 text-neutral-400'
                  }`}
                >
                  {w}
                </span>
              ))}
            </div>
            <p className="text-xs text-neutral-600">Green words were found by someone in the room.</p>
          </div>
        )}

        <p className="text-center text-sm text-neutral-500">
          {isLastRound ? 'Final results' : 'Next round'} {nextIn > 0 ? `in ${nextIn}s` : 'now…'}
        </p>
      </main>
    </div>
  )
}

function bestWords(letters: string[], dictionary: Set<string>): string[] {
  return findAll(letters, dictionary).slice(0, 12)
}
