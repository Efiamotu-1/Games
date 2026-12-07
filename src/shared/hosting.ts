import type { Player } from './types'

/**
 * The co-host stands in when the host is away: the first player to have joined after the host. If they leave, the
 * next one in line takes over. Pass the players in the order they joined.
 */
export function withCoHost(players: Player[]): Player[] {
  const coHost = players.find((p) => !p.isHost)
  return players.map((p) => ({ ...p, isCoHost: p === coHost }))
}

/** Whether this player can run the room: pick and start games, change settings, remove players, end a game. */
export function hasHostControls(player: Player | undefined): boolean {
  return !!player && (player.isHost || !!player.isCoHost)
}
