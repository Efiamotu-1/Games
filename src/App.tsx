import { Suspense, useCallback, useEffect, useMemo, useState } from 'react'
import HomeScreen from './arcade/HomeScreen'
import LobbyScreen from './arcade/LobbyScreen'
import { GAMES } from './games/registry'
import { useRoom } from './shared/useRoom'
import { useRouter } from './shared/router'
import { getOrCreatePlayerId } from './shared/identity'
import RoomChat from './arcade/RoomChat'
import VoicePanel from './arcade/VoicePanel'
import WaitingToJoin from './arcade/WaitingToJoin'
import UpdateBanner from './arcade/UpdateBanner'
import { leaveVoice } from './shared/voice'
import DesktopOnly from './arcade/DesktopOnly'
import { ChatSlotContext } from './arcade/chatSlotContext'
import { isTouchOnly } from './shared/touch'

export default function App() {
  const { route, navigate } = useRouter()

  function goHome() {
    leaveVoice()
    navigate({ name: 'home' })
  }

  if (route.name === 'solo') {
    const game = GAMES.find((g) => g.id === route.gameId && !g.hidden)
    if (game?.desktopOnly && isTouchOnly()) return <DesktopOnly name={game.name} onExit={goHome} />
    if (game?.soloComponent) {
      const SoloComponent = game.soloComponent
      return (
        <Suspense fallback={<LoadingScreen />}>
          <SoloComponent onExit={goHome} />
        </Suspense>
      )
    }
    goHome()
    return null
  }

  if (route.name === 'lobby') {
    const game = GAMES.find((g) => g.id === route.gameId && !g.hidden)
    if (!game || (game.available && !game.multiplayerComponent)) {
      goHome()
      return null
    }
    if (game.desktopOnly && isTouchOnly()) return <DesktopOnly name={game.name} onExit={goHome} />
    return (
      <>
        <UpdateBanner />
        <LobbyScreen
          game={game}
          prefillRoomCode={route.roomCode}
          onRoomReady={(roomCode) =>
            navigate({ name: 'lobby', gameId: game.id, roomCode }, { replace: true })
          }
          onStart={(roomCode) => navigate({ name: 'play', gameId: game.id, roomCode })}
          onExit={goHome}
        />
      </>
    )
  }

  if (route.name === 'play') {
    return <PlayScreen
        gameId={route.gameId}
        roomCode={route.roomCode}
        onExit={goHome}
        onBackToLobby={() => navigate({ name: 'lobby', gameId: route.gameId, roomCode: route.roomCode }, { replace: true })}
      />
  }

  return (
    <>
      <UpdateBanner />
      <HomeScreen
        onPlaySolo={(gameId) => navigate({ name: 'solo', gameId })}
        onPlayWithFriends={(gameId) => navigate({ name: 'lobby', gameId, roomCode: null })}
      />
    </>
  )
}

function PlayScreen({ gameId, roomCode, onExit, onBackToLobby }: { gameId: string; roomCode: string; onExit: () => void; onBackToLobby: () => void }) {
  const game = GAMES.find((g) => g.id === gameId && !g.hidden)
  const room = useRoom(roomCode)
  const selfId = getOrCreatePlayerId(roomCode)
  // How many results screens currently want the chat on screen.
  const [chatRequests, setChatRequests] = useState(0)
  // The host can send everyone back to the lobby from the results.
  const inLobby = room?.status === 'lobby'
  useEffect(() => {
    if (inLobby) onBackToLobby()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [inLobby])
  // Someone opening a running game's link without being in the room is sent to the join screen.
  const notJoined = !!room && !room.players.some((p) => p.id === selfId)
  useEffect(() => {
    if (notJoined) onBackToLobby()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [notJoined])
  // Games only see the players who are taking part. Late joiners are left out until they are let in.
  const playing = useMemo(() => room && { ...room, players: room.players.filter((p) => !p.waiting) }, [room])
  const waiting = !!room?.players.find((p) => p.id === selfId)?.waiting
  const requestChat = useCallback((delta: 1 | -1) => setChatRequests((n) => Math.max(0, n + delta)), [])

  if (!game) {
    onExit()
    return null
  }

  if (game.desktopOnly && isTouchOnly()) return <DesktopOnly name={game.name} onExit={onExit} />

  if (!game.multiplayerComponent || !room || !playing || notJoined) {
    return <LoadingScreen />
  }

  if (waiting) {
    return (
      <>
        <UpdateBanner />
        <WaitingToJoin room={room} gameName={game.name} selfId={selfId} onExit={onExit} />
        <RoomChat room={room} selfId={selfId} />
        <VoicePanel room={room} selfId={selfId} />
      </>
    )
  }

  const MultiplayerComponent = game.multiplayerComponent
  return (
    <ChatSlotContext.Provider value={requestChat}>
      {/* Not during play: reloading then would lose the round in progress */}
      {room.status === 'finished' && <UpdateBanner />}
      <Suspense fallback={<LoadingScreen />}>
        <MultiplayerComponent room={playing} selfId={selfId} onExit={onExit} />
      </Suspense>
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

function LoadingScreen() {
  return (
    <div className="min-h-screen flex items-center justify-center px-4">
      <p className="text-neutral-400 animate-pulse">Loading…</p>
    </div>
  )
}
