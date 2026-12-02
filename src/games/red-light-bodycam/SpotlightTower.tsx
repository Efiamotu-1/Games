import { memo, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { beamFragmentShader, beamVertexShader } from '../../shared/three/beamShader'
import { playSnapOn, playWarmup } from './audio'
import { TOWER_HEIGHT, TOWER_POSITION } from './layout'
import { WARMUP_SECONDS, lightAt, type Cycle, type LightPhase } from './rules'

const FLOOD = '#e4ecff'
const LENS_LENGTH = 0.9
const BEAM_LENGTH = 52
const BEAM_START_RADIUS = 0.9
const BEAM_HALF_ANGLE = 0.3
const KEY_INTENSITY = 14
const AMBIENT_INTENSITY = 2.4
const FOG_DARK = 0.05
const FOG_LIT = 0.028

// The head looks down the lane, towards the start line.
const HEAD_POSITION: [number, number, number] = [TOWER_POSITION[0], TOWER_HEIGHT + 1.1, TOWER_POSITION[2]]
const AIM = new THREE.Vector3(0, 0, 4)
const AIM_YAW = Math.atan2(AIM.x - HEAD_POSITION[0], AIM.z - HEAD_POSITION[2])
const AIM_PITCH = Math.atan2(HEAD_POSITION[1], Math.hypot(AIM.x - HEAD_POSITION[0], AIM.z - HEAD_POSITION[2]) * 0.6)

interface TowerProps {
  schedule: Cycle[]
  /** Seconds since the round began; negative before it starts. */
  getT: () => number
}

/**
 * The security spotlight. It is driven entirely by the shared light timetable, so every player sees it snap on
 * at the same moment. Dark, it is a dim ember. In its warm-up the bulb stutters and hums. On, it floods the lane.
 */
export const SpotlightTower = memo(function SpotlightTower({ schedule, getT }: TowerProps) {
  const head = useRef<THREE.Group>(null)
  const beacon = useRef<THREE.Group>(null)
  const key = useRef<THREE.SpotLight>(null)
  const flood = useRef<THREE.AmbientLight>(null)
  const lens = useRef<THREE.MeshBasicMaterial>(null)
  const beam = useRef<THREE.ShaderMaterial>(null)
  const state = useRef({ phase: 'dark' as LightPhase, level: 0, flickerAt: 0, flicker: 0 })
  const calm = useMemo(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches, [])
  const target = useMemo(() => {
    const object = new THREE.Object3D()
    object.position.set(0, 0, 14)
    return object
  }, [])
  const beamUniforms = useMemo(() => ({ uColor: { value: new THREE.Color(FLOOD) }, uStrength: { value: 0 } }), [])

  useFrame(({ clock, scene }, rawDelta) => {
    const delta = Math.min(rawDelta, 0.05)
    const time = clock.elapsedTime
    const t = getT()
    const light = lightAt(schedule, t)
    const s = state.current

    if (light.phase !== s.phase) {
      // Sounds follow the real transitions, and stay quiet before the round starts.
      if (t >= 0 && light.phase === 'warmup') playWarmup(WARMUP_SECONDS)
      if (t >= 0 && light.phase === 'on') playSnapOn()
      s.phase = light.phase
    }

    // The target brightness for this moment. The bulb stutters in warm-up, then snaps on with a flare.
    let goal = 0
    if (light.phase === 'warmup') {
      const progress = light.since / WARMUP_SECONDS
      if (calm) {
        goal = progress * 0.35
      } else {
        if (time >= s.flickerAt) {
          s.flicker = Math.random() < 0.45 ? 0.02 : 0.12 + Math.random() * 0.5 * progress
          s.flickerAt = time + 0.04 + Math.random() * 0.06
        }
        goal = s.flicker
      }
    } else if (light.phase === 'on') {
      goal = light.since < 0.12 && !calm ? 1.5 : 1
    }
    // Going dark is instant, like a switch. Brightening is a little softer, except the snap.
    s.level = goal < s.level || light.phase === 'on' ? goal : THREE.MathUtils.lerp(s.level, goal, 1 - Math.exp(-30 * delta))
    const lit = s.level

    if (key.current) key.current.intensity = KEY_INTENSITY * lit
    if (flood.current) flood.current.intensity = AMBIENT_INTENSITY * Math.min(lit, 1.2)
    if (lens.current) lens.current.color.set(FLOOD).multiplyScalar(0.06 + lit * 6).lerp(new THREE.Color('#ff2a1a'), lit < 0.05 ? 0.8 : 0)
    if (beam.current) beam.current.uniforms.uStrength.value = 0.5 * Math.min(lit, 1.3)
    if (scene.fog instanceof THREE.FogExp2) {
      scene.fog.density = THREE.MathUtils.lerp(scene.fog.density, lit > 0.5 ? FOG_LIT : FOG_DARK, 1 - Math.exp(-6 * delta))
    }

    // The head sweeps slowly across the lane, and the beacon on top spins.
    if (head.current) {
      head.current.rotation.y = AIM_YAW + Math.sin(time * 0.7) * 0.2
      head.current.rotation.x = AIM_PITCH + Math.sin(time * 0.43) * 0.04
    }
    if (beacon.current) beacon.current.rotation.y = time * 1.8
  })

  return (
    <group>
      <Lattice />

      {/* Yoke and head. The pivot's Y-then-X order points the lens down the lane. */}
      <group position={HEAD_POSITION}>
        <mesh position-y={-0.9}>
          <boxGeometry args={[1.6, 0.5, 1.6]} />
          <meshStandardMaterial color="#2c333b" metalness={0.8} roughness={0.45} />
        </mesh>
        <group ref={head} rotation-order="YXZ">
          <mesh rotation-x={Math.PI / 2}>
            <cylinderGeometry args={[1.05, 1.05, 1.7, 28]} />
            <meshStandardMaterial color="#3a424b" metalness={0.8} roughness={0.4} />
          </mesh>
          <mesh position-z={LENS_LENGTH - 0.02} rotation-x={Math.PI / 2}>
            <torusGeometry args={[1.0, 0.1, 10, 32]} />
            <meshStandardMaterial color="#59626c" metalness={0.85} roughness={0.35} />
          </mesh>
          <mesh position-z={LENS_LENGTH}>
            <circleGeometry args={[0.95, 32]} />
            <meshBasicMaterial ref={lens} color="#331010" toneMapped={false} fog={false} />
          </mesh>
          {[-0.5, -0.2, 0.1, 0.4].map((z) => (
            <mesh key={z} position-z={z} rotation-x={Math.PI / 2}>
              <cylinderGeometry args={[1.14, 1.14, 0.07, 28]} />
              <meshStandardMaterial color="#2c333b" metalness={0.8} roughness={0.45} />
            </mesh>
          ))}

          <primitive object={target} />
          <spotLight
            ref={key}
            position={[0, 0, LENS_LENGTH]}
            target={target}
            color={FLOOD}
            intensity={0}
            angle={0.5}
            penumbra={0.6}
            distance={90}
            decay={0}
          />

          {/* The shaft of light: narrow at the lens, opening out down the lane. */}
          <mesh position-z={LENS_LENGTH + BEAM_LENGTH / 2} rotation-x={-Math.PI / 2}>
            <cylinderGeometry
              args={[BEAM_START_RADIUS, BEAM_START_RADIUS + BEAM_LENGTH * Math.tan(BEAM_HALF_ANGLE), BEAM_LENGTH, 40, 1, true]}
            />
            <shaderMaterial
              ref={beam}
              uniforms={beamUniforms}
              vertexShader={beamVertexShader}
              fragmentShader={beamFragmentShader}
              transparent
              depthWrite={false}
              side={THREE.DoubleSide}
              blending={THREE.AdditiveBlending}
            />
          </mesh>
        </group>

        {/* Spinning beacon bar on the roof */}
        <group ref={beacon} position-y={1.5}>
          <mesh>
            <boxGeometry args={[2.6, 0.12, 0.12]} />
            <meshStandardMaterial color="#59626c" metalness={0.8} roughness={0.4} />
          </mesh>
          {[-1.3, 1.3].map((x) => (
            <mesh key={x} position-x={x}>
              <sphereGeometry args={[0.14, 10, 10]} />
              <meshBasicMaterial color={new THREE.Color('#ff3b2f').multiplyScalar(3)} toneMapped={false} fog={false} />
            </mesh>
          ))}
        </group>
      </group>

      {/* Fills the whole lane with cold light when the spotlight is on. */}
      <ambientLight ref={flood} color={FLOOD} intensity={0} />
    </group>
  )
})

/* --------------------------------- Lattice --------------------------------- */

const UP = new THREE.Vector3(0, 1, 0)

function Strut({ from, to, radius = 0.07 }: { from: [number, number, number]; to: [number, number, number]; radius?: number }) {
  const { position, quaternion, length } = useMemo(() => {
    const a = new THREE.Vector3(...from)
    const b = new THREE.Vector3(...to)
    const direction = b.clone().sub(a)
    const length = direction.length()
    return {
      position: a.clone().add(b).multiplyScalar(0.5),
      quaternion: new THREE.Quaternion().setFromUnitVectors(UP, direction.normalize()),
      length,
    }
  }, [from, to])
  return (
    <mesh position={position} quaternion={quaternion}>
      <cylinderGeometry args={[radius, radius, length, 6]} />
      <meshStandardMaterial color="#3a424b" metalness={0.75} roughness={0.5} />
    </mesh>
  )
}

const BASE = 1.7
const TOP = 0.8
const LEVELS = 4

/** The tapering steel frame of the tower: four legs, ring beams and cross braces. */
function Lattice() {
  const [x, , z] = TOWER_POSITION
  const struts = useMemo(() => {
    const half = (level: number) => BASE + (TOP - BASE) * (level / LEVELS)
    const at = (level: number, sx: number, sz: number): [number, number, number] => [
      x + sx * half(level),
      (level / LEVELS) * TOWER_HEIGHT,
      z + sz * half(level),
    ]
    const corners: [number, number][] = [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ]
    const list: { from: [number, number, number]; to: [number, number, number]; radius?: number }[] = []
    corners.forEach(([sx, sz], i) => {
      list.push({ from: at(0, sx, sz), to: at(LEVELS, sx, sz), radius: 0.12 })
      const [nx, nz] = corners[(i + 1) % 4]
      for (let level = 0; level < LEVELS; level++) {
        list.push({ from: at(level, sx, sz), to: at(level + 1, nx, nz), radius: 0.05 })
        list.push({ from: at(level + 1, sx, sz), to: at(level + 1, nx, nz), radius: 0.06 })
      }
    })
    return list
  }, [x, z])

  return (
    <group>
      {struts.map((strut, i) => (
        <Strut key={i} {...strut} />
      ))}
      <mesh position={[x, TOWER_HEIGHT, z]}>
        <boxGeometry args={[2.6, 0.18, 2.6]} />
        <meshStandardMaterial color="#2c333b" metalness={0.7} roughness={0.5} />
      </mesh>
    </group>
  )
}
