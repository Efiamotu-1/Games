import { memo, useEffect, useMemo, useRef } from 'react'
import { useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { PlayerRig } from '../../shared/three/PlayerRig'
import { LAMP_WARM, Streetlamp } from '../../shared/three/Streetlamp'
import { createCanvasTexture } from '../../shared/three/textures'
import { VendingMachine } from '../../shared/three/VendingMachine'
import {
  CURB_Z,
  LAMP_POSITION,
  PALLET_POSITION,
  VENDING_POSITION,
  VENDING_ROTATION,
  type Box,
  type ConeState,
  type Target,
  type Vec3,
  type World,
} from './world'

export interface Marker {
  box: Box
  found: boolean
}

interface AnomalyWorldProps {
  world: World
  markers: Marker[]
  shift: number
  onTag: (index: number | null) => void
}

// Memoised: the timer re-renders the HUD many times a second, and the 3D tree should not follow.
const AnomalyWorld = memo(function AnomalyWorld({ world, markers, shift, onTag }: AnomalyWorldProps) {
  return (
    <>
      {/* Dim fills so the props away from the lamp can still be memorised. */}
      <pointLight position={[-3.7, 2.7, -0.5]} color="#b4c8ea" intensity={32} distance={10} />
      <pointLight position={[3.8, 2.4, 0.2]} color="#d8c49c" intensity={13} distance={7} />
      <pointLight position={[5.2, 2.2, -4.2]} color="#8ea6cc" intensity={9} distance={6} />
      <pointLight position={[0.4, 2.4, -6.6]} color="#8ea6cc" intensity={7} distance={6} />

      <Curb />
      <Streetlamp position={LAMP_POSITION} color={world.lampGreen ? '#35ff6a' : LAMP_WARM} />
      <VendingMachine position={VENDING_POSITION} rotationY={VENDING_ROTATION} {...world.vending} />
      {world.cones.map((cone, i) => (
        <TrafficCone key={i} {...cone} />
      ))}
      <Dumpster {...world.dumpster} />
      <Pallet {...world.pallet} />
      {world.stops.map((stop, i) => (
        <mesh
          key={i}
          visible={stop.visible}
          position={[stop.position[0], 0.08, stop.position[2]]}
          rotation-y={stop.rotation}
          castShadow
          receiveShadow
        >
          <boxGeometry args={[1.7, 0.16, 0.28]} />
          <meshStandardMaterial color="#8a877c" roughness={0.85} />
        </mesh>
      ))}
      {world.figure && <ShadowFigure position={world.figure} />}

      {markers.map((marker, i) => (
        <MarkerBox key={i} {...marker} />
      ))}

      <PlayerRig colliders={world.colliders} resetKey={shift} />
      <CrosshairTagger targets={world.targets} onTag={onTag} />
    </>
  )
})

export default AnomalyWorld

/** On a left click while the mouse is captured, reports what the centre of the screen is pointing at. */
function CrosshairTagger({ targets, onTag }: { targets: Target[]; onTag: (index: number | null) => void }) {
  const camera = useThree((state) => state.camera)

  useEffect(() => {
    const raycaster = new THREE.Raycaster()
    const centre = new THREE.Vector2()
    const hit = new THREE.Vector3()
    const bounds = new THREE.Box3()
    const size = new THREE.Vector3()
    const middle = new THREE.Vector3()

    function handleDown(event: MouseEvent) {
      // The click that captures the mouse is not a report.
      if (event.button !== 0 || !document.pointerLockElement) return
      raycaster.setFromCamera(centre, camera)
      let nearest = Infinity
      let index: number | null = null
      for (const target of targets) {
        for (const box of target.boxes) {
          bounds.setFromCenterAndSize(middle.set(...box.center), size.set(...box.size))
          if (!raycaster.ray.intersectBox(bounds, hit)) continue
          const distance = hit.distanceTo(raycaster.ray.origin)
          if (distance < nearest) {
            nearest = distance
            index = target.index
          }
        }
      }
      onTag(index)
    }

    document.addEventListener('mousedown', handleDown)
    return () => document.removeEventListener('mousedown', handleDown)
  }, [camera, targets, onTag])

  return null
}

function MarkerBox({ box, found }: Marker) {
  const geometry = useMemo(() => {
    const solid = new THREE.BoxGeometry(...box.size)
    const edges = new THREE.EdgesGeometry(solid)
    solid.dispose()
    return edges
  }, [box.size])
  useEffect(() => () => geometry.dispose(), [geometry])

  return (
    <lineSegments position={box.center} geometry={geometry} renderOrder={10}>
      <lineBasicMaterial color={found ? '#34ff8a' : '#ff3b3b'} depthTest={false} toneMapped={false} fog={false} />
    </lineSegments>
  )
}

function Curb() {
  return (
    <mesh position={[0, 0.1, CURB_Z]} castShadow receiveShadow>
      <boxGeometry args={[16, 0.2, 0.4]} />
      <meshStandardMaterial color="#5c5b55" roughness={0.9} />
    </mesh>
  )
}

function TrafficCone({ position, visible, tipped }: ConeState) {
  const [x, y, z] = position
  return (
    <group
      visible={visible}
      position={[x, y + (tipped ? 0.17 : 0), z]}
      rotation={tipped ? [0, 0.5, Math.PI / 2 - 0.25] : [0, 0, 0]}
    >
      <mesh position-y={0.025} castShadow receiveShadow>
        <boxGeometry args={[0.42, 0.05, 0.42]} />
        <meshStandardMaterial color="#1b1b1b" roughness={0.8} />
      </mesh>
      <mesh position-y={0.39} castShadow>
        <cylinderGeometry args={[0.035, 0.16, 0.68, 24]} />
        <meshStandardMaterial color="#ff5a0a" emissive="#ff4a00" emissiveIntensity={0.18} roughness={0.55} />
      </mesh>
      {/* Reflective bands, slightly proud of the cone body */}
      {[
        [0.34, 0.11, 0.095],
        [0.54, 0.074, 0.062],
      ].map(([height, bottom, top]) => (
        <mesh key={height} position-y={height}>
          <cylinderGeometry args={[top + 0.006, bottom + 0.006, 0.09, 24, 1, true]} />
          <meshStandardMaterial color="#e9eef2" emissive="#cfd8df" emissiveIntensity={0.3} roughness={0.25} />
        </mesh>
      ))}
    </group>
  )
}

function Dumpster({ position, rotation, visible, open }: World['dumpster']) {
  const paint = <meshStandardMaterial color="#1f6b3a" metalness={0.55} roughness={0.5} />
  const dark = <meshStandardMaterial color="#0d1410" metalness={0.4} roughness={0.7} />
  return (
    <group visible={visible} position={position} rotation-y={rotation}>
      <mesh position-y={0.68} castShadow receiveShadow>
        <boxGeometry args={[1.7, 1, 1.05]} />
        {paint}
      </mesh>
      {/* Pressed ribs and rim */}
      {[-0.55, 0, 0.55].map((x) => (
        <mesh key={x} position={[x, 0.66, 0.545]} castShadow>
          <boxGeometry args={[0.09, 0.86, 0.04]} />
          {paint}
        </mesh>
      ))}
      <mesh position-y={1.19}>
        <boxGeometry args={[1.8, 0.07, 1.14]} />
        {paint}
      </mesh>
      {open && (
        <mesh position-y={1.23} rotation-x={-Math.PI / 2}>
          <planeGeometry args={[1.62, 0.96]} />
          {dark}
        </mesh>
      )}
      {/* Lid hinged along the back edge */}
      <group position={[0, 1.25, -0.56]} rotation-x={open ? -1.75 : 0}>
        <mesh position={[0, 0.02, 0.57]} castShadow>
          <boxGeometry args={[1.78, 0.06, 1.14]} />
          <meshStandardMaterial color="#17512c" metalness={0.5} roughness={0.55} />
        </mesh>
      </group>
      {[-0.68, 0.68].map((x) =>
        [-0.38, 0.38].map((z) => (
          <mesh key={`${x}:${z}`} position={[x, 0.09, z]} rotation-z={Math.PI / 2} castShadow>
            <cylinderGeometry args={[0.09, 0.09, 0.08, 14]} />
            {dark}
          </mesh>
        )),
      )}
    </group>
  )
}

const PLANKS = [-0.48, -0.24, 0, 0.24, 0.48]

function Pallet({ visible, upright }: World['pallet']) {
  const wood = <meshStandardMaterial color="#9a6b3c" roughness={0.9} />
  const [x, , z] = PALLET_POSITION
  return (
    <group
      visible={visible}
      position={[x, upright ? 0.55 : 0, z]}
      rotation={upright ? [Math.PI / 2 - 0.12, 0, 0] : [0, 0, 0]}
    >
      <group rotation-y={0.3}>
        {[0.025, 0.165].map((y) =>
          PLANKS.map((offset) => (
            <mesh key={`${y}:${offset}`} position={[0, y, offset]} castShadow receiveShadow>
              <boxGeometry args={[1.2, 0.035, 0.15]} />
              {wood}
            </mesh>
          )),
        )}
        {[-0.54, 0, 0.54].map((offset) => (
          <mesh key={offset} position={[offset, 0.095, 0]} castShadow>
            <boxGeometry args={[0.1, 0.1, 1.1]} />
            {wood}
          </mesh>
        ))}
      </group>
    </group>
  )
}

/** A tall silhouette, backed by a faint patch of lit mist so its outline reads against the dark. */
function ShadowFigure({ position }: { position: Vec3 }) {
  const mist = useMemo(
    () =>
      createCanvasTexture(128, 128, (ctx) => {
        const gradient = ctx.createRadialGradient(64, 64, 0, 64, 64, 64)
        gradient.addColorStop(0, 'rgba(255,255,255,1)')
        gradient.addColorStop(1, 'rgba(255,255,255,0)')
        ctx.fillStyle = gradient
        ctx.fillRect(0, 0, 128, 128)
      }),
    [],
  )
  useEffect(() => () => mist.dispose(), [mist])
  const group = useRef<THREE.Group>(null)
  const camera = useThree((state) => state.camera)
  useEffect(() => {
    // Turn to face the player as it appears.
    group.current?.rotation.set(0, Math.atan2(camera.position.x - position[0], camera.position.z - position[2]), 0)
  }, [camera, position])

  const black = <meshBasicMaterial color="#000000" fog={false} />

  return (
    <group ref={group} position={position}>
      <mesh position={[0, 1.4, -0.5]} scale={[2.6, 3.4, 1]}>
        <planeGeometry />
        <meshBasicMaterial
          map={mist}
          color="#31465f"
          transparent
          opacity={0.55}
          depthWrite={false}
          blending={THREE.AdditiveBlending}
          fog={false}
        />
      </mesh>
      {[-0.13, 0.13].map((x) => (
        <mesh key={x} position={[x, 0.6, 0]}>
          <capsuleGeometry args={[0.085, 1, 4, 10]} />
          {black}
        </mesh>
      ))}
      <mesh position-y={1.68} scale={[1, 1, 0.6]}>
        <capsuleGeometry args={[0.25, 0.65, 6, 14]} />
        {black}
      </mesh>
      {[-0.34, 0.34].map((x) => (
        <mesh key={x} position={[x, 1.45, 0]} rotation-z={x * 0.35}>
          <capsuleGeometry args={[0.065, 1.05, 4, 8]} />
          {black}
        </mesh>
      ))}
      <mesh position-y={2.38} scale={[1, 1.2, 1]}>
        <sphereGeometry args={[0.17, 16, 16]} />
        {black}
      </mesh>
      {[-0.055, 0.055].map((x) => (
        <mesh key={x} position={[x, 2.41, 0.17]}>
          <sphereGeometry args={[0.014, 8, 8]} />
          <meshBasicMaterial color={[2.2, 2.2, 2.4]} toneMapped={false} fog={false} />
        </mesh>
      ))}
    </group>
  )
}
