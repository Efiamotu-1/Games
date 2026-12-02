import { memo, useEffect, useMemo, useRef, type MutableRefObject } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { FINISH_Z, START_POSITION, WALK_BOUNDS } from './layout'
import { emptyTrack, type Track } from './track'
import {
  GRACE_SECONDS,
  MOVE_LIMIT,
  RESPAWN_LOCK_SECONDS,
  RUN_SPEED,
  TURN_LIMIT,
  lightAt,
  type Cycle,
} from './rules'

const MOVE_KEYS = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD'])
const UP = new THREE.Vector3(0, 1, 0)
const FACING_FORWARD = [0.03, 0, 0] as const
/** After a respawn, the light may still be on. Give the player this long to settle before moving counts. */
const RESPAWN_GRACE_SECONDS = 0.5

interface RunnerProps {
  schedule: Cycle[]
  /** Seconds since the round began; negative before it starts. */
  getT: () => number
  /** False while waiting to start, and once the runner has finished or is out. */
  active: boolean
  /** Changing this puts the runner back on the line for a fresh round. */
  roundKey: number
  /** Where along the start line this runner stands, so players in a room don't spawn inside each other. */
  spawnX?: number
  track: MutableRefObject<Track>
  /** Called when the runner moves under the light. They are already back on the line when it fires. */
  onCaught: (t: number) => void
  onFinish: (t: number) => void
}

/**
 * First-person sprinting. The runner is caught when they move or look around while the light is on: travel above
 * MOVE_LIMIT or turning above TURN_LIMIT, after a short GRACE_SECONDS to come to a stop. Being caught returns
 * them to the start line and locks them out briefly while the alert plays.
 */
