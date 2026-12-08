import { useEffect, useRef, useState } from 'react'
import type { MultiplayerGameProps } from '../registry'
import type { Player, Room } from '../../shared/types'
import BackToLobbyButton from '../../arcade/BackToLobbyButton'
import RoomLeaderboard from '../../arcade/RoomLeaderboard'
import { ShowChat } from '../../arcade/chatSlot'
import RaceCountdown, { isCountingDown } from '../typing-wars/RaceCountdown'
import { advanceCategoriesRound, finishCategoriesGame, startCategoriesRound } from '../categories/categoriesApi'
import { useCategoriesSubmissions } from '../categories/useCategoriesSubmissions'
import { leaveRoom } from '../../shared/roomApi'
import { serverNow, syncServerTime } from '../../shared/serverTime'
import { recordGameResult } from '../../shared/ranking'
import { hasHostControls } from '../../shared/hosting'
import { play } from '../../shared/effects'
import { submitSolve } from '../emoji-pictionary/emojiApi'
import AnswerForm from './AnswerForm'
import { ROUND_SECONDS, newNumberDuelPayload, placePoints, questionFor, toNumberDuelMode, type NumberDuelPayload, type Question } from './rules'

/** How long the answer stays up before the game moves on by itself. */
const REVEAL_SECONDS = 6
/** The host's device moves the game on; everyone else steps in this much later if it hasn't. */
const FALLBACK_SECONDS = 3
/** Allows for an answer sent at the last moment to arrive. */
const GRACE_SECONDS = 1.5

type Submissions = ReturnType<typeof useCategoriesSubmissions>

/** Who got a round right, quickest first. Ties go by player id, so every device agrees. */
const solvesIn = (rows: Submissions, round: number) =>
  rows
    .filter((s) => s.roundNumber === round && s.submitted)
    .sort((a, b) => (a.submittedAt ?? Infinity) - (b.submittedAt ?? Infinity) || (a.playerId < b.playerId ? -1 : 1))

/** Points follow from the order of the right answers, so they are worked out here rather than stored. */
function totalFor(rows: Submissions, playerId: string): number {
  const rounds = [...new Set(rows.filter((s) => s.submitted).map((s) => s.roundNumber))]
  return rounds.reduce((sum, round) => {
    const place = solvesIn(rows, round).findIndex((s) => s.playerId === playerId)
    return place < 0 ? sum : sum + placePoints(place)
  }, 0)
}

const rank = (players: Player[], rows: Submissions) =>
  players.map((player) => ({ player, score: totalFor(rows, player.id) })).sort((a, b) => b.score - a.score)

export default function MultiplayerNumberDuel({ room, selfId, onExit }: MultiplayerGameProps) {
  const [, forceTick] = useState(0)
  const [clockReady, setClockReady] = useState(false)
  const submissions = useCategoriesSubmissions(room.code)
  const seed = (room.roundPayload as Partial<NumberDuelPayload> | null)?.seed
  const { totalRounds } = toNumberDuelMode(room.mode)

  useEffect(() => {
    syncServerTime().then(() => setClockReady(true))
  }, [])

  if (room.status === 'finished') {
    return <FinalResults room={room} submissions={submissions} selfId={selfId} onExit={onExit} />
  }

  if (typeof seed !== 'number' || !room.startedAt || !clockReady) {
    return (
      <div className="min-h-screen flex items-center justify-center px-4">
        <p className="text-neutral-400 animate-pulse">Preparing the question…</p>
      </div>
    )
  }

  if (isCountingDown(room.startedAt, serverNow)) {
    return <RaceCountdown startedAt={room.startedAt} label={`Question ${room.roundNumber} coming up`} onDone={() => forceTick((n) => n + 1)} now={serverNow} />
  }

  return <Round key={`${room.roundNumber}-${room.startedAt}`} room={room} question={questionFor(seed, room.roundNumber, totalRounds)} submissions={submissions} selfId={selfId} />
}

