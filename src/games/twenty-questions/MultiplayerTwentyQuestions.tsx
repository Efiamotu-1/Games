import { useEffect, useRef, useState } from 'react'
import type { MultiplayerGameProps } from '../registry'
import type { Player, Room } from '../../shared/types'
import BackToLobbyButton from '../../arcade/BackToLobbyButton'
import SkipTurnButton from '../../arcade/SkipTurnButton'
import RoomLeaderboard from '../../arcade/RoomLeaderboard'
import { leaveRoom } from '../../shared/roomApi'
import { endTwentyQuestionsGame, nextRound, rematchTwentyQuestions, writeRound } from './twentyQApi'
import { recordGameResult } from '../../shared/ranking'
import {
  CATEGORIES,
  STUMP_POINTS,
  askersFor,
  guesserPoints,
  isTwentyQPayload,
  newTwentyQPayload,
  questionsUsed,
  randomIdea,
  toTwentyQMode,
  type Answer,
  type SecretCategory,
  type TwentyQMode,
  type TwentyQPayload,
} from './types'
import { hasHostControls } from '../../shared/hosting'
import { play } from '../../shared/effects'

export default function MultiplayerTwentyQuestions({ room, selfId, onExit }: MultiplayerGameProps) {
  const mode = toTwentyQMode(room.mode)
  const payload: TwentyQPayload = isTwentyQPayload(room.roundPayload) ? room.roundPayload : newTwentyQPayload()
  const self = room.players.find((p) => p.id === selfId)
  const isHost = hasHostControls(self)

  if (room.status === 'finished') {
    return <FinalResults room={room} payload={payload} selfId={selfId} isHost={isHost} onExit={onExit} />
  }

  const order = payload.order.length > 0 ? payload.order : room.players.map((p) => p.id)
  const round = room.roundNumber
  const thinkerId = order[(round - 1) % order.length]
  const thinker = room.players.find((p) => p.id === thinkerId) ?? null

  return (
    <RoundScreen
      key={round}
      roomCode={room.code}
      players={room.players}
      payload={{ ...payload, order }}
      round={round}
      thinker={thinker}
      thinkerId={thinkerId}
      mode={mode}
      isHost={isHost}
      selfId={selfId}
      onExit={onExit}
    />
  )
}

