import { START_POSITION } from './layout'

/** Where the runner is, written every frame for the HUD and for sharing with other players. */
export interface Track {
  x: number
  z: number
  yaw: number
  /** Metres per second, smoothed. */
  speed: number
  /** Radians per second of looking around, smoothed. */
  turn: number
  /** The furthest the runner has got this round, in metres. */
  best: number
}

export const emptyTrack = (spawnX = START_POSITION[0]): Track => ({ x: spawnX, z: START_POSITION[2], yaw: 0, speed: 0, turn: 0, best: 0 })
