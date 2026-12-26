import { useEffect, useRef, useState } from 'react'
import type { GameDefinition } from '../games/registry'
import { getOrCreatePlayerId, savePlayerId, clearPlayerId, newPlayerId, rememberOwnRoom } from '../shared/identity'
import { changeRoomGame, createRoomOnServer, joinRoomOnServer, leaveRoom, removePlayer, saveEmail, setPlayerMuted, setPlayerReady, setRoomMode } from '../shared/roomApi'
import { looksLikeEmail, rememberedEmail } from '../shared/email'
import PlayerEmail from './PlayerEmail'
import type { Room } from '../shared/types'
import GamePicker from './GamePicker'
import RoomLeaderboard from './RoomLeaderboard'
import SpecialEditionBanner from './SpecialEditionBanner'
import SpecialEditionPanel from './SpecialEditionPanel'
import EditionVoting from './EditionVoting'
import ClaimPrize from './ClaimPrize'
import RewardClaim from './RewardClaim'
import { useCanRunSpecialEdition, useSpecialEdition } from '../shared/specialEdition'
import RoomChat from './RoomChat'
import VoicePanel from './VoicePanel'
import { leaveVoice } from '../shared/voice'
import { hasHostControls } from '../shared/hosting'

interface LobbyScreenProps {
  /** The game the room has picked (or will start with, before the room exists). */
  game: GameDefinition
  room: Room | null
  roomCode: string | null
  notice: string | null
  onRoomReady: (roomCode: string) => void
  onExit: () => void
}

