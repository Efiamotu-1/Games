import { useEffect, useState } from 'react'
import type { MultiplayerGameProps } from '../registry'
import type { Player, Room } from '../../shared/types'
import BackToLobbyButton from '../../arcade/BackToLobbyButton'
import RoomLeaderboard from '../../arcade/RoomLeaderboard'
import { ShowChat } from '../../arcade/chatSlot'
import { leaveRoom } from '../../shared/roomApi'
import { recordGameResult } from '../../shared/ranking'
import { hasHostControls } from '../../shared/hosting'
import { play } from '../../shared/effects'
import { useCategoriesSubmissions } from '../categories/useCategoriesSubmissions'
import { submitSolve } from '../emoji-pictionary/emojiApi'
import { endLiarsGame, nextTurn, revealTurn, startLiars, writeTurn } from './liarsApi'
import { isLiarsPayload, newLiarsPayload, newTurn, type LiarsPayload, type Verdict } from './rules'

/** The host's device reveals once everyone has voted; the others step in later if it hasn't. */
const FALLBACK_MS = 3000

type Votes = ReturnType<typeof useCategoriesSubmissions>

const LABEL: Record<Verdict, string> = { truth: 'Truth', lie: 'Lie' }

export default function MultiplayerLiars({ room, selfId, onExit }: MultiplayerGameProps) {
  const votes = useCategoriesSubmissions(room.code)
  const payload = isLiarsPayload(room.roundPayload) ? room.roundPayload : null
  const isHost = hasHostControls(room.players.find((p) => p.id === selfId))

  if (room.status === 'finished') {
    return <FinalResults room={room} scores={payload?.scores ?? {}} selfId={selfId} isHost={isHost} onExit={onExit} />
  }

  if (!payload || payload.order.length === 0) {
    return (
      <div className="min-h-screen flex items-center justify-center px-4">
        <p className="text-neutral-400 animate-pulse">Shuffling the cards…</p>
      </div>
    )
  }

  return <Turn key={room.roundNumber} room={room} payload={payload} votes={votes} selfId={selfId} isHost={isHost} onExit={onExit} />
}

