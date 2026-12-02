import { EYE_HEIGHT } from '../../shared/three/constants'
import { LANE_LENGTH } from './rules'

/** Players start on the start line and run towards -z. All distances are in metres. */
export const START_POSITION: [number, number, number] = [0, EYE_HEIGHT, 0]
/** Crossing this line is reaching the door. */
export const FINISH_Z = -LANE_LENGTH
export const DOOR_Z = FINISH_Z - 1.8
/** Where a player can stand. Props sit beyond the x limits, against the walls. */
export const WALK_BOUNDS = { minX: -3.3, maxX: 3.3, minZ: DOOR_Z - 0.6, maxZ: 1.6 }
/** The inner face of each wall. */
export const WALL_X = 4.5
export const TOWER_POSITION: [number, number, number] = [8.4, 0, FINISH_Z + 14]
export const TOWER_HEIGHT = 17

/** How far a player has got, in whole-lane metres: 0 at the start line, LANE_LENGTH at the finish. */
export const progressOf = (z: number): number => Math.min(LANE_LENGTH, Math.max(0, -z))