function Round({ room, question, submissions, selfId }: { room: Room; question: Question; submissions: Submissions; selfId: string }) {
  const round = room.roundNumber
  const { totalRounds } = toNumberDuelMode(room.mode)
  const isLast = round >= totalRounds
  const isHost = hasHostControls(room.players.find((p) => p.id === selfId))
  const [startedAt] = useState(() => room.startedAt ?? serverNow())
  const [left, setLeft] = useState(() => ROUND_SECONDS - (serverNow() - startedAt) / 1000)
  /** Answered right, before the database has echoed it back. */
  const [sent, setSent] = useState(false)
  const [failed, setFailed] = useState(false)

  const solves = solvesIn(submissions, round)
  const place = solves.findIndex((s) => s.playerId === selfId)
  const solved = sent || place >= 0
  const everyone = room.players.length > 0 && room.players.every((p) => solves.some((s) => s.playerId === p.id))
  const over = everyone || left <= -GRACE_SECONDS

  useEffect(() => {
    if (over) return
    const timer = window.setInterval(() => setLeft(ROUND_SECONDS - (serverNow() - startedAt) / 1000), 200)
    return () => window.clearInterval(timer)
  }, [startedAt, over])

  const second = Math.ceil(left)
  useEffect(() => {
    if (!solved && second >= 1 && second <= 5) play('tick')
  }, [second, solved])

  async function submit(typed: string) {
    if (solved || left <= 0) return
    setSent(true)
    setFailed(false)
    try {
      await submitSolve(room.code, selfId, round, typed, 0, serverNow())
    } catch {
      setSent(false)
      setFailed(true)
    }
  }

  // The game moves on by itself. The round guard in the API means only the first device to try has any effect.
  useEffect(() => {
    if (!over) return
    const move = () =>
      isLast ? finishCategoriesGame(room.code, round) : advanceCategoriesRound(room.code, round, room.roundPayload as object)
    let timer = window.setTimeout(function attempt() {
      move().catch(() => {
        timer = window.setTimeout(attempt, 2000)
      })
    }, (REVEAL_SECONDS + (isHost ? 0 : FALLBACK_SECONDS)) * 1000)
    return () => window.clearTimeout(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [over, isHost])

  return (
    <div className="min-h-screen flex flex-col items-center px-4 py-6 sm:py-10">
      {over && <ShowChat />}
      <header className="w-full max-w-2xl flex items-center justify-between gap-3 mb-5">
        <p className="text-base font-semibold tracking-tight">Number Duel</p>
        <p className="text-xs text-neutral-500">
          Question {round} of {totalRounds}
        </p>
      </header>

      <main className="w-full max-w-2xl flex-1 space-y-4 animate-pop-in pb-24">
        <div className="rounded-3xl border border-neutral-800 bg-neutral-900/60 p-5 sm:p-8 text-center space-y-4">
          <p className="text-xs uppercase tracking-widest text-neutral-500">{question.level}</p>
          <p className="text-4xl sm:text-6xl font-semibold tabular-nums">
            {question.text} = {over ? question.answer : '?'}
          </p>

          {over ? (
            <>
              <p className="text-sm text-neutral-300">
                {place >= 0 ? `You scored +${placePoints(place)}` : 'No points this time'}
              </p>
              <p className="text-xs text-neutral-500">{isLast ? 'Results coming up…' : 'Next question coming up…'}</p>
            </>
          ) : (
            <>
              <p className={`text-xl font-semibold tabular-nums ${left <= 5 ? 'text-rose-400' : 'text-neutral-300'}`}>
                {Math.max(0, second)}s
              </p>
              {solved ? (
                <p className="font-semibold text-emerald-400">Correct!{place >= 0 && ` +${placePoints(place)}`}</p>
              ) : (
                left > 0 && <AnswerForm question={question} onCorrect={(typed) => void submit(typed)} />
              )}
              {failed && <p className="text-sm text-rose-400">That didn’t go through. Send it again.</p>}
            </>
          )}
        </div>

        <div className="flex flex-wrap justify-center gap-2">
          {rank(room.players, submissions).map(({ player, score }) => {
            const solved = solves.some((s) => s.playerId === player.id)
            return (
              <span
                key={player.id}
                className={`flex items-center gap-2 rounded-full border px-3 py-1 text-xs ${
                  solved ? 'border-emerald-400/40 bg-emerald-400/5 text-emerald-300' : 'border-neutral-800 text-neutral-400'
                }`}
              >
                <span className="h-2 w-2 rounded-full" style={{ backgroundColor: player.color }} />
                {player.nickname}
                {player.id === selfId && ' (you)'}
                <span className="tabular-nums text-neutral-500">{score}</span>
                {solved && '✓'}
              </span>
            )
          })}
        </div>
      </main>
    </div>
  )
}

function FinalResults({ room, submissions, selfId, onExit }: { room: Room; submissions: Submissions; selfId: string; onExit: () => void }) {
  const [busy, setBusy] = useState(false)
  const rows = rank(room.players, submissions)
  const top = rows[0]?.score ?? 0
  const recorded = useRef(false)
  const isHost = hasHostControls(room.players.find((p) => p.id === selfId))

  // Add the game to the room's ranking once the scores have loaded. Every device may try; it is recorded once.
  useEffect(() => {
    if (top <= 0 || recorded.current) return
    recorded.current = true
    play('finish')
    recordGameResult(room, rows).catch(() => {})
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [top])

  return (
    <div className="min-h-screen flex flex-col items-center px-4 py-6 sm:py-10">
      <main className="w-full max-w-2xl flex-1 space-y-6 animate-pop-in">
        <div className="text-center space-y-1">
          <p className="text-sm uppercase tracking-widest text-neutral-500">Game over</p>
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight">
            {top > 0 ? `${rows.filter((r) => r.score === top).map((r) => r.player.nickname).join(' & ')} wins! 🎉` : 'Thanks for playing! 🎉'}
          </h1>
        </div>

        <div className="space-y-2">
          {rows.map(({ player, score }, i) => (
            <div
              key={player.id}
              className={`flex items-center gap-3 rounded-xl border border-neutral-800 bg-neutral-900/40 px-4 py-3 ${
                player.id === selfId ? 'ring-1 ring-violet-400/40' : ''
              }`}
            >
              <span className="w-5 text-sm text-neutral-500 tabular-nums">{i + 1}</span>
              <span className="h-3 w-3 rounded-full shrink-0" style={{ backgroundColor: player.color }} />
              <p className="min-w-0 flex-1 truncate font-medium">{player.nickname}</p>
              <p className="text-sm text-neutral-300 tabular-nums">{score} pts</p>
            </div>
          ))}
        </div>

        <RoomLeaderboard roomCode={room.code} />

        <div className="flex flex-col gap-3 sm:flex-row">
          {isHost && (
            <button
              onClick={() => {
                setBusy(true)
                startCategoriesRound(room.code, newNumberDuelPayload()).finally(() => setBusy(false))
              }}
              disabled={busy}
              className="flex-1 rounded-xl border border-neutral-700 py-3 text-sm font-medium hover:border-neutral-500 disabled:opacity-50"
            >
              {busy ? 'Starting…' : 'Play again'}
            </button>
          )}
          <BackToLobbyButton room={room} selfId={selfId} />
          <button
            onClick={() => {
              leaveRoom(selfId).catch(() => {})
              onExit()
            }}
            className="flex-1 rounded-2xl bg-violet-500 py-3 font-semibold text-white hover:bg-violet-400"
          >
            Leave room
          </button>
        </div>
      </main>
    </div>
  )
}