function RoundScreen({
  roomCode,
  players,
  payload,
  round,
  thinker,
  thinkerId,
  mode,
  isHost,
  selfId,
  onExit,
}: {
  roomCode: string
  players: Player[]
  payload: TwentyQPayload
  round: number
  thinker: Player | null
  thinkerId: string
  mode: TwentyQMode
  isHost: boolean
  selfId: string
  onExit: () => void
}) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [category, setCategory] = useState<SecretCategory>('Animal')
  const [secretInput, setSecretInput] = useState('')
  const [text, setText] = useState('')
  const [asGuess, setAsGuess] = useState(false)
  const logEnd = useRef<HTMLDivElement>(null)

  const isThinker = thinkerId === selfId
  const used = questionsUsed(payload.log)
  const limit = mode.limit
  const outOfQuestions = used >= limit
  const presentIds = players.map((p) => p.id)
  const askers = askersFor(payload.order, thinkerId, presentIds)
  const askerId = askers.length > 0 ? askers[payload.turn % askers.length] : null
  const asker = players.find((p) => p.id === askerId) ?? null
  const isMyAsk = askerId === selfId
  const phase = payload.phase
  const isLastRound = round >= payload.totalRounds
  const thinkerName = thinker?.nickname ?? 'Someone'
  const nameOf = (id: string) => players.find((p) => p.id === id)?.nickname ?? 'Someone'

  // If the thinker has left, or nobody is left to ask, the host moves on to the next round.
  const stuck = phase !== 'reveal' && (!thinker || askers.length === 0)
  useEffect(() => {
    if (!stuck || !isHost) return
    nextRound(roomCode, round, payload, mode).catch(() => {})
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stuck, isHost, round])

  // A tune when the answer is revealed, and a tick for each new answer before that.
  useEffect(() => {
    if (phase === 'reveal') play('finish')
  }, [phase])
  useEffect(() => {
    if (payload.log.length) play('tick')
  }, [payload.log.length])

  useEffect(() => {
    logEnd.current?.scrollIntoView({ block: 'nearest' })
  }, [payload.log.length, payload.pending])

  async function run(action: () => Promise<unknown>) {
    if (busy) return
    setBusy(true)
    setError(null)
    try {
      await action()
    } catch (e) {
      setError((e as { message?: string } | null)?.message || 'Something went wrong.')
    } finally {
      setBusy(false)
    }
  }

  function write(next: TwentyQPayload) {
    return run(async () => {
      const ok = await writeRound(roomCode, round, payload.v, next)
      if (!ok) setError('That moved on before it went through. Try again.')
    })
  }

  function submitSecret() {
    const secret = secretInput.trim()
    if (!secret) return
    write({ ...payload, phase: 'asking', secret, category, log: [], pending: null, turn: 0, finalGuesses: 0, winnerId: null })
  }

  function submitAsk() {
    const value = text.trim()
    if (!value || !askerId) return
    const kind = outOfQuestions || asGuess ? 'guess' : 'question'
    setText('')
    setAsGuess(false)
    write({ ...payload, pending: { askerId, kind, text: value } })
  }

  function answer(a: Answer) {
    const pending = payload.pending
    if (!pending) return
    const entry = { askerId: pending.askerId, kind: pending.kind, text: pending.text, answer: a }
    const log = [...payload.log, entry]
    const base = { ...payload, log, pending: null, turn: payload.turn + 1 }

    if (pending.kind === 'question') {
      write(base)
      return
    }
    if (a === 'yes') {
      const pts = guesserPoints(used, limit)
      write({
        ...base,
        phase: 'reveal',
        winnerId: pending.askerId,
        scores: { ...payload.scores, [pending.askerId]: (payload.scores[pending.askerId] ?? 0) + pts },
      })
      return
    }
    const finalGuesses = outOfQuestions ? payload.finalGuesses + 1 : payload.finalGuesses
    if (outOfQuestions && finalGuesses >= askers.length) {
      write({
        ...base,
        finalGuesses,
        phase: 'reveal',
        winnerId: null,
        scores: { ...payload.scores, [thinkerId]: (payload.scores[thinkerId] ?? 0) + STUMP_POINTS },
      })
      return
    }
    write({ ...base, finalGuesses })
  }

  // Who the game is waiting on, if it has been waiting on them since the last move.
  const waitingOn = phase === 'secret' ? thinker : phase === 'asking' ? (payload.pending ? thinker : asker) : null

  /** The host moves past a player who isn't there: an asker loses their go, a thinker loses their round. */
  function skipWaiting() {
    if (!waitingOn) return
    if (waitingOn.id === thinkerId) run(() => nextRound(roomCode, round, payload, mode))
    else write({ ...payload, turn: payload.turn + 1 })
  }

  function giveUp() {
    if (!window.confirm('Reveal the answer and end this round?')) return
    write({
      ...payload,
      phase: 'reveal',
      pending: null,
      winnerId: null,
      scores: { ...payload.scores, [thinkerId]: (payload.scores[thinkerId] ?? 0) + STUMP_POINTS },
    })
  }

  function advance() {
    run(() => nextRound(roomCode, round, payload, mode))
  }

  function endGame() {
    if (window.confirm('End the game for everyone?')) run(() => endTwentyQuestionsGame(roomCode))
  }

  const pending = payload.pending

  return (
    <div className="min-h-screen flex flex-col items-center px-4 py-6 sm:py-10">
      <header className="w-full max-w-2xl flex items-center justify-between mb-6">
        <p className="text-sm font-semibold tracking-tight">20 Questions</p>
        <p className="text-xs text-neutral-500">
          Round {round} of {payload.totalRounds}
        </p>
        <button
          onClick={() => {
            leaveRoom(selfId).catch(() => {})
            onExit()
          }}
          className="text-sm text-neutral-500 hover:text-neutral-300"
        >
          ← Leave
        </button>
      </header>

      <main className="w-full max-w-2xl flex-1 space-y-6 animate-pop-in">
        <div className="flex flex-wrap justify-center gap-2">
          {players.map((p) => (
            <span
              key={p.id}
              className={`flex items-center gap-2 rounded-full border px-3 py-1 text-xs ${
                p.id === thinkerId
                  ? 'border-violet-400 bg-violet-500/15 text-violet-200'
                  : p.id === askerId && phase === 'asking' && !pending
                    ? 'border-sky-400 bg-sky-500/15 text-sky-200'
                    : 'border-neutral-800 text-neutral-400'
              }`}
            >
              <span className="h-2 w-2 rounded-full" style={{ backgroundColor: p.color }} />
              {p.nickname}
              {p.id === selfId && ' (you)'}
              <span className="tabular-nums text-neutral-500">{payload.scores[p.id] ?? 0}</span>
              {p.id === thinkerId && <span title="Thinker">🧠</span>}
            </span>
          ))}
        </div>

        <div className="rounded-3xl border border-neutral-800 bg-neutral-900/60 p-6 sm:p-10 text-center space-y-5">
          {phase === 'secret' && (
            <>
              <p className="text-sm uppercase tracking-widest text-neutral-500">{isThinker ? 'You are the thinker' : `${thinkerName} is the thinker`}</p>
              {isThinker ? (
                <>
                  <h1 className="text-2xl sm:text-3xl font-semibold">Think of something</h1>
                  <div className="flex flex-wrap justify-center gap-2">
                    {CATEGORIES.map((c) => (
                      <button
                        key={c}
                        type="button"
                        onClick={() => setCategory(c)}
                        className={`rounded-full border px-3 py-1.5 text-sm ${
                          category === c ? 'border-violet-400 bg-violet-500/15 text-violet-200' : 'border-neutral-800 text-neutral-400 hover:border-neutral-700'
                        }`}
                      >
                        {c}
                      </button>
                    ))}
                  </div>
                  <input
                    value={secretInput}
                    onChange={(e) => setSecretInput(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && submitSecret()}
                    maxLength={60}
                    placeholder={`Your secret ${category.toLowerCase()}…`}
                    className="w-full rounded-xl border border-neutral-700 bg-neutral-950 px-4 py-3 text-center text-lg outline-none focus:border-violet-400"
                  />
                  <button type="button" onClick={() => setSecretInput(randomIdea(category))} className="text-sm text-neutral-400 hover:text-neutral-200">
                    🎲 Give me an idea
                  </button>
                  <button
                    onClick={submitSecret}
                    disabled={busy || !secretInput.trim()}
                    className="w-full rounded-2xl bg-violet-500 py-3 font-semibold text-white hover:bg-violet-400 disabled:opacity-40"
                  >
                    Lock it in
                  </button>
                  <p className="text-xs text-neutral-500">Everyone else only sees the category, not the word.</p>
                </>
              ) : (
                <h1 className="text-2xl font-semibold animate-pulse">{thinkerName} is thinking of something…</h1>
              )}
            </>
          )}

          {phase === 'asking' && (
            <>
              <div className="space-y-1">
                <p className="text-sm uppercase tracking-widest text-neutral-500">
                  {payload.category} · {Math.min(used, limit)} of {limit} questions used
                </p>
                {isThinker && (
                  <p className="text-sm text-violet-300">
                    Your secret: <span className="font-semibold">{payload.secret}</span>
                  </p>
                )}
              </div>

              <div className="max-h-64 overflow-y-auto space-y-2 text-left">
                {payload.log.length === 0 && !pending && <p className="text-center text-sm text-neutral-600">No questions yet.</p>}
                {payload.log.map((e, i) => (
                  <LogRow key={i} name={nameOf(e.askerId)} entry={e} />
                ))}
                {pending && (
                  <div className="rounded-xl border border-neutral-700 px-3 py-2 text-sm">
                    <span className="text-neutral-500">{nameOf(pending.askerId)}: </span>
                    {pending.kind === 'guess' && <span className="text-amber-300">Is it </span>}
                    {pending.text}
                    {pending.kind === 'guess' && <span className="text-amber-300">?</span>}
                  </div>
                )}
                <div ref={logEnd} />
              </div>

              {pending ? (
                isThinker ? (
                  pending.kind === 'question' ? (
                    <div className="grid grid-cols-3 gap-3">
                      <AnswerButton onClick={() => answer('yes')} disabled={busy} className="bg-emerald-500/90 hover:bg-emerald-400">Yes</AnswerButton>
                      <AnswerButton onClick={() => answer('sometimes')} disabled={busy} className="bg-amber-500/90 hover:bg-amber-400">Sometimes</AnswerButton>
                      <AnswerButton onClick={() => answer('no')} disabled={busy} className="bg-rose-500/90 hover:bg-rose-400">No</AnswerButton>
                    </div>
                  ) : (
                    <div className="space-y-2">
                      <p className="text-sm text-amber-300">{nameOf(pending.askerId)} is guessing. Is that right?</p>
                      <div className="grid grid-cols-2 gap-3">
                        <AnswerButton onClick={() => answer('yes')} disabled={busy} className="bg-emerald-500/90 hover:bg-emerald-400">Correct!</AnswerButton>
                        <AnswerButton onClick={() => answer('no')} disabled={busy} className="bg-rose-500/90 hover:bg-rose-400">Not it</AnswerButton>
                      </div>
                    </div>
                  )
                ) : (
                  <p className="text-xs text-neutral-500 animate-pulse">Waiting for {thinkerName} to answer…</p>
                )
              ) : isMyAsk ? (
                <div className="space-y-3">
                  <p className="text-sm font-medium text-sky-300">
                    {outOfQuestions ? 'Out of questions. Make your final guess!' : asGuess ? 'Your turn: take a guess' : 'Your turn: ask a yes/no question'}
                  </p>
                  <input
                    value={text}
                    onChange={(e) => setText(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && submitAsk()}
                    maxLength={120}
                    autoFocus
                    placeholder={outOfQuestions || asGuess ? 'I think it is…' : 'Is it bigger than a car?'}
                    className="w-full rounded-xl border border-neutral-700 bg-neutral-950 px-4 py-3 text-center outline-none focus:border-sky-400"
                  />
                  <div className="flex gap-3">
                    <button
                      onClick={submitAsk}
                      disabled={busy || !text.trim()}
                      className="flex-1 rounded-2xl bg-sky-500 py-3 font-semibold text-white hover:bg-sky-400 disabled:opacity-40"
                    >
                      {outOfQuestions || asGuess ? 'Guess' : 'Ask'}
                    </button>
                    {!outOfQuestions && (
                      <button
                        onClick={() => setAsGuess((g) => !g)}
                        className="rounded-2xl border border-neutral-700 px-4 py-3 text-sm hover:border-neutral-500"
                      >
                        {asGuess ? 'Ask instead' : 'I know it!'}
                      </button>
                    )}
                  </div>
                </div>
              ) : (
                <p className="text-xs text-neutral-500 animate-pulse">
                  {isThinker ? `Waiting for ${asker?.nickname ?? 'someone'} to ask…` : `${asker?.nickname ?? 'Someone'} is up…`}
                </p>
              )}
              {isThinker && !pending && (
                <button onClick={giveUp} className="text-xs text-neutral-600 hover:text-neutral-400">
                  End round and reveal
                </button>
              )}
            </>
          )}

          {phase === 'reveal' && (
            <>
              <p className="text-sm uppercase tracking-widest text-neutral-500">
                {payload.winnerId ? `${nameOf(payload.winnerId)} got it!` : `Stumped! ${thinkerName} wins the round`}
              </p>
              <h1 className="text-3xl sm:text-4xl font-semibold">{payload.secret}</h1>
              <p className="text-sm text-neutral-400">
                {payload.winnerId
                  ? `+${guesserPoints(used, limit)} point${guesserPoints(used, limit) === 1 ? '' : 's'} for ${nameOf(payload.winnerId)}`
                  : `+${STUMP_POINTS} points for ${thinkerName}`}
                {' · '}
                {used} question{used === 1 ? '' : 's'} asked
              </p>
              {isHost ? (
                <button
                  onClick={advance}
                  disabled={busy}
                  className="w-full rounded-2xl bg-violet-500 py-3 font-semibold text-white hover:bg-violet-400 disabled:opacity-50"
                >
                  {isLastRound ? 'See results' : 'Next round'}
                </button>
              ) : (
                <p className="text-xs text-neutral-500 animate-pulse">Waiting for the host to continue…</p>
              )}
            </>
          )}

          {isHost && waitingOn && waitingOn.id !== selfId && (
            <SkipTurnButton
              key={`${round}:${phase}:${payload.turn}:${payload.pending ? 'answer' : 'ask'}:${waitingOn.id}`}
              name={waitingOn.nickname}
              onSkip={skipWaiting}
              disabled={busy}
            />
          )}

          {error && <p className="text-sm text-rose-400">{error}</p>}
        </div>

        {isHost && (
          <div className="text-center">
            <button onClick={endGame} className="text-xs text-neutral-600 hover:text-neutral-400">
              End game
            </button>
          </div>
        )}
      </main>
    </div>
  )
}

function LogRow({ name, entry }: { name: string; entry: TwentyQPayload['log'][number] }) {
  const isGuess = entry.kind === 'guess'
  const tone =
    entry.answer === 'yes' ? 'text-emerald-300' : entry.answer === 'sometimes' ? 'text-amber-300' : 'text-rose-300'
  const label = isGuess ? (entry.answer === 'yes' ? 'Correct' : 'Not it') : entry.answer === 'yes' ? 'Yes' : entry.answer === 'no' ? 'No' : 'Sometimes'
  return (
    <div className="flex items-start gap-3 rounded-xl border border-neutral-800 px-3 py-2 text-sm">
      <p className="min-w-0 flex-1">
        <span className="text-neutral-500">{name}: </span>
        {isGuess ? `Is it ${entry.text}?` : entry.text}
      </p>
      <span className={`shrink-0 font-semibold ${tone}`}>{label}</span>
    </div>
  )
}

function AnswerButton({
  onClick,
  disabled,
  className,
  children,
}: {
  onClick: () => void
  disabled: boolean
  className: string
  children: React.ReactNode
}) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      className={`rounded-2xl py-4 font-semibold text-white disabled:opacity-40 disabled:cursor-not-allowed ${className}`}
    >
      {children}
    </button>
  )
}

function FinalResults({
  room,
  payload,
  selfId,
  isHost,
  onExit,
}: {
  room: Room
  payload: TwentyQPayload
  selfId: string
  isHost: boolean
  onExit: () => void
}) {
  const [busy, setBusy] = useState(false)
  const rows = room.players
    .map((p) => ({ player: p, score: payload.scores[p.id] ?? 0 }))
    .sort((a, b) => b.score - a.score)
  const top = rows[0]?.score ?? 0
  // Add the game to the room's ranking. Every device may try; it is recorded once.
  useEffect(() => {
    if (room.status === 'finished' && top > 0) recordGameResult(room, rows).catch(() => {})
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [room.status])

  async function playAgain() {
    setBusy(true)
    try {
      await rematchTwentyQuestions(room.code)
    } finally {
      setBusy(false)
    }
  }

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
              <p className="text-sm text-neutral-300 tabular-nums">{score} pt{score === 1 ? '' : 's'}</p>
            </div>
          ))}
        </div>

        <RoomLeaderboard roomCode={room.code} />

        <div className="flex flex-col gap-3 sm:flex-row">
          {isHost && (
            <button
              onClick={playAgain}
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
