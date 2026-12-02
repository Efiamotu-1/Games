import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { START } from './constants'

const WALK_SPEED = 2.4
const BOUNDS = { minX: -11, maxX: 11, minZ: -17, maxZ: 8 }
const PLAYER_RADIUS = 0.35

const MOVE_KEYS = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD'])
const UP = new THREE.Vector3(0, 1, 0)

export interface Collider {
  x: number
  z: number
  r: number
}

/** First-person walking: WASD, collisions, walking sway. Changing `resetKey` returns the player to the start. */
export function PlayerRig({ colliders, resetKey }: { colliders: Collider[]; resetKey?: number }) {
  const keys = useRef(new Set<string>())
  const motion = useRef({
    position: new THREE.Vector3(...START),
    velocity: new THREE.Vector3(),
    forward: new THREE.Vector3(),
    right: new THREE.Vector3(),
    wish: new THREE.Vector3(),
    euler: new THREE.Euler(0, 0, 0, 'YXZ'),
    stride: 0,
  })
  const swayScale = useMemo(
    () => (window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 1),
    [],
  )

  const camera = useThree((state) => state.camera)
  useEffect(() => {
    motion.current.position.set(...START)
    motion.current.velocity.set(0, 0, 0)
    camera.rotation.set(0.03, 0, 0, 'YXZ')
  }, [camera, resetKey])

  useEffect(() => {
    const held = keys.current
    const down = (e: KeyboardEvent) => {
      // Leave browser shortcuts such as Cmd+W alone.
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
    const m = motion.current
    const held = keys.current

    camera.getWorldDirection(m.forward)
    m.forward.y = 0
    m.forward.normalize()
    m.right.crossVectors(m.forward, UP)

    const ahead = Number(held.has('KeyW')) - Number(held.has('KeyS'))
    const side = Number(held.has('KeyD')) - Number(held.has('KeyA'))
    m.wish
      .set(0, 0, 0)
      .addScaledVector(m.forward, ahead)
      .addScaledVector(m.right, side)
    if (m.wish.lengthSq() > 0) m.wish.normalize().multiplyScalar(WALK_SPEED)

    m.velocity.lerp(m.wish, 1 - Math.exp(-9 * delta))
    const previousX = m.position.x
    const previousZ = m.position.z
    m.position.addScaledVector(m.velocity, delta)
    m.position.x = THREE.MathUtils.clamp(m.position.x, BOUNDS.minX, BOUNDS.maxX)
    m.position.z = THREE.MathUtils.clamp(m.position.z, BOUNDS.minZ, BOUNDS.maxZ)

    for (const c of colliders) {
      const dx = m.position.x - c.x
      const dz = m.position.z - c.z
      const distance = Math.hypot(dx, dz)
      const minimum = c.r + PLAYER_RADIUS
      if (distance < minimum && distance > 0) {
        m.position.x = c.x + (dx / distance) * minimum
        m.position.z = c.z + (dz / distance) * minimum
      }
    }

    // Stride follows distance actually covered, so pushing against a wall does not bob.
    const travelled = Math.hypot(m.position.x - previousX, m.position.z - previousZ)
    m.stride += travelled * 4.2
    const gait = Math.min(travelled / (delta || 1) / WALK_SPEED, 1) * swayScale
    const breathe = Math.sin(clock.elapsedTime * 1.6) * 0.006 * swayScale

    camera.position.copy(m.position)
    camera.position.y += Math.sin(m.stride * 2) * 0.032 * gait + breathe
    camera.position.addScaledVector(m.right, Math.sin(m.stride) * 0.026 * gait)

    // PointerLockControls preserves roll, so it is safe to drive it here.
    m.euler.setFromQuaternion(camera.quaternion)
    m.euler.z = Math.sin(m.stride) * 0.007 * gait
    camera.quaternion.setFromEuler(m.euler)
  })

  return null
}
