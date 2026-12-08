import type { Player, Room } from './types'

/** How long the host, or everyone in a game, can be disconnected before the room moves on without them. */
export const AWAY_MS = 60_000
/** How long before a disconnected player is taken off a room that is between games. */
export const GONE_MS = 120_000

export interface Upkeep {
  /** Nobody who was playing is still here, so the game is called off. */
  toLobby: boolean
  /** This player should take over as host. */
  takeHost: boolean
  /** Players to take out of the room. */
  remove: string[]
}

/**
 * What this player's device should do to keep the room usable. `awayFor` says how long a player has been
 * disconnected (0 if they are here). Only one device acts: that of the longest-standing player who is here.
 */
export function upkeep(room: Pick<Room, 'status' | 'players'>, selfId: string, awayFor: (p: Player) => number): Upkeep {
  const nothing = { toLobby: false, takeHost: false, remove: [] }
  if (room.players.find((p) => awayFor(p) === 0)?.id !== selfId) return nothing
  const between = room.status !== 'in-game'
  const hosts = room.players.filter((p) => p.isHost)
  const playing = room.players.filter((p) => !p.waiting)
  return {
    toLobby: room.status !== 'lobby' && playing.every((p) => awayFor(p) >= AWAY_MS),
    takeHost: hosts.every((p) => awayFor(p) >= AWAY_MS),
    remove: between ? room.players.filter((p) => awayFor(p) >= GONE_MS).map((p) => p.id) : [],
  }
}
