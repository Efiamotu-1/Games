import { Suspense } from 'react'
import HomeScreen from './arcade/HomeScreen'
import LobbyScreen from './arcade/LobbyScreen'
import { GAMES } from './games/registry'
import { useRoom } from './shared/useRoom'
import { useRouter } from './shared/router'
import { getOrCreatePlayerId } from './shared/identity'
import RoomChat from './arcade/RoomChat'
import DesktopOnly from './arcade/DesktopOnly'
import { isTouchOnly } from './shared/touch'

export default function App() {
  const { route, navigate } = useRouter()

  function goHome() {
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
      <LobbyScreen
        game={game}
        prefillRoomCode={route.roomCode}
        onRoomReady={(roomCode) =>
          navigate({ name: 'lobby', gameId: game.id, roomCode }, { replace: true })
        }
        onStart={(roomCode) => navigate({ name: 'play', gameId: game.id, roomCode })}
        onExit={goHome}
      />
    )
  }

  if (route.name === 'play') {
    return <PlayScreen gameId={route.gameId} roomCode={route.roomCode} onExit={goHome} />
  }

  return (
    <HomeScreen
      onPlaySolo={(gameId) => navigate({ name: 'solo', gameId })}
      onPlayWithFriends={(gameId) => navigate({ name: 'lobby', gameId, roomCode: null })}
    />
  )
}

function PlayScreen({ gameId, roomCode, onExit }: { gameId: string; roomCode: string; onExit: () => void }) {
  const game = GAMES.find((g) => g.id === gameId && !g.hidden)
  const room = useRoom(roomCode)
  const selfId = getOrCreatePlayerId(roomCode)

  if (!game) {
    onExit()
    return null
  }

  if (game.desktopOnly && isTouchOnly()) return <DesktopOnly name={game.name} onExit={onExit} />

  if (!game.multiplayerComponent || !room) {
    return <LoadingScreen />
  }

  const MultiplayerComponent = game.multiplayerComponent
  return (
    <>
      <Suspense fallback={<LoadingScreen />}>
        <MultiplayerComponent room={room} selfId={selfId} onExit={onExit} />
      </Suspense>
      {room.status === 'finished' && <RoomChat room={room} selfId={selfId} />}
    </>
  )
}

function LoadingScreen() {
  return (
    <div className="min-h-screen flex items-center justify-center px-4">
      <p className="text-neutral-400 animate-pulse">Loading…</p>
    </div>
  )
}
