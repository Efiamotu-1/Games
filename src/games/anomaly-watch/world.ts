import type { Collider } from '../../shared/three/PlayerRig'
import type { Anomaly } from './rules'

/** Where everything is. Pure data: the renderer draws it and the crosshair is tested against it. */

import type { Vec3 } from '../../shared/three/constants'

export type { Vec3 }

export interface Box {
  center: Vec3
  size: Vec3
}

/** Something the crosshair can hit. `index` is the anomaly it reveals, or null for an ordinary prop. */
export interface Target {
  index: number | null
  boxes: Box[]
}

export const LAMP_POSITION: Vec3 = [-3.2, 0, -6.2]
export const VENDING_POSITION: Vec3 = [2.4, 0, -3.8]
export const VENDING_ROTATION = -0.35
export const DUMPSTER_POSITION: Vec3 = [-5, 0, -2.2]
const DUMPSTER_ROTATION = 0.7
const DUMPSTER_MOVED: Vec3 = [-4.3, 0, -3.9]
export const PALLET_POSITION: Vec3 = [4.3, 0, -1.2]
export const CURB_Z = -8.5

const CONE_SPOTS: Vec3[] = [
  [-1.2, 0, -7.6],
  [0.1, 0, -7.7],
  [1.4, 0, -7.6],
]
const EXTRA_CONE: Vec3 = [-2.5, 0, -7.5]
const STOP_SPOTS: Vec3[] = [
  [-2.1, 0, -4.4],
  [0.2, 0, -4.9],
  [4.9, 0, -5.4],
]
const FIGURE_SPOTS: Vec3[] = [
  [-6, 0, -8.8],
  [0.5, 0, -10.2],
  [5.4, 0, -7.4],
]

export interface ConeState {
  position: Vec3
  visible: boolean
  tipped: boolean
}

export interface World {
  vending: { blood: boolean; sign: string; emptyShelf: number | null }
  cones: ConeState[]
  dumpster: { position: Vec3; rotation: number; visible: boolean; open: boolean }
  pallet: { visible: boolean; upright: boolean }
  stops: { position: Vec3; visible: boolean; rotation: number }[]
  lampGreen: boolean
  figure: Vec3 | null
  clockReversed: boolean
  targets: Target[]
  colliders: Collider[]
}

function box([x, y, z]: Vec3, size: Vec3): Box {
  return { center: [x, y + size[1] / 2, z], size }
}

const coneBox = (p: Vec3) => box(p, [0.6, 0.85, 0.6])
const dumpsterBox = (p: Vec3) => box(p, [2.1, 1.55, 1.7])
const stopBox = (p: Vec3) => box(p, [1.8, 0.35, 0.6])

export function buildWorld(plan: Anomaly[]): World {
  const find = (id: Anomaly['id']) => {
    const index = plan.findIndex((a) => a.id === id)
    return index < 0 ? null : { index, variant: plan[index].variant }
  }
  const targets: Target[] = []
  /** Registers a prop's hit boxes under whichever of these anomalies is active. */
  const target = (boxes: Box[], ...hits: ({ index: number } | null)[]) => {
    targets.push({ index: hits.find((h) => h)?.index ?? null, boxes })
  }

  // Vending machine
  const blood = find('vending-blood')
  const sign = find('vending-sign')
  const shelf = find('vending-shelf')
  target([box(VENDING_POSITION, [1.35, 2.15, 1.05])], blood, sign, shelf)

  // Cones
  const float = find('cone-float')
  const gone = find('cone-gone')
  const tipped = find('cone-tipped')
  const cones: ConeState[] = CONE_SPOTS.map((spot, i) => {
    const floating = float?.variant === i ? float : null
    const missing = gone?.variant === i ? gone : null
    const fallen = tipped?.variant === i ? tipped : null
    const position: Vec3 = floating ? [spot[0], 2, spot[2]] : spot
    // A floating cone can be tagged where it hangs or where it should be.
    target(floating ? [coneBox(position), coneBox(spot)] : [coneBox(spot)], floating, missing, fallen)
    return { position, visible: !missing, tipped: !!fallen }
  })
  const extra = find('cone-extra')
  if (extra) {
    cones.push({ position: EXTRA_CONE, visible: true, tipped: false })
    target([coneBox(EXTRA_CONE)], extra)
  }

  // Dumpster
  const dumpsterGone = find('dumpster-gone')
  const dumpsterOpen = find('dumpster-open')
  const dumpsterMoved = find('dumpster-moved')
  const dumpster = {
    position: dumpsterMoved ? DUMPSTER_MOVED : DUMPSTER_POSITION,
    rotation: dumpsterMoved ? DUMPSTER_ROTATION - 0.55 : DUMPSTER_ROTATION,
    visible: !dumpsterGone,
    open: !!dumpsterOpen,
  }
  const dumpsterBoxes = [dumpsterBox(dumpster.position)]
  if (dumpsterMoved) dumpsterBoxes.push(dumpsterBox(DUMPSTER_POSITION))
  if (dumpsterOpen) dumpsterBoxes.push(box([DUMPSTER_POSITION[0], 1.4, DUMPSTER_POSITION[2]], [1.8, 1, 1.5]))
  target(dumpsterBoxes, dumpsterGone, dumpsterOpen, dumpsterMoved)

  // Pallet
  const palletGone = find('pallet-gone')
  const palletUpright = find('pallet-upright')
  target(
    [box(PALLET_POSITION, palletUpright ? [1.3, 1.3, 0.8] : [1.35, 0.4, 1.15])],
    palletGone,
    palletUpright,
  )

  // Wheel stops
  const stopGone = find('stop-gone')
  const stopTurned = find('stop-turned')
  const stops = STOP_SPOTS.map((position, i) => {
    const missing = stopGone?.variant === i ? stopGone : null
    const turned = stopTurned?.variant === i ? stopTurned : null
    target([stopBox(position)], missing, turned)
    return { position, visible: !missing, rotation: turned ? 0.6 : 0 }
  })

  // Streetlamp: pole and head
  const lampGreen = find('lamp-green')
  const [lx, , lz] = LAMP_POSITION
  target([box(LAMP_POSITION, [0.6, 4.8, 0.6]), box([lx + 1.4, 4.3, lz], [1.1, 0.8, 1])], lampGreen)

  const shadow = find('shadow-figure')
  const figure = shadow ? FIGURE_SPOTS[shadow.variant] : null
  if (figure) target([box(figure, [1, 2.7, 0.8])], shadow)

  const colliders: Collider[] = [
    { x: lx, z: lz, r: 0.3 },
    { x: VENDING_POSITION[0], z: VENDING_POSITION[2], r: 0.8 },
  ]
  if (dumpster.visible) colliders.push({ x: dumpster.position[0], z: dumpster.position[2], r: 1.1 })

  return {
    vending: { blood: !!blood, sign: sign ? 'HELP ME' : 'ICE COLD', emptyShelf: shelf ? shelf.variant : null },
    cones,
    dumpster,
    pallet: { visible: !palletGone, upright: !!palletUpright },
    stops,
    lampGreen: !!lampGreen,
    figure,
    clockReversed: !!find('clock-reverse'),
    targets,
    colliders,
  }
}
