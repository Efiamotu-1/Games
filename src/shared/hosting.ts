import type { Player } from './types'

/**
 * CO-HOST IS SWITCHED OFF for now: nobody is marked as one, so only the host has the controls.
 *
 * To bring it back, replace `return players` with the two commented lines. The co-host is then the first player to
 * have joined after the host (pass the players in the order they joined). Everything else is already in place: the
 * badge in the lobby and the controls, which all go through hasHostControls below. As built, a co-host can start a
 * game without being ready themselves, and can remove the host.
 */
export function withCoHost(players: Player[]): Player[] {
  // const coHost = players.find((p) => !p.isHost)
  // return players.map((p) => ({ ...p, isCoHost: p === coHost }))
  return players
}

/** Whether this player can run the room: pick and start games, change settings, remove players, end a game. */
export function hasHostControls(player: Player | undefined): boolean {
  return !!player && (player.isHost || !!player.isCoHost)
}
