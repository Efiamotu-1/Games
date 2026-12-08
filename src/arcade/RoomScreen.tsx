import { syncServerTime } from '../shared/serverTime'
import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import LobbyScreen from './LobbyScreen'
import RoomChat from './RoomChat'
import VoicePanel from './VoicePanel'
import WaitingToJoin from './WaitingToJoin'
import UpdateBanner from './UpdateBanner'
import { ChatSlotContext } from './chatSlotContext'
import { GAMES, NO_MUSIC_GAMES, ROOM_GAMES, STAGE_GAMES, type GameDefinition } from '../games/registry'
import SoundButton from './SoundButton'
import { useRoom } from '../shared/useRoom'
import { useRoomUpkeep } from '../shared/useRoomUpkeep'
import { getOrCreatePlayerId, isOwnRoom } from '../shared/identity'
import { claimHost, makeHost, returnRoomToLobby, sitOut } from '../shared/roomApi'
import { leaveVoice } from '../shared/voice'
import { isTouchOnly } from '../shared/touch'
import type { Room } from '../shared/types'
import { hasHostControls } from '../shared/hosting'

/**
 * One room, many games. The address never changes: whether this shows the lobby or a game, and which game, follows
 * the room itself, so everyone moves together when the host does.
 */
export default function RoomScreen({
  roomCode,
  startGameId,
  onRoomReady,
  onExit,
}: {
  roomCode: string | null
  startGameId?: string
  onRoomReady: (roomCode: string) => void
  onExit: () => void
}) {
  const room = useRoom(roomCode)
  const selfId = roomCode ? getOrCreatePlayerId(roomCode) : null
  const self = room?.players.find((p) => p.id === selfId)
  const joined = !!self

  // Countdowns and round timers run on the server's clock, so measure it before a game starts.
  useEffect(() => {
    void syncServerTime()
  }, [room?.status])

  // Whatever the room is playing is shown, hidden or not. Only a link asking to start a hidden game is ignored.
  const game =
    GAMES.find((g) => g.multiplayerComponent && (room ? g.id === room.gameId : g.id === startGameId && !g.hidden)) ??
    ROOM_GAMES[0]

  // Having been in the room and no longer being in it means the host removed this player.
  const wasJoined = useRef(false)
  const [removed, setRemoved] = useState(false)
  useEffect(() => {
    if (joined) {
      wasJoined.current = true
      setRemoved(false)
    } else if (room && wasJoined.current) {
      wasJoined.current = false
      setRemoved(true)
      leaveVoice()
    }
  }, [room, joined])

  // If the host has gone, the player who has been here longest takes over, so the room isn't stuck.
  const needsHost = joined && !!room && !room.players.some((p) => p.isHost) && room.players[0]?.id === selfId
  useEffect(() => {
    if (needsHost && selfId) claimHost(selfId).catch(() => {})
  }, [needsHost, selfId])

  // Whoever made the room gets the controls back on returning, but only in the lobby: taking them mid-game, while
  // sitting out, would leave the game with nobody to run it. Once per visit, so two tabs can't keep swapping.
  const reclaimed = useRef(false)
  const isHost = !!self?.isHost
  const inLobby = room?.status === 'lobby'
  useEffect(() => {
    if (!joined) reclaimed.current = false
    if (!joined || !inLobby || !roomCode || !selfId || reclaimed.current || !isOwnRoom(roomCode)) return
    reclaimed.current = true
    if (!isHost) makeHost(roomCode, selfId).catch(() => {})
  }, [joined, inLobby, isHost, roomCode, selfId])

  useRoomUpkeep(room, selfId, joined)

  // The sound button is outside the lobby/game switch, so the music carries on from one to the other.
  return (
    <>
      {room && selfId && joined && room.status !== 'lobby' ? (
        <PlayScreen room={room} game={game} selfId={selfId} onExit={onExit} />
      ) : (
        <>
          <UpdateBanner />
          <LobbyScreen
            game={game}
            room={room}
            roomCode={roomCode}
            notice={removed ? 'You were removed from this room.' : null}
            onRoomReady={onRoomReady}
            onExit={onExit}
          />
        </>
      )}
      {joined && (
        <SoundButton
          music={room?.status === 'lobby' || !NO_MUSIC_GAMES.includes(game.id)}
          stage={room?.status === 'in-game' && STAGE_GAMES.includes(game.id)}
        />
      )}
    </>
  )
}

