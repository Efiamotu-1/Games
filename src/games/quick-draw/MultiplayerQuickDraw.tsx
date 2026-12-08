import { useEffect, useRef, useState } from 'react'
import BackToLobbyButton from '../../arcade/BackToLobbyButton'
import { hasHostControls } from '../../shared/hosting'
import { recordGameResult } from '../../shared/ranking'
import { leaveRoom } from '../../shared/roomApi'
import { serverNow, syncServerTime } from '../../shared/serverTime'
import { useNow } from '../../shared/useNow'
import { useRaceProgress } from '../../shared/useRaceProgress'
import type { Player, Room } from '../../shared/types'
import type { MultiplayerGameProps } from '../registry'
import DrawingCanvas from './DrawingCanvas'
import PenTools from './PenTools'
import { COLOURS, SIZES } from './pen'
import { chooseWord, nextTurn, rematchQuickDraw, revealTurn, saveSolve } from './quickDrawApi'
import {
  FALLBACK_SECONDS,
  isQuickDrawPayload,
  isRightGuess,
  isSolveFor,
  toQuickDrawMode,
  type QuickDrawPayload,
} from './rules'
import { useDrawChannel } from './useDrawChannel'
import { answersFor } from './words'

export default function MultiplayerQuickDraw({ room, selfId, onExit }: MultiplayerGameProps) {
  if (!isQuickDrawPayload(room.roundPayload) || room.roundPayload.order.length === 0) {
    return (
      <div className="min-h-screen flex items-center justify-center px-4">
        <p className="text-neutral-400 animate-pulse">Sharpening pencils…</p>
      </div>
    )
  }
  if (room.status === 'finished') {
    return <FinalResults room={room} payload={room.roundPayload} selfId={selfId} onExit={onExit} />
  }
  return <Game room={room} payload={room.roundPayload} selfId={selfId} onExit={onExit} />
}