function Turn({
  room,
  payload,
  votes,
  selfId,
  isHost,
  onExit,
}: {
  room: Room
  payload: LiarsPayload
  votes: Votes
  selfId: string
  isHost: boolean
  onExit: () => void
}) {
  const turn = room.roundNumber
  const { phase, card, prompt, claim } = payload
  const speakerId = payload.order[(turn - 1) % payload.order.length]
  const speaker = room.players.find((p) => p.id === speakerId)
  const speakerName = speaker?.nickname ?? 'Someone'
  const isSpeaker = speakerId === selfId
  const [text, setText] = useState('')
  const [picked, setPicked] = useState<Verdict | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const voters = room.players.filter((p) => p.id !== speakerId)
  const voted = new Set(votes.filter((s) => s.roundNumber === turn && s.submitted).map((s) => s.playerId))
  const myVote = picked ?? (votes.find((s) => s.roundNumber === turn && s.playerId === selfId && s.submitted)?.answer as Verdict | undefined) ?? null
  const everyoneVoted = voters.length > 0 && voters.every((p) => voted.has(p.id))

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

  useEffect(() => {
    if (phase !== 'voting' || !everyoneVoted) return
    let timer = window.setTimeout(function attempt() {
      revealTurn(room.code, turn, payload, speakerId).catch(() => {
        timer = window.setTimeout(attempt, 2000)
      })
    }, isHost ? 800 : 800 + FALLBACK_MS)
    return () => window.clearTimeout(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, everyoneVoted, isHost])

  // A speaker who has left can't take their turn, so the host moves on.
  const stuck = !speaker && phase !== 'reveal'
  useEffect(() => {
    if (stuck && isHost) nextTurn(room, payload).catch(() => {})
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stuck, isHost])

  useEffect(() => {
    if (phase === 'reveal') play('finish')
  }, [phase])

  const submitClaim = () => {
    const value = text.trim()
    if (value) void run(() => writeTurn(room.code, turn, payload.v, { ...payload, phase: 'voting', claim: value }))
  }

  const vote = (choice: Verdict) =>
    void run(async () => {
      await submitSolve(room.code, selfId, turn, choice, 0, Date.now())
      setPicked(choice)
    })

  const fooled = Object.values(payload.votes).filter((v) => v !== card).length
  const namesFor = (choice: Verdict) =>
    room.players.filter((p) => payload.votes[p.id] === choice).map((p) => p.nickname).join(', ') || 'Nobody'

  return (
    <div className="min-h-screen flex flex-col items-center px-4 py-6 sm:py-10">
      <ShowChat />
      <header className="w-full max-w-2xl flex items-center justify-between mb-6">
        <p className="text-sm font-semibold tracking-tight">Liar's Challenge</p>
        <p className="text-xs text-neutral-500">
          Turn {turn} of {payload.totalTurns}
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

      <main className="w-full max-w-2xl flex-1 space-y-6 animate-pop-in pb-24">
        <div className="flex flex-wrap justify-center gap-2">
          {room.players.map((p: Player) => (
            <span
              key={p.id}
              className={`flex items-center gap-2 rounded-full border px-3 py-1 text-xs ${
                p.id === speakerId ? 'border-violet-400 bg-violet-500/15 text-violet-200' : 'border-neutral-800 text-neutral-400'
              }`}
            >
              <span className="h-2 w-2 rounded-full" style={{ backgroundColor: p.color }} />
              {p.nickname}
              {p.id === selfId && ' (you)'}
              <span className="tabular-nums text-neutral-500">{payload.scores[p.id] ?? 0}</span>
              {phase === 'voting' && voted.has(p.id) && '✓'}
            </span>
          ))}
        </div>

        <div className="rounded-3xl border border-neutral-800 bg-neutral-900/60 p-6 sm:p-10 text-center space-y-5">
          <p className="text-sm uppercase tracking-widest text-neutral-500">{prompt}</p>

          {phase === 'claim' &&
            (isSpeaker ? (
              <>
                <h1 className={`text-3xl font-semibold ${card === 'truth' ? 'text-emerald-300' : 'text-rose-300'}`}>
                  {card === 'truth' ? 'Tell the TRUTH' : 'LIE'}
                </h1>
                <p className="text-xs text-neutral-500">Only you can see this. Keep your screen to yourself.</p>
                <textarea
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  maxLength={220}
                  rows={3}
                  autoFocus
                  placeholder="Make your claim…"
                  className="w-full rounded-xl border border-neutral-700 bg-neutral-950 px-4 py-3 outline-none focus:border-violet-400"
                />
                <button
                  onClick={submitClaim}
                  disabled={busy || !text.trim()}
                  className="w-full rounded-2xl bg-violet-500 py-3 font-semibold text-white hover:bg-violet-400 disabled:opacity-40"
                >
                  Make the claim
                </button>
                {payload.swapped ? (
                  <p className="text-xs text-neutral-600">You've used your topic change for this turn.</p>
                ) : (
                  <button
                    onClick={() =>
                      void run(() => writeTurn(room.code, turn, payload.v, { ...payload, ...newTurn(prompt), card, swapped: true }))
                    }
                    disabled={busy}
                    className="text-xs text-neutral-500 hover:text-neutral-300"
                  >
                    Different topic (once)
                  </button>
                )}
              </>
            ) : (
              <h1 className="text-2xl font-semibold animate-pulse">{speakerName} is preparing a claim…</h1>
            ))}

          {phase !== 'claim' && <h1 className="text-xl sm:text-2xl font-semibold break-words">“{claim}”</h1>}

          {phase === 'voting' && (
            <>
              <p className="text-sm text-neutral-400">
                {isSpeaker ? 'Answer their questions with a straight face.' : `Ask ${speakerName} anything, then vote.`}
              </p>
              {!isSpeaker && (
                <div className="grid grid-cols-2 gap-3">
                  {(['truth', 'lie'] as const).map((choice) => (
                    <button
                      key={choice}
                      onClick={() => vote(choice)}
                      disabled={busy}
                      className={`rounded-2xl py-4 font-semibold text-white disabled:opacity-40 ${
                        choice === 'truth' ? 'bg-emerald-500/90 hover:bg-emerald-400' : 'bg-rose-500/90 hover:bg-rose-400'
                      } ${myVote && myVote !== choice ? 'opacity-35' : ''}`}
                    >
                      {LABEL[choice]}
                      {myVote === choice && ' ✓'}
                    </button>
                  ))}
                </div>
              )}
              <p className="text-xs text-neutral-500">
                {voters.filter((p) => voted.has(p.id)).length} of {voters.length} voted
              </p>
              {isHost && (
                <button
                  onClick={() => void run(() => revealTurn(room.code, turn, payload, speakerId))}
                  disabled={busy}
                  className="text-xs text-neutral-500 hover:text-neutral-300"
                >
                  Reveal now
                </button>
              )}
            </>
          )}

          {phase === 'reveal' && (
            <>
              <p className={`text-3xl font-bold ${card === 'truth' ? 'text-emerald-300' : 'text-rose-300'}`}>
                It was {card === 'truth' ? 'the TRUTH' : 'a LIE'}
              </p>
              <div className="space-y-1 text-sm text-neutral-400">
                <p>Voted truth: {namesFor('truth')}</p>
                <p>Voted lie: {namesFor('lie')}</p>
                <p className="text-violet-300">
                  {speakerName} fooled {fooled} {fooled === 1 ? 'player' : 'players'} (+{fooled})
                </p>
              </div>
              {isHost ? (
                <button
                  onClick={() => void run(() => nextTurn(room, payload))}
                  disabled={busy}
                  className="w-full rounded-2xl bg-violet-500 py-3 font-semibold text-white hover:bg-violet-400 disabled:opacity-50"
                >
                  {turn >= payload.totalTurns ? 'See results' : 'Next turn'}
                </button>
              ) : (
                <p className="text-xs text-neutral-500 animate-pulse">Waiting for the host to continue…</p>
              )}
            </>
          )}

          {error && <p className="text-sm text-rose-400">{error}</p>}
        </div>

        {isHost && (
          <div className="flex justify-center gap-6">
            {phase === 'claim' && !isSpeaker && (
              <button onClick={() => void run(() => nextTurn(room, payload))} className="text-xs text-neutral-600 hover:text-neutral-400">
                Skip {speakerName}
              </button>
            )}
            <button
              onClick={() => window.confirm('End the game for everyone?') && void run(() => endLiarsGame(room.code))}
              className="text-xs text-neutral-600 hover:text-neutral-400"
            >
              End game
            </button>
          </div>
        )}
      </main>
    </div>
  )
}

function FinalResults({
  room,
  scores,
  selfId,
  isHost,
  onExit,
}: {
  room: Room
  scores: Record<string, number>
  selfId: string
  isHost: boolean
  onExit: () => void
}) {
  const [busy, setBusy] = useState(false)
  const rows = room.players.map((player) => ({ player, score: scores[player.id] ?? 0 })).sort((a, b) => b.score - a.score)
  const top = rows[0]?.score ?? 0

  // Add the game to the room's ranking. Every device may try; it is recorded once.
  useEffect(() => {
    if (top > 0) recordGameResult(room, rows).catch(() => {})
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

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
              onClick={() => {
                setBusy(true)
                startLiars(room.code, newLiarsPayload()).finally(() => setBusy(false))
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