function PlayScreen({ room, game, selfId, onExit }: { room: Room; game: GameDefinition; selfId: string; onExit: () => void }) {
  // How many results screens currently want the chat on screen.
  const [chatRequests, setChatRequests] = useState(0)
  // Games only see the players who are taking part. Late joiners are left out until they are let in.
  const playing = useMemo(() => ({ ...room, players: room.players.filter((p) => !p.waiting) }), [room])
  const waiting = !!room.players.find((p) => p.id === selfId)?.waiting
  const requestChat = useCallback((delta: 1 | -1) => setChatRequests((n) => Math.max(0, n + delta)), [])

  // A phone or tablet can't play a keyboard-and-mouse game, but stays in the room (and the call) for the next one.
  const cannotPlay = !!game.desktopOnly && isTouchOnly()
  useEffect(() => {
    if (cannotPlay && !waiting) sitOut(selfId).catch(() => {})
  }, [cannotPlay, waiting, selfId])

  const MultiplayerComponent = game.multiplayerComponent!

  if (waiting || cannotPlay) {
    return (
      <>
        <UpdateBanner />
        <WaitingToJoin
          room={room}
          gameName={game.name}
          selfId={selfId}
          onExit={onExit}
          message={cannotPlay ? `${game.name} needs a computer, so you're sitting this one out. Stay here for the next game.` : undefined}
        />
        <RoomChat room={room} selfId={selfId} />
        <VoicePanel room={room} selfId={selfId} />
      </>
    )
  }

  return (
    <ChatSlotContext.Provider value={requestChat}>
      {/* Not during play: reloading then would lose the round in progress */}
      {room.status === 'finished' && <UpdateBanner />}
      <Suspense fallback={<LoadingScreen />}>
        <MultiplayerComponent room={playing} selfId={selfId} onExit={onExit} />
      </Suspense>
      {room.status === 'in-game' && hasHostControls(room.players.find((p) => p.id === selfId)) && <EndGameButton roomCode={room.code} />}
      {room.status === 'finished' || chatRequests > 0 ? (
        <>
          <RoomChat room={room} selfId={selfId} />
          <VoicePanel room={room} selfId={selfId} />
        </>
      ) : (
        <VoicePanel room={room} selfId={selfId} compact />
      )}
    </ChatSlotContext.Provider>
  )
}

/** Lets the host or co-host call off a game that is under way, so the room can move on to another. */
function EndGameButton({ roomCode }: { roomCode: string }) {
  const [busy, setBusy] = useState(false)
  return (
    <button
      disabled={busy}
      // Keeps the cursor (and a phone's keyboard) in the game if the question is cancelled.
      onPointerDown={(e) => e.preventDefault()}
      onClick={() => {
        if (!window.confirm('End this game for everyone and go back to the lobby? A game that is not finished does not count in the ranking.')) return
        setBusy(true)
        returnRoomToLobby(roomCode).catch(() => setBusy(false))
      }}
      className="fixed top-2 left-1/2 -translate-x-1/2 z-40 rounded-full border border-neutral-800 bg-neutral-950/90 px-3 py-1 text-[11px] text-neutral-500 transition-colors hover:border-rose-400/60 hover:text-rose-300"
    >
      {busy ? 'Ending…' : 'End game'}
    </button>
  )
}

function LoadingScreen() {
  return (
    <div className="min-h-screen flex items-center justify-center px-4">
      <p className="text-neutral-400 animate-pulse">Loading…</p>
    </div>
  )
}