function Game({ room, payload, selfId, onExit }: MultiplayerGameProps & { payload: QuickDrawPayload }) {
  const mode = toQuickDrawMode(room.mode)
  const turn = room.roundNumber
  const turnKey = `${room.startedAt}:${turn}`
  const artistId = payload.order[(turn - 1) % payload.order.length]
  const artist = room.players.find((p) => p.id === artistId)
  const isArtist = artistId === selfId
  const isHost = hasHostControls(room.players.find((p) => p.id === selfId))
  const { phase, word } = payload

  useNow(250) // re-renders often enough to drive the clock below
  const now = serverNow()
  const secondsLeft = Math.max(0, Math.ceil((payload.endsAt - now) / 1000))

  const progress = useRaceProgress(room.code)
  const [solvedKey, setSolvedKey] = useState<string | null>(null)
  const solved = new Set(progress.filter((p) => isSolveFor(p.result, turnKey)).map((p) => p.playerId))
  if (solvedKey === turnKey) solved.add(selfId)
  const guessers = room.players.filter((p) => p.id !== artistId)
  const allSolved = guessers.length > 0 && guessers.every((p) => solved.has(p.id))

  const channel = useDrawChannel(room.code, turnKey, isArtist)
  const [colour, setColour] = useState(COLOURS[0])
  const [size, setSize] = useState(SIZES[1])
  const [guess, setGuess] = useState('')
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    void syncServerTime()
  }, [])

  const fail = (e: unknown) => setError((e as { message?: string } | null)?.message || 'Something went wrong.')

  // Moves the game on when a phase is over. The host goes first; the others cover if the host's device is asleep.
  const stepping = useRef<string | null>(null)
  const grace = isHost ? 0 : FALLBACK_SECONDS * 1000
  const timeUp = now >= payload.endsAt + grace
  const due = !artist || timeUp || (phase === 'draw' && allSolved && isHost)
  useEffect(() => {
    const step = `${turnKey}:${phase}`
    if (!due || stepping.current === step) return
    // If the artist has gone, only the host skips the turn.
    if (!artist && !timeUp && !isHost) return
    stepping.current = step
    const action = !artist
      ? nextTurn(room.code, turn, payload, mode)
      : phase === 'choose'
        ? chooseWord(room.code, turn, payload, payload.choices[0], mode)
        : phase === 'draw'
          ? revealTurn(room.code, turn, payload, artistId, turnKey)
          : nextTurn(room.code, turn, payload, mode)
    // Try again shortly if it didn't go through.
    action.catch(fail).finally(() => window.setTimeout(() => (stepping.current = null), 2000))
  })

  function submitGuess(e: React.FormEvent) {
    e.preventDefault()
    const text = guess.trim()
    if (!text || !word || solved.has(selfId) || serverNow() > payload.endsAt) return
    setGuess('')
    const correct = isRightGuess(text, answersFor(word))
    channel.sendGuess({ id: crypto.randomUUID(), playerId: selfId, text: correct ? '' : text, correct })
    if (!correct) return
    setSolvedKey(turnKey)
    const left = (payload.endsAt - serverNow()) / (mode.seconds * 1000)
    saveSolve(room.code, selfId, { turnKey, left }).catch((err) => {
      setSolvedKey(null)
      fail(err)
    })
  }

  const nameOf = (id: string) => room.players.find((p) => p.id === id)?.nickname ?? 'Someone'
  const artistName = artist?.nickname ?? 'Someone'
  const iSolved = solved.has(selfId)

  return (
    <div className="min-h-screen flex flex-col items-center px-4 py-8">
      <header className="w-full max-w-2xl flex items-center justify-between mb-4">
        <p className="text-sm font-semibold tracking-tight">Quick Draw</p>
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

      <main className="w-full max-w-2xl space-y-4 pb-20">
        <div className="flex flex-wrap justify-center gap-2">
          {room.players.map((p) => (
            <span
              key={p.id}
              className={`flex items-center gap-2 rounded-full border px-3 py-1 text-xs ${
                p.id === artistId
                  ? 'border-violet-400 bg-violet-500/15 text-violet-200'
                  : solved.has(p.id) && phase === 'draw'
                    ? 'border-emerald-400 bg-emerald-500/15 text-emerald-200'
                    : 'border-neutral-800 text-neutral-400'
              }`}
            >
              <span className="h-2 w-2 rounded-full" style={{ backgroundColor: p.color }} />
              {p.nickname}
              {p.id === selfId && ' (you)'}
              <span className="tabular-nums text-neutral-500">{payload.scores[p.id] ?? 0}</span>
              {p.id === artistId && <span title="Drawing">✏️</span>}
            </span>
          ))}
        </div>

        {phase === 'choose' && (
          <div className="rounded-3xl border border-neutral-800 bg-neutral-900/60 p-8 text-center space-y-5">
            {isArtist ? (
              <>
                <h1 className="text-2xl font-semibold">Pick a word to draw</h1>
                <div className="grid gap-3 sm:grid-cols-3">
                  {payload.choices.map((c) => (
                    <button
                      key={c}
                      onClick={() => chooseWord(room.code, turn, payload, c, mode).catch(fail)}
                      className="rounded-2xl bg-violet-500 py-4 font-semibold text-white hover:bg-violet-400"
                    >
                      {c}
                    </button>
                  ))}
                </div>
              </>
            ) : (
              <h1 className="text-2xl font-semibold animate-pulse">{artistName} is picking a word…</h1>
            )}
            <p className="text-sm text-neutral-500 tabular-nums">{secondsLeft}s</p>
          </div>
        )}

        {phase !== 'choose' && word && (
          <>
            <div className="flex items-center justify-between gap-3">
              <p className="text-lg font-semibold tracking-wide">
                {phase === 'reveal' ? (
                  <>The word was {word}</>
                ) : isArtist ? (
                  <>Draw: {word}</>
                ) : iSolved ? (
                  <span className="text-emerald-300">You got it: {word}</span>
                ) : (
                  // One underscore per letter, with wider gaps between words.
                  <span className="font-mono whitespace-pre">{word.replace(/[a-z]/gi, '_').split('').join(' ')}</span>
                )}
              </p>
              {phase === 'draw' && (
                <p className={`text-lg font-semibold tabular-nums ${secondsLeft <= 10 ? 'text-rose-400' : 'text-neutral-400'}`}>
                  {secondsLeft}s
                </p>
              )}
            </div>

            <DrawingCanvas
              key={turnKey}
              strokes={channel.strokes}
              pen={
                isArtist && phase === 'draw'
                  ? { color: colour, size, onStart: channel.startStroke, onMove: channel.extendStroke }
                  : undefined
              }
            />

            {isArtist && phase === 'draw' && (
              <PenTools
                colour={colour}
                size={size}
                onColour={setColour}
                onSize={setSize}
                onUndo={() => channel.replaceBoard((s) => s.slice(0, -1))}
                onClear={() => channel.replaceBoard(() => [])}
              />
            )}

            {phase === 'draw' && !isArtist && !iSolved && (
              <form onSubmit={submitGuess} className="flex gap-2">
                <input
                  value={guess}
                  onChange={(e) => setGuess(e.target.value)}
                  maxLength={40}
                  autoFocus
                  autoComplete="off"
                  placeholder="What is it?"
                  className="min-w-0 flex-1 rounded-xl border border-neutral-700 bg-neutral-950 px-4 py-3 outline-none focus:border-violet-400"
                />
                <button className="rounded-xl bg-violet-500 px-5 font-semibold text-white hover:bg-violet-400">Guess</button>
              </form>
            )}

            {phase === 'reveal' ? (
              <div className="rounded-2xl border border-neutral-800 bg-neutral-900/60 p-4 text-center text-sm space-y-1">
                {Object.keys(payload.gained).length === 0 ? (
                  <p className="text-neutral-400">Nobody got it.</p>
                ) : (
                  Object.entries(payload.gained)
                    .sort((a, b) => b[1] - a[1])
                    .map(([id, points]) => (
                      <p key={id}>
                        {nameOf(id)} <span className="text-emerald-300">+{points}</span>
                      </p>
                    ))
                )}
                <p className="pt-1 text-xs text-neutral-500">
                  {turn >= payload.totalTurns ? 'Final results' : 'Next turn'} in {secondsLeft}s…
                </p>
              </div>
            ) : (
              <ul aria-live="polite" className="space-y-1 text-sm">
                {channel.guesses
                  .slice(-6)
                  .reverse()
                  .map((g) => (
                    <li key={g.id} className={g.correct ? 'text-emerald-300' : 'text-neutral-400'}>
                      <span className="text-neutral-500">{nameOf(g.playerId)}: </span>
                      {g.correct ? 'got it!' : g.text}
                    </li>
                  ))}
              </ul>
            )}
          </>
        )}

        {error && <p className="text-center text-sm text-rose-400">{error}</p>}
      </main>
    </div>
  )
}

function FinalResults({ room, payload, selfId, onExit }: { room: Room; payload: QuickDrawPayload; selfId: string; onExit: () => void }) {
  const [busy, setBusy] = useState(false)
  const isHost = hasHostControls(room.players.find((p) => p.id === selfId))
  const rows: { player: Player; score: number }[] = room.players
    .map((p) => ({ player: p, score: payload.scores[p.id] ?? 0 }))
    .sort((a, b) => b.score - a.score)
  const top = rows[0]?.score ?? 0

  // Add the game to the room's ranking. Every device may try; it is recorded once.
  useEffect(() => {
    if (top > 0) recordGameResult(room, rows).catch(() => {})
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  async function playAgain() {
    setBusy(true)
    try {
      await rematchQuickDraw(room.code)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="min-h-screen flex flex-col items-center px-4 py-10">
      <main className="w-full max-w-2xl space-y-6 pb-24 animate-pop-in">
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
              <span className="h-3 w-3 shrink-0 rounded-full" style={{ backgroundColor: player.color }} />
              <p className="min-w-0 flex-1 truncate font-medium">{player.nickname}</p>
              <p className="text-sm text-neutral-300 tabular-nums">{score} pts</p>
            </div>
          ))}
        </div>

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