export const RunnerRig = memo(function RunnerRig({ schedule, getT, active, roundKey, spawnX = 0, track, onCaught, onFinish }: RunnerProps) {
  const keys = useRef(new Set<string>())
  const motion = useRef({
    position: new THREE.Vector3(spawnX, START_POSITION[1], START_POSITION[2]),
    velocity: new THREE.Vector3(),
    forward: new THREE.Vector3(),
    right: new THREE.Vector3(),
    wish: new THREE.Vector3(),
    euler: new THREE.Euler(0, 0, 0, 'YXZ'),
    stride: 0,
    speed: 0,
    turn: 0,
    yaw: 0,
    pitch: 0.03,
    lockedUntil: 0,
    graceUntil: 0,
    finished: false,
  })
  const live = useRef({ active, onCaught, onFinish })
  useEffect(() => {
    live.current = { active, onCaught, onFinish }
  })
  const calm = useMemo(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches, [])
  const camera = useThree((state) => state.camera)

  // A fresh round: back on the line, facing the door, nothing carried over.
  useEffect(() => {
    const m = motion.current
    m.position.set(spawnX, START_POSITION[1], START_POSITION[2])
    m.velocity.set(0, 0, 0)
    m.speed = m.turn = 0
    m.yaw = 0
    m.pitch = FACING_FORWARD[0]
    m.lockedUntil = m.graceUntil = 0
    m.finished = false
    camera.rotation.set(...FACING_FORWARD, 'YXZ')
    track.current = emptyTrack(spawnX)
  }, [camera, roundKey, track, spawnX])

  useEffect(() => {
    const held = keys.current
    const down = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return
      if (MOVE_KEYS.has(e.code)) held.add(e.code)
    }
    const up = (e: KeyboardEvent) => held.delete(e.code)
    // A keyup is never delivered if focus leaves mid-press.
    const clear = () => held.clear()
    window.addEventListener('keydown', down)
    window.addEventListener('keyup', up)
    window.addEventListener('blur', clear)
    return () => {
      window.removeEventListener('keydown', down)
      window.removeEventListener('keyup', up)
      window.removeEventListener('blur', clear)
      held.clear()
    }
  }, [])

  useFrame(({ camera, clock }, rawDelta) => {
    const delta = Math.min(rawDelta, 0.05)
    if (delta <= 0) return
    const m = motion.current
    const held = keys.current
    const t = getT()
    const { active, onCaught, onFinish } = live.current
    const free = active && t >= 0 && !m.finished && t >= m.lockedUntil

    // How far the camera turned since last frame. Roll from the run sway is ignored.
    m.euler.setFromQuaternion(camera.quaternion)
    let dYaw = m.euler.y - m.yaw
    if (dYaw > Math.PI) dYaw -= Math.PI * 2
    if (dYaw < -Math.PI) dYaw += Math.PI * 2
    const turned = Math.hypot(dYaw, m.euler.x - m.pitch)
    m.yaw = m.euler.y
    m.pitch = m.euler.x

    camera.getWorldDirection(m.forward)
    m.forward.y = 0
    m.forward.normalize()
    m.right.crossVectors(m.forward, UP)

    m.wish.set(0, 0, 0)
    if (free) {
      const ahead = Number(held.has('KeyW')) - Number(held.has('KeyS'))
      const side = Number(held.has('KeyD')) - Number(held.has('KeyA'))
      m.wish.addScaledVector(m.forward, ahead).addScaledVector(m.right, side)
      if (m.wish.lengthSq() > 0) m.wish.normalize().multiplyScalar(RUN_SPEED * (ahead < 0 ? 0.55 : 1))
    }

    // Snappy acceleration and braking: stopping from a full sprint takes about a fifth of a second.
    m.velocity.lerp(m.wish, 1 - Math.exp(-14 * delta))
    const previousX = m.position.x
    const previousZ = m.position.z
    m.position.addScaledVector(m.velocity, delta)
    m.position.x = THREE.MathUtils.clamp(m.position.x, WALK_BOUNDS.minX, WALK_BOUNDS.maxX)
    m.position.z = THREE.MathUtils.clamp(m.position.z, WALK_BOUNDS.minZ, WALK_BOUNDS.maxZ)

    // Measured from ground actually covered, so leaning on a wall is not "moving". Smoothed over ~60 ms.
    const travelled = Math.hypot(m.position.x - previousX, m.position.z - previousZ)
    const blend = 1 - Math.exp(-delta / 0.06)
    m.speed += (travelled / delta - m.speed) * blend
    m.turn += (turned / delta - m.turn) * blend

    if (free && m.position.z <= FINISH_Z) {
      m.finished = true
      m.velocity.set(0, 0, 0)
      onFinish(t)
    }

    // Moving under the light. Both checks wait out the grace period, so braking from a sprint isn't punished.
    if (free && !m.finished && t >= m.graceUntil) {
      const light = lightAt(schedule, t)
      if (light.phase === 'on' && light.since > GRACE_SECONDS && (m.speed > MOVE_LIMIT || m.turn > TURN_LIMIT)) {
        m.position.set(spawnX, START_POSITION[1], START_POSITION[2])
        m.velocity.set(0, 0, 0)
        m.speed = m.turn = 0
        m.lockedUntil = t + RESPAWN_LOCK_SECONDS
        m.graceUntil = m.lockedUntil + RESPAWN_GRACE_SECONDS
        m.yaw = 0
        m.pitch = FACING_FORWARD[0]
        camera.rotation.set(...FACING_FORWARD, 'YXZ')
        onCaught(t)
      }
    }

    // Stride follows distance actually covered, so a wall does not make you bob.
    const covered = Math.hypot(m.position.x - previousX, m.position.z - previousZ)
    m.stride += covered * 3.1
    const gait = Math.min(covered / delta / RUN_SPEED, 1) * (calm ? 0 : 1)
    const breathe = Math.sin(clock.elapsedTime * 1.6) * 0.006 * (calm ? 0 : 1)

    camera.position.copy(m.position)
    camera.position.y += Math.sin(m.stride * 2) * 0.05 * gait + breathe
    camera.position.addScaledVector(m.right, Math.sin(m.stride) * 0.035 * gait)
    // Roll is applied on top of yaw and pitch, and ignored by the turn check above.
    m.euler.setFromQuaternion(camera.quaternion)
    m.euler.z = Math.sin(m.stride) * 0.012 * gait
    camera.quaternion.setFromEuler(m.euler)

    const tr = track.current
    tr.x = m.position.x
    tr.z = m.position.z
    tr.yaw = m.yaw
    tr.speed = m.speed
    tr.turn = m.turn
    tr.best = Math.max(tr.best, -m.position.z)
  })

  return null
})