export default function LobbyScreen({ game, room, roomCode, notice, onRoomReady, onExit }: LobbyScreenProps) {
  const [startError, setStartError] = useState<string | null>(null)
  const edition = useSpecialEdition(roomCode ?? '')
  const selfId = roomCode ? getOrCreatePlayerId(roomCode) : null
  const starting = useRef(false)
  const canRunSpecialEdition = useCanRunSpecialEdition(roomCode ?? '', room?.players.find((p) => p.id === selfId))

  useEffect(() => {
    if (!selfId) return
    const currentSelfId = selfId
    function handleUnload() {
      leaveRoom(currentSelfId).catch(() => {})
    }
    window.addEventListener('beforeunload', handleUnload)
    return () => window.removeEventListener('beforeunload', handleUnload)
  }, [selfId])

  function handleExit() {
    if (selfId) {
      leaveRoom(selfId).catch(() => {})
      if (roomCode) clearPlayerId(roomCode)
    }
    leaveVoice()
    onExit()
  }

  const alreadyJoined = !!room && !!selfId && room.players.some((p) => p.id === selfId)

  if (!roomCode || !room || !selfId || !alreadyJoined) {
    return (
      <JoinScreen
        game={game}
        prefillRoomCode={roomCode}
        notice={notice}
        onExit={onExit}
        onCreateRoom={async (nickname, email) => {
          const id = newPlayerId()
          const created = await createRoomOnServer(game.id, id, nickname || 'Host')
          // A new room starts with the picked game's usual settings.
          await setRoomMode(created.code, game.defaultMode).catch(() => {})
          // Never let the optional email stop someone getting into the room.
          await saveEmail(created.code, id, email).catch(() => {})
          savePlayerId(created.code, id)
          rememberOwnRoom(created.code)
          onRoomReady(created.code)
        }}
        onJoinRoom={async (code, nickname, email) => {
          const upperCode = code.toUpperCase()
          const id = getOrCreatePlayerId(upperCode)
          await joinRoomOnServer(upperCode, id, nickname || 'Player')
          await saveEmail(upperCode, id, email).catch(() => {})
          onRoomReady(upperCode)
        }}
      />
    )
  }

  const currentRoom = room
  const self = currentRoom.players.find((p) => p.id === selfId)
  const controls = hasHostControls(self)
  const allReady = currentRoom.players.length >= game.minPlayers && currentRoom.players.every((p) => p.ready || (controls && p.id === selfId))
  const ModePicker = game.modePickerComponent
  const inviteUrl = `${window.location.origin}/room/${room.code}`

  async function toggleReady() {
    if (!self) return
    await setPlayerReady(self.id, !self.ready)
  }

  async function remove(playerId: string, nickname: string) {
    if (!window.confirm(`Remove ${nickname} from the room?`)) return
    setStartError(null)
    try {
      await removePlayer(currentRoom.code, playerId)
    } catch {
      setStartError('Could not remove that player. Try again.')
    }
  }

  async function toggleMute(playerId: string, muted: boolean) {
    setStartError(null)
    try {
      await setPlayerMuted(currentRoom.code, playerId, muted)
    } catch {
      setStartError('Could not change voice mute. Has schema_mute.sql been run?')
    }
  }

  async function startGame() {
    // A double tap must not start the game twice: each start would deal different letters.
    if (starting.current) return
    starting.current = true
    setStartError(null)
    try {
      const payload = game.getStartPayload?.() ?? ''
      await game.startGame?.(currentRoom.code, payload)
    } catch (e) {
      setStartError(e instanceof Error ? e.message : 'Could not start the game. Try again.')
    } finally {
      starting.current = false
    }
  }

  return (
    <div className="min-h-screen flex flex-col items-center px-4 py-6 sm:py-10">
      <header className="w-full max-w-2xl flex items-center justify-between mb-6 sm:mb-10">
        <button onClick={handleExit} className="flex items-center gap-2 text-base sm:text-lg font-semibold tracking-tight">
          <span className="inline-block w-2 h-2 sm:w-2.5 sm:h-2.5 rounded-full bg-violet-400 shadow-[0_0_12px_2px_rgba(167,139,250,0.7)]" />
          Party Arcade
        </button>
        <button onClick={handleExit} className="text-sm text-neutral-500 hover:text-neutral-300">
          ← Leave room
        </button>
      </header>

      <main className="w-full max-w-2xl flex-1 space-y-5 sm:space-y-6 animate-pop-in">
        <div className="text-center space-y-3">
          <p className="text-xs uppercase tracking-widest text-neutral-500">Room code</p>
          <p className="text-4xl sm:text-5xl font-bold tracking-[0.2em] text-violet-300">{room.code}</p>
          <InviteLinkButton url={inviteUrl} />
        </div>

        {edition?.status === 'voting' && self && <EditionVoting edition={edition} players={room.players} self={self} isOwner={canRunSpecialEdition} />}
        {edition && edition.status !== 'voting' && <SpecialEditionBanner roomCode={room.code} edition={edition} />}
        {edition && edition.status !== 'voting' && self && <ClaimPrize roomCode={room.code} self={self} edition={edition} />}
        {edition && edition.status !== 'voting' && self && <RewardClaim roomCode={room.code} self={self} edition={edition} />}

        <div className="rounded-2xl border border-neutral-800 bg-neutral-900/60 p-4 sm:p-5">
          <div className="flex items-center justify-between mb-4 gap-2 flex-wrap">
            <p className="text-sm font-medium text-neutral-300">Players ({room.players.length})</p>
            {room.players.length < game.minPlayers && (
              <p className="text-xs text-neutral-500">
                {game.minPlayers === 1 ? 'At least 1 player needed' : `At least ${game.minPlayers} players needed`}
              </p>
            )}
          </div>
          <div className="space-y-2">
            {room.players.map((p) => (
              <div
                key={p.id}
                className="flex items-center justify-between rounded-xl border border-neutral-800 bg-neutral-900/40 px-3 sm:px-4 py-3"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span
                    className="w-3 h-3 rounded-full shrink-0"
                    style={{ backgroundColor: p.color, boxShadow: `0 0 8px 1px ${p.color}66` }}
                  />
                  <span className="font-medium truncate">{p.nickname}</span>
                  {p.isHost && (
                    <span className="text-[10px] uppercase tracking-wide text-amber-300/80 border border-amber-400/25 rounded-full px-2 py-0.5 shrink-0">
                      Host
                    </span>
                  )}
                  {p.isCoHost && (
                    <span className="text-[10px] uppercase tracking-wide text-sky-300/80 border border-sky-400/25 rounded-full px-2 py-0.5 shrink-0">
                      Co-host
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-3 shrink-0 ml-2">
                  <span className={`text-xs font-medium ${p.ready ? 'text-emerald-400' : 'text-neutral-500'}`}>
                    {p.ready ? 'Ready' : 'Not ready'}
                  </span>
                  {p.muted && <span className="text-xs text-rose-300/80">🔇 Muted</span>}
                  {controls && p.id !== selfId && (
                    <button
                      onClick={() => toggleMute(p.id, !p.muted)}
                      aria-label={`${p.muted ? 'Unmute' : 'Mute'} ${p.nickname}`}
                      className="rounded-lg border border-neutral-700 px-2.5 py-1 text-xs text-neutral-400 transition-colors hover:border-amber-400/60 hover:text-amber-300"
                    >
                      {p.muted ? 'Unmute' : 'Mute'}
                    </button>
                  )}
                  {controls && p.id !== selfId && (
                    <button
                      onClick={() => remove(p.id, p.nickname)}
                      aria-label={`Remove ${p.nickname}`}
                      className="rounded-lg border border-neutral-700 px-2.5 py-1 text-xs text-neutral-400 transition-colors hover:border-rose-400/60 hover:text-rose-300"
                    >
                      Remove
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>

        {canRunSpecialEdition && self && <SpecialEditionPanel roomCode={currentRoom.code} playerId={self.id} edition={edition} />}

        <GamePicker
          current={game}
          roomCode={currentRoom.code}
          // During a running Special Edition only its games can be picked.
          allowed={edition?.status === 'running' && edition.games.length > 0 ? edition.games : undefined}
          isHost={controls}
          onPick={(next) => {
            setStartError(null)
            changeRoomGame(currentRoom.code, next.id, next.defaultMode).catch(() =>
              setStartError('Could not change the game. Try again.'),
            )
          }}
        />

        {ModePicker && (
          <div className="rounded-2xl border border-neutral-800 bg-neutral-900/60 p-4 sm:p-5">
            <p className="text-sm font-medium text-neutral-300 mb-3">
              Mode {!controls && <span className="text-neutral-500 font-normal">(set by host)</span>}
            </p>
            <ModePicker
              key={game.id}
              mode={room.mode}
              disabled={!controls}
              onChange={(mode) => setRoomMode(currentRoom.code, mode).catch(() => {})}
            />
          </div>
        )}

        {self && !self.isHost && (
          <button
            onClick={toggleReady}
            className={`w-full py-3 rounded-2xl font-semibold transition-colors ${
              self.ready
                ? 'border border-neutral-700 text-neutral-300 hover:border-neutral-500'
                : 'bg-violet-500 hover:bg-violet-400 text-white'
            }`}
          >
            {self.ready ? 'Not ready' : "I'm ready"}
          </button>
        )}

        {controls && (
          <button
            onClick={startGame}
            disabled={!allReady}
            className="w-full py-4 rounded-2xl bg-violet-500 hover:bg-violet-400 active:bg-violet-600 disabled:opacity-40 disabled:cursor-not-allowed transition-colors text-white font-semibold text-lg shadow-[0_8px_30px_-8px_rgba(167,139,250,0.6)]"
          >
            {room.players.length < game.minPlayers
              ? `Waiting for ${game.minPlayers - room.players.length} more player${
                  game.minPlayers - room.players.length === 1 ? '' : 's'
                }`
              : allReady
                ? 'Start Game'
                : 'Waiting for everyone to be ready'}
          </button>
        )}
        {startError && <p className="text-center text-sm text-rose-300">{startError}</p>}

        {self && <PlayerEmail roomCode={room.code} playerId={self.id} saved={!!self.emailKey} />}

        <RoomLeaderboard roomCode={room.code} />
      </main>
      <RoomChat room={room} selfId={selfId} />
      <VoicePanel room={room} selfId={selfId} />
    </div>
  )
}

function InviteLinkButton({ url }: { url: string }) {
  const [copied, setCopied] = useState(false)

  function copy() {
    navigator.clipboard.writeText(url).then(() => {
      setCopied(true)
      setTimeout(() => setCopied(false), 1500)
    })
  }

  return (
    <button
      onClick={copy}
      className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-neutral-700 hover:border-violet-400 hover:text-violet-300 transition-colors text-sm font-medium"
    >
      {copied ? 'Link copied!' : '🔗 Copy invite link'}
    </button>
  )
}

function JoinScreen({
  game,
  prefillRoomCode,
  notice,
  onCreateRoom,
  onJoinRoom,
  onExit,
}: {
  game: GameDefinition
  prefillRoomCode: string | null
  notice: string | null
  onCreateRoom: (nickname: string, email: string) => Promise<void>
  onJoinRoom: (code: string, nickname: string, email: string) => Promise<void>
  onExit: () => void
}) {
  const [nickname, setNickname] = useState('')
  const [email, setEmail] = useState(rememberedEmail)
  const [joinCode, setJoinCode] = useState(prefillRoomCode ?? '')
  const [joinMode, setJoinMode] = useState<'create' | 'join'>(prefillRoomCode ? 'join' : 'create')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function handleSubmit() {
    setError(null)
    if (email.trim() && !looksLikeEmail(email)) {
      setError("That email doesn't look right. Fix it, or leave it empty.")
      return
    }
    setBusy(true)
    try {
      if (joinMode === 'create') {
        await onCreateRoom(nickname.trim(), email.trim())
      } else {
        if (joinCode.trim().length !== 4) {
          setError('Enter the 4-character room code.')
          return
        }
        await onJoinRoom(joinCode.trim(), nickname.trim(), email.trim())
      }
    } catch (e) {
      // Supabase errors are plain objects with a message, not Error instances.
      const message = e instanceof Error ? e.message : (e as { message?: string } | null)?.message
      setError(message || 'Something went wrong.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="min-h-screen flex flex-col items-center px-4 py-6 sm:py-10">
      <header className="w-full max-w-md flex items-center justify-between mb-6 sm:mb-10">
        <button onClick={onExit} className="flex items-center gap-2 text-base sm:text-lg font-semibold tracking-tight">
          <span className="inline-block w-2 h-2 sm:w-2.5 sm:h-2.5 rounded-full bg-violet-400 shadow-[0_0_12px_2px_rgba(167,139,250,0.7)]" />
          Party Arcade
        </button>
        <button onClick={onExit} className="text-sm text-neutral-500 hover:text-neutral-300">
          ← Back
        </button>
      </header>

      <main className="w-full max-w-md flex-1 flex flex-col justify-center space-y-6 animate-pop-in">
        <div className="text-center space-y-2">
          <h1 className="text-2xl font-semibold tracking-tight">Play with friends</h1>
          <p className="text-neutral-400 text-sm">One room, one link: switch between games without leaving.</p>
          {!prefillRoomCode && (
            <p className="text-xs text-neutral-500">A new room starts on {game.name}. You can change it inside.</p>
          )}
          {notice && <p className="text-sm text-rose-300">{notice}</p>}
          {prefillRoomCode && !notice && (
            <p className="text-xs text-violet-300 bg-violet-500/10 border border-violet-500/20 rounded-xl px-3 py-2 inline-block">
              You&apos;ve been invited to join room {prefillRoomCode}
            </p>
          )}
        </div>

        <div className="flex rounded-xl border border-neutral-800 p-1 bg-neutral-900/60">
          <button
            onClick={() => setJoinMode('create')}
            className={`flex-1 py-2 rounded-lg text-sm font-medium transition-colors ${
              joinMode === 'create' ? 'bg-violet-500/15 text-violet-300' : 'text-neutral-400'
            }`}
          >
            Create Room
          </button>
          <button
            onClick={() => setJoinMode('join')}
            className={`flex-1 py-2 rounded-lg text-sm font-medium transition-colors ${
              joinMode === 'join' ? 'bg-violet-500/15 text-violet-300' : 'text-neutral-400'
            }`}
          >
            Join Room
          </button>
        </div>

        <div className="rounded-2xl border border-neutral-800 bg-neutral-900/60 p-6 space-y-4">
          <div>
            <label className="text-sm font-medium text-neutral-300 mb-2 block">Your nickname</label>
            <input
              value={nickname}
              onChange={(e) => setNickname(e.target.value)}
              placeholder="Enter a nickname"
              maxLength={20}
              className="w-full rounded-xl border border-neutral-700 bg-neutral-950 px-4 py-3 text-sm outline-none focus:border-violet-400 transition-colors"
            />
          </div>

          <div>
            <label className="text-sm font-medium text-neutral-300 mb-2 block">
              Email <span className="font-normal text-neutral-500">(optional)</span>
            </label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              autoCapitalize="off"
              autoCorrect="off"
              className="w-full rounded-xl border border-neutral-700 bg-neutral-950 px-4 py-3 text-sm outline-none focus:border-violet-400 transition-colors"
            />
            <p className="mt-1.5 text-xs text-neutral-500">
              It can be made up. Choose one only you would use and remember it, because your points are tied to it. We never save the address itself.
            </p>
          </div>

          {joinMode === 'join' && (
            <div>
              <label className="text-sm font-medium text-neutral-300 mb-2 block">Room code</label>
              <input
                value={joinCode}
                onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                placeholder="ABCD"
                maxLength={4}
                className="w-full rounded-xl border border-neutral-700 bg-neutral-950 px-4 py-3 text-sm tracking-[0.3em] text-center uppercase outline-none focus:border-violet-400 transition-colors"
              />
            </div>
          )}

          {error && <p className="text-sm text-rose-400">{error}</p>}

          <button
            onClick={handleSubmit}
            disabled={busy}
            className="w-full py-3 rounded-xl bg-violet-500 hover:bg-violet-400 disabled:opacity-50 transition-colors text-white font-semibold"
          >
            {busy ? 'Please wait…' : joinMode === 'create' ? 'Create Room' : 'Join Room'}
          </button>
        </div>
      </main>
    </div>
  )
}
