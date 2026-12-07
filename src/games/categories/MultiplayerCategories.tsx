import { useEffect, useRef, useState } from 'react'
import { serverNow, syncServerTime } from '../../shared/serverTime'
import BackToLobbyButton from '../../arcade/BackToLobbyButton'
import type { Room } from '../../shared/types'
import { leaveRoom } from '../../shared/roomApi'
import { saveCategoriesLeaderboardEntry } from '../../shared/roomLeaderboard'
import RoomLeaderboard from '../../arcade/RoomLeaderboard'
import { ShowChat } from '../../arcade/chatSlot'
import RaceCountdown, { isCountingDown } from '../typing-wars/RaceCountdown'
import {
  advanceCategoriesRound,
  fastestValid,
  finishCategoriesGame,
  resetCategoriesForRematch,
  scoreCategoriesRound,
  submitCategoriesAnswer,
  submitCategoriesTimeout,
} from './categoriesApi'
import { useCategoriesSubmissions } from './useCategoriesSubmissions'
import { getRandomPrompt, hintFor, isValidAnswer, wordsFor, type CategoryPrompt } from './wordBank'
import { ROUND_SECONDS, toCategoriesMode } from './types'
import { recordGameResult } from '../../shared/ranking'
import { hasHostControls } from '../../shared/hosting'
import { play } from '../../shared/effects'

/** The hint opens with one letter, then fills in until only the last letter is missing. */
const HINT_START_SECONDS = 8
const HINT_FULL_SECONDS = 26
/** How long the round results stay up before the game moves on by itself. */
const RESULTS_SECONDS = 7
/** The host's device moves the game on; everyone else steps in this much later if it hasn't. */
const FALLBACK_SECONDS = 3
/** How long past the end of a round to wait for a player whose device has gone quiet (locked, or lost signal). */
const SILENT_PLAYER_SECONDS = 6

interface MultiplayerCategoriesProps {
  room: Room
  selfId: string
  onExit: () => void
}

function isCategoryPrompt(value: unknown): value is CategoryPrompt {
  return !!value && typeof value === 'object' && 'category' in value && 'letter' in value
}

export default function MultiplayerCategories({ room, selfId, onExit }: MultiplayerCategoriesProps) {
  const [, forceTick] = useState(0)
  const [clockReady, setClockReady] = useState(false)
  const prompt = isCategoryPrompt(room.roundPayload) ? room.roundPayload : null

  // Everything is timed on the server's clock so the countdown, the hint and "fastest" are the same for everyone.
  useEffect(() => {
    syncServerTime().then(() => setClockReady(true))
  }, [])

  if (!prompt || !room.startedAt || !clockReady) {
    return (
      <div className="min-h-screen flex items-center justify-center px-4">
        <p className="text-neutral-400 animate-pulse">Preparing the round…</p>
      </div>
    )
  }

  if (isCountingDown(room.startedAt, serverNow)) {
    return (
      <RaceCountdown startedAt={room.startedAt} label={`Round ${room.roundNumber} starting`} onDone={() => forceTick((n) => n + 1)} now={serverNow} />
    )
  }

  return <RoundScreen key={`${room.roundNumber}-${room.startedAt}`} room={room} prompt={prompt} selfId={selfId} onExit={onExit} />
}

