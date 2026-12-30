import { Suspense, useEffect } from 'react'
import HomeScreen from './arcade/HomeScreen'
import RoomScreen from './arcade/RoomScreen'
import { GAMES, NO_MUSIC_GAMES, STAGE_GAMES } from './games/registry'
import { useRouter } from './shared/router'
import UpdateBanner from './arcade/UpdateBanner'
import { leaveVoice } from './shared/voice'
import DesktopOnly from './arcade/DesktopOnly'
import SoundButton from './arcade/SoundButton'
import { isTouchOnly } from './shared/touch'
import { EVENT } from './shared/promo'
import OwnerStats from './arcade/OwnerStats'
import LegalPage from './arcade/LegalPage'
import { trackVisit } from './shared/visits'

export default function App() {
  return <Screens />
}

function Screens() {
  const { route, navigate } = useRouter()

  // Counted once per visit, never on the owner's own stats page.
  useEffect(() => {
    if (route.name !== 'owner') trackVisit(route.name === 'room' || route.name === 'solo' ? route.name : 'home')
    // Only the first page of a visit counts.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  function goHome() {
    leaveVoice()
    navigate({ name: 'home' })
  }

  if (route.name === 'owner') return <OwnerStats onExit={goHome} />

  if (route.name === 'legal') return <LegalPage kind={route.page} onExit={goHome} />

  if (route.name === 'solo') {
    const game = GAMES.find((g) => g.id === route.gameId && !g.hidden)
    if (game?.desktopOnly && isTouchOnly()) return <DesktopOnly name={game.name} onExit={goHome} />
    if (game?.soloComponent) {
      const SoloComponent = game.soloComponent
      return (
        <>
          <Suspense fallback={<LoadingScreen />}>
            <SoloComponent onExit={goHome} />
          </Suspense>
          <SoundButton music={!NO_MUSIC_GAMES.includes(game.id)} stage={STAGE_GAMES.includes(game.id)} />
        </>
      )
    }
    goHome()
    return null
  }

  if (route.name === 'room') {
    return (
      <RoomScreen
        key={route.roomCode ?? 'new'}
        roomCode={route.roomCode}
        startGameId={route.gameId}
        onRoomReady={(roomCode) => navigate({ name: 'room', roomCode }, { replace: true })}
        onExit={goHome}
      />
    )
  }

  return (
    <>
      <UpdateBanner />
      <HomeScreen
        onPlaySolo={(gameId) => navigate({ name: 'solo', gameId })}
        onPlayWithFriends={(gameId) => navigate({ name: 'room', gameId, roomCode: null })}
        onStartRoom={() => navigate({ name: 'room', roomCode: null })}
        onJoinEvent={() => navigate({ name: 'room', roomCode: EVENT.roomCode })}
      />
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
