import { useEffect, useState } from 'react'

export type Route =
  | { name: 'home' }
  | { name: 'solo'; gameId: string }
  /** The owner-only numbers page. */
  | { name: 'owner' }
  /** The terms of use and the privacy note. */
  | { name: 'legal'; page: 'terms' | 'privacy' }
  /**
   * A room outlives any one game, so its address names only the room. `gameId` is just the game to start with when
   * creating a new room.
   */
  | { name: 'room'; roomCode: string | null; gameId?: string }

function parseLocation(): Route {
  const path = window.location.pathname
  const params = new URLSearchParams(window.location.search)

  if (/^\/owner\/?$/.test(path)) return { name: 'owner' }
  if (/^\/terms\/?$/.test(path)) return { name: 'legal', page: 'terms' }
  if (/^\/privacy\/?$/.test(path)) return { name: 'legal', page: 'privacy' }

  const soloMatch = path.match(/^\/play\/([^/]+)\/solo\/?$/)
  if (soloMatch) return { name: 'solo', gameId: soloMatch[1] }

  const roomMatch = path.match(/^\/room(?:\/([A-Za-z0-9]+))?\/?$/)
  if (roomMatch) return { name: 'room', roomCode: roomMatch[1]?.toUpperCase() ?? null, gameId: params.get('game') ?? undefined }

  // Links shared before rooms could change games still work.
  const oldMatch = path.match(/^\/play\/([^/]+)\/(?:lobby|race)\/?$/)
  if (oldMatch) return { name: 'room', roomCode: params.get('room')?.toUpperCase() || null, gameId: oldMatch[1] }

  return { name: 'home' }
}

function routeToUrl(route: Route): string {
  switch (route.name) {
    case 'home':
      return '/'
    case 'owner':
      return '/owner'
    case 'legal':
      return `/${route.page}`
    case 'solo':
      return `/play/${route.gameId}/solo`
    case 'room':
      if (route.roomCode) return `/room/${route.roomCode}`
      return route.gameId ? `/room?game=${route.gameId}` : '/room'
  }
}

export function useRouter() {
  const [route, setRoute] = useState<Route>(() => parseLocation())

  useEffect(() => {
    function handlePopState() {
      setRoute(parseLocation())
    }
    window.addEventListener('popstate', handlePopState)
    return () => window.removeEventListener('popstate', handlePopState)
  }, [])

  function navigate(next: Route, options?: { replace?: boolean }) {
    const url = routeToUrl(next)
    if (options?.replace) {
      window.history.replaceState(null, '', url)
    } else {
      window.history.pushState(null, '', url)
    }
    setRoute(next)
  }

  return { route, navigate }
}