function RoundScreen({
  room,
  prompt,
  selfId,
  onExit,
}: {
  room: Room
  prompt: CategoryPrompt
  selfId: string
  onExit: () => void
}) {
  const mode = toCategoriesMode(room.mode)
  const roundNumber = room.roundNumber
  const [startedAt] = useState(() => room.startedAt ?? serverNow())
  const [remaining, setRemaining] = useState(ROUND_SECONDS)
  const [answer, setAnswer] = useState('')
  const [gaveUp, setGaveUp] = useState(false)
  const answerRef = useRef('')
  const hintWord = hintFor(prompt)
  const elapsed = ROUND_SECONDS - remaining
  const submitted = useRef(false)
  const scoringStarted = useRef(false)
  const lastTick = useRef(0)
  const inputRef = useRef<HTMLInputElement>(null)
  const submissions = useCategoriesSubmissions(room.code)

  const roundSubmissions = submissions.filter((s) => s.roundNumber === roundNumber)
  const allSubmitted = room.players.length > 0 && room.players.every((p) => roundSubmissions.find((s) => s.playerId === p.id)?.submitted)
  // Everyone has answered, or whoever hasn't is not going to.
  const closed = allSubmitted || gaveUp
  const roundScored = closed && roundSubmissions.every((s) => !s.submitted || s.scored)

  useEffect(() => {
    inputRef.current?.focus()
    function handleUnload() {
      leaveRoom(selfId).catch(() => {})
    }
    window.addEventListener('beforeunload', handleUnload)
    return () => window.removeEventListener('beforeunload', handleUnload)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    if (room.status === 'finished') return
    const interval = setInterval(() => {
      const left = ROUND_SECONDS - (serverNow() - startedAt) / 1000
      setRemaining(Math.max(0, left))
      const second = Math.ceil(left)
      if (!submitted.current && second >= 1 && second <= 5 && second !== lastTick.current) {
        lastTick.current = second
        play('tick')
      }
      if (left <= 0) submit()
      if (left <= -SILENT_PLAYER_SECONDS) setGaveUp(true)
    }, 100)
    return () => clearInterval(interval)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [startedAt, room.status])

  async function submit() {
    if (submitted.current) return
    submitted.current = true
    const currentAnswer = answerRef.current
    const valid = isValidAnswer(prompt.category, prompt.letter, currentAnswer)
    try {
      if (currentAnswer.trim()) {
        // When the answer was given, on the server's clock, so a fast or slow device clock doesn't decide who was first.
        await submitCategoriesAnswer(room.code, selfId, roundNumber, currentAnswer.trim(), valid, serverNow())
      } else {
        await submitCategoriesTimeout(room.code, selfId, roundNumber)
      }
    } catch {
      submitted.current = false
    }
  }

  // Once everyone has submitted, any client can trigger scoring (idempotent: recomputes deterministically).
  useEffect(() => {
    if (!closed || scoringStarted.current) return
    scoringStarted.current = true
    scoreCategoriesRound(roundNumber, roundSubmissions.filter((s) => s.submitted)).catch(() => {
      scoringStarted.current = false
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [closed])

  // A finished game stays on the results, even while a rematch is clearing the old answers.
  if (room.status === 'finished' || (closed && roundScored)) {
    return (
      <RoundResults room={room} prompt={prompt} roundSubmissions={roundSubmissions} allSubmissions={submissions} selfId={selfId} onExit={onExit} />
    )
  }

  if (closed) {
    return (
      <div className="min-h-screen flex items-center justify-center px-4">
        <p className="text-neutral-400 animate-pulse">Scoring round…</p>
      </div>
    )
  }

  return (
    <div className="min-h-screen flex flex-col items-center px-4 py-6 sm:py-10">
      <header className="w-full max-w-2xl flex items-center justify-between gap-3 mb-6 sm:mb-8 flex-wrap">
        <div className="flex items-center gap-2 text-base sm:text-lg font-semibold tracking-tight">
          <span className="inline-block w-2 h-2 sm:w-2.5 sm:h-2.5 rounded-full bg-violet-400 shadow-[0_0_12px_2px_rgba(167,139,250,0.7)]" />
          Categories
        </div>
        <p className="text-xs text-neutral-500">
          Round {roundNumber} of {mode.totalRounds}
        </p>
      </header>

      <main className="w-full max-w-2xl flex-1 space-y-6 animate-pop-in">
        {roundNumber === 1 && (
          <p className="text-center text-sm text-neutral-400 bg-neutral-900/60 border border-neutral-800 rounded-xl px-4 py-3">
            Name something in <span className="text-neutral-200 font-medium">{prompt.category}</span> that starts with the
            letter shown. A valid answer scores 1 point, plus 1 more for the fastest valid answer.
          </p>
        )}

        <div className="text-center space-y-3">
          <p className="text-xs uppercase tracking-widest text-neutral-500">{prompt.category}</p>
          <p className="text-5xl sm:text-6xl font-bold tracking-widest text-violet-300">{prompt.letter}</p>
          <p className={`text-2xl font-semibold ${remaining <= 10 ? 'text-rose-400' : 'text-neutral-300'}`}>
            {remaining.toFixed(1)}s
          </p>
        </div>

        <div className="rounded-2xl border border-neutral-800 bg-neutral-900/60 p-4 sm:p-6 space-y-3">
          {/* Right above the answer box, so it stays in view when a phone keyboard is open */}
          {hintWord &&
            (elapsed >= HINT_START_SECONDS ? (
              <Hint word={hintWord} elapsed={elapsed} />
            ) : (
              <p className="text-center text-xs text-neutral-600">Hint in {Math.ceil(HINT_START_SECONDS - elapsed)}s</p>
            ))}
          <input
            ref={inputRef}
            value={answer}
            onChange={(e) => {
              setAnswer(e.target.value)
              answerRef.current = e.target.value
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') submit()
            }}
            disabled={submitted.current}
            placeholder={`${prompt.category} starting with ${prompt.letter}...`}
            maxLength={40}
            spellCheck={false}
            autoComplete="off"
            autoCapitalize="off"
            autoCorrect="off"
            className="w-full rounded-xl border border-neutral-700 bg-neutral-950 px-4 py-3 text-lg outline-none focus:border-violet-400 disabled:opacity-50 transition-colors"
          />
          <button
            onClick={submit}
            disabled={submitted.current}
            className="w-full py-3 rounded-xl bg-violet-500 hover:bg-violet-400 disabled:opacity-40 disabled:cursor-not-allowed transition-colors text-white font-semibold"
          >
            {submitted.current ? 'Waiting for others…' : 'Submit'}
          </button>
        </div>

        <div className="flex flex-wrap gap-2 pb-24">
          {room.players.map((p) => {
            const hasSubmitted = roundSubmissions.find((s) => s.playerId === p.id)?.submitted
            return (
              <span
                key={p.id}
                className={`text-xs px-2.5 py-1 rounded-full border ${
                  hasSubmitted ? 'border-emerald-400/30 text-emerald-300 bg-emerald-400/5' : 'border-neutral-800 text-neutral-500'
                }`}
              >
                {p.nickname} {hasSubmitted ? '✓' : '…'}
              </span>
            )
          })}
        </div>
      </main>
    </div>
  )
}

function Hint({ word, elapsed }: { word: string; elapsed: number }) {
  const length = word.replace(/\s/g, '').length
  const progress = Math.min(1, (elapsed - HINT_START_SECONDS) / (HINT_FULL_SECONDS - HINT_START_SECONDS))
  const revealed = Math.min(length - 1, 1 + Math.floor(progress * Math.max(0, length - 2)))
  let position = 0
  const words = word.split(' ').map((part) =>
    [...part].map((char) => {
      const index = position++
      if (index >= revealed) return '_'
      return index === 0 ? char.toUpperCase() : char
    }),
  )
  return (
    <div className="space-y-1 text-center animate-pop-in">
      <p className="text-xs text-neutral-500">Stuck? One valid answer ({length} letters):</p>
      {/* Each word stays on one line; only whole words wrap */}
      <p className="flex flex-wrap justify-center gap-x-5 gap-y-1 font-mono-test text-lg font-semibold text-amber-200">
        {words.map((letters, i) => (
          <span key={i} className="whitespace-nowrap">
            {letters.join(' ')}
          </span>
        ))}
      </p>
    </div>
  )
}

function RoundResults({
  room,
  prompt,
  roundSubmissions,
  allSubmissions,
  selfId,
  onExit,
}: {
  room: Room
  prompt: CategoryPrompt
  roundSubmissions: ReturnType<typeof useCategoriesSubmissions>
  allSubmissions: ReturnType<typeof useCategoriesSubmissions>
  selfId: string
  onExit: () => void
}) {
  const mode = toCategoriesMode(room.mode)
  const isLastRound = room.roundNumber >= mode.totalRounds
  const self = room.players.find((p) => p.id === selfId)
  const isHost = self?.isHost ?? false
  const controls = hasHostControls(self)
  const [advancing, setAdvancing] = useState(false)
  const [nextIn, setNextIn] = useState(RESULTS_SECONDS)

  const totals = room.players.map((p) => ({
    player: p,
    total: allSubmissions.filter((s) => s.playerId === p.id).reduce((sum, s) => sum + s.score, 0),
  }))
  const ranked = [...totals].sort((a, b) => b.total - a.total)
  const fastestId = fastestValid(roundSubmissions)?.playerId

  // How this round went for you, or a tune when the game is over.
  const scoredPoints = !!roundSubmissions.find((s) => s.playerId === selfId)?.score
  useEffect(() => {
    play(room.status === 'finished' ? 'finish' : scoredPoints ? 'right' : 'wrong')
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [room.status])

  async function next() {
    if (isLastRound) {
      const won = await finishCategoriesGame(room.code, room.roundNumber)
      if (!won) return
      recordGameResult(room, ranked.map((r) => ({ player: r.player, score: r.total }))).catch(() => {})
      await Promise.all(
        ranked.map((r, i) =>
          saveCategoriesLeaderboardEntry({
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
      await advanceCategoriesRound(room.code, room.roundNumber, getRandomPrompt(prompt))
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
      // If it fails, the next tick tries again.
      nextRef.current().catch(() => {
        moving = false
      })
    }, 250)
    return () => clearInterval(interval)
  }, [room.status, room.roundNumber, isHost])

  function handleExit() {
    leaveRoom(selfId).catch(() => {})
    onExit()
  }

  async function rematch() {
    setAdvancing(true)
    try {
      await resetCategoriesForRematch(room.code, getRandomPrompt(prompt))
    } finally {
      setAdvancing(false)
    }
  }

  if (room.status === 'finished') {
    const medals = ['🥇', '🥈', '🥉']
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
                <div className="flex-1 min-w-0">
                  <p className="font-medium">
                    {r.player.nickname}
                    {r.player.id === selfId && <span className="text-neutral-500 font-normal"> (you)</span>}
                  </p>
                  <p className="text-xs text-neutral-500">{r.total} points</p>
                </div>
              </div>
            ))}
          </div>

          <RoomLeaderboard roomCode={room.code} />

          <div className="flex flex-col sm:flex-row gap-3">
            {controls && (
              <button
                onClick={rematch}
                disabled={advancing}
                className="flex-1 py-3 rounded-xl border border-neutral-700 hover:border-neutral-500 disabled:opacity-50 transition-colors text-sm font-medium"
              >
                {advancing ? 'Starting…' : 'Rematch'}
              </button>
            )}
            <BackToLobbyButton room={room} selfId={selfId} />
            <button
              onClick={handleExit}
              className="flex-1 py-3 rounded-2xl bg-violet-500 hover:bg-violet-400 transition-colors text-white font-semibold"
            >
              Leave room
            </button>
          </div>
        </main>
      </div>
    )
  }

  return (
    <div className="min-h-screen flex flex-col items-center px-4 py-6 sm:py-10">
      <ShowChat />
      <main className="w-full max-w-2xl flex-1 space-y-6 animate-pop-in">
        <div className="text-center space-y-2">
          <p className="text-sm text-neutral-500 uppercase tracking-widest">
            Round {room.roundNumber} of {mode.totalRounds}
          </p>
          <h1 className="text-xl sm:text-2xl font-semibold tracking-tight">
            {prompt.category} — {prompt.letter}
          </h1>
        </div>

        <div className="space-y-2">
          {room.players.map((p) => {
            const s = roundSubmissions.find((sub) => sub.playerId === p.id)
            return (
              <div
                key={p.id}
                className={`flex items-center justify-between rounded-xl border px-4 py-3 ${
                  s?.score ? 'border-emerald-400/20 bg-emerald-400/5' : 'border-neutral-800 bg-neutral-900/40'
                } ${p.id === selfId ? 'ring-1 ring-violet-400/40' : ''}`}
              >
                <div className="min-w-0">
                  <p className="font-medium truncate">{p.nickname}</p>
                  <p className="text-xs text-neutral-500 truncate">
                    {s?.answer ? `"${s.answer}"` : 'No answer'}
                    {s?.answer && !s.isValid && ' · not valid'}
                    {s?.answer && s.isValid && p.id === fastestId && ' · fastest +1'}
                  </p>
                </div>
                <span className={`text-sm font-semibold shrink-0 ml-3 ${s?.score ? 'text-emerald-400' : 'text-neutral-600'}`}>
                  +{s?.score ?? 0}
                </span>
              </div>
            )
          })}
        </div>

        {roundSubmissions.every((s) => s.score === 0) && (
          <div className="rounded-xl border border-neutral-800 bg-neutral-900/40 p-4">
            <p className="text-xs text-neutral-500 mb-2">Nobody scored this round. Valid answers included:</p>
            <p className="text-sm text-neutral-300 capitalize">
              {wordsFor(prompt.category, prompt.letter).slice(0, 6).join(', ') || 'No examples available'}
            </p>
          </div>
        )}

        <p className="text-center text-sm text-neutral-500">
          {isLastRound ? 'Final results' : 'Next round'} {nextIn > 0 ? `in ${nextIn}s` : 'now…'}
        </p>
      </main>
    </div>
  )
}
