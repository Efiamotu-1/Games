import { useEffect, useMemo, useRef, useState } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { beamFragmentShader, beamVertexShader } from '../../shared/three/beamShader'
import { createCanvasTexture } from '../../shared/three/textures'
import { VendingMachine } from '../../shared/three/VendingMachine'
import { LANE_Z } from './Settings'
import { codeVisible, crateHeight, headlightsOn, sirenChirp, truckX, type Incident } from './incident'
import type { CargoKind, SceneSpec, SignalKind, VehicleKind } from './sceneSpec'

const DISPLAY_POSITION: [number, number, number] = [3.5, 0, -1.7]
const DISPLAY_ROTATION = -0.55

interface ActorProps {
  scene: SceneSpec
  incident: Incident
  /** Seconds into the incident. */
  getT: () => number
}

/* --------------------------------- Display --------------------------------- */

/** The thing that flashes the three-digit code: a vending machine or an LED board, as the scene says. */
export function Display({ scene, incident, getT }: ActorProps) {
  const [showing, setShowing] = useState(false)
  const shown = useRef(false)
  useFrame(() => {
    const on = codeVisible(incident, getT())
    if (on !== shown.current) {
      shown.current = on
      setShowing(on)
    }
  })
  if (scene.display.kind === 'vending') {
    return (
      <VendingMachine
        position={DISPLAY_POSITION}
        rotationY={DISPLAY_ROTATION}
        blood={false}
        sign={showing ? incident.code.digits : scene.display.idle}
        emptyShelf={null}
      />
    )
  }
  return <CodeBoard accent={scene.palette.accent} idle={scene.display.idle} code={incident.code.digits} showing={showing} />
}

function boardTexture(text: string, accent: string, size: number) {
  return createCanvasTexture(512, 256, (ctx) => {
    ctx.fillStyle = '#04070b'
    ctx.fillRect(0, 0, 512, 256)
    ctx.strokeStyle = accent
    ctx.globalAlpha = 0.5
    ctx.lineWidth = 6
    ctx.strokeRect(10, 10, 492, 236)
    ctx.globalAlpha = 1
    ctx.shadowColor = accent
    ctx.shadowBlur = 24
    ctx.fillStyle = accent
    ctx.font = `bold ${size}px ui-monospace, "Courier New", monospace`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(text, 256, 132, 470)
  })
}

/** A pole-mounted LED board. It shows its idle text until the code flashes up in big letters. */
function CodeBoard({ accent, idle, code, showing }: { accent: string; idle: string; code: string; showing: boolean }) {
  const idleMap = useMemo(() => boardTexture(idle, accent, 70), [idle, accent])
  const codeMap = useMemo(() => boardTexture(code, accent, 170), [code, accent])
  useEffect(
    () => () => {
      idleMap.dispose()
      codeMap.dispose()
    },
    [idleMap, codeMap],
  )
  const glow = useMemo(() => new THREE.Color(accent), [accent])
  return (
    <group position={DISPLAY_POSITION} rotation-y={DISPLAY_ROTATION}>
      <mesh position-y={1.1} castShadow>
        <cylinderGeometry args={[0.07, 0.09, 2.2, 10]} />
        <meshStandardMaterial color="#2a2f36" metalness={0.8} roughness={0.45} />
      </mesh>
      <mesh position-y={2.15} castShadow>
        <boxGeometry args={[2.1, 1.1, 0.16]} />
        <meshStandardMaterial color="#14171c" metalness={0.6} roughness={0.4} />
      </mesh>
      <mesh position={[0, 2.15, 0.085]}>
        <planeGeometry args={[1.9, 0.95]} />
        <meshBasicMaterial map={showing ? codeMap : idleMap} toneMapped={false} />
      </mesh>
      <pointLight position={[0, 2.1, 1]} color={glow} intensity={showing ? 16 : 5} distance={6} decay={2} />
    </group>
  )
}

/* ---------------------------------- Cargo ---------------------------------- */

/** How tall each kind of cargo stands, so it rests on the ground. */
const CARGO_HALF: Record<CargoKind, number> = { crate: 0.35, barrel: 0.45, suitcase: 0.45, parcel: 0.275 }

export function Cargo({ kind, crate, getT }: { kind: CargoKind; crate: Incident['crates'][number]; getT: () => number }) {
  const group = useRef<THREE.Group>(null)
  const color = useMemo(() => new THREE.Color(crate.color.hex), [crate.color.hex])
  const half = CARGO_HALF[kind]
  useFrame(() => {
    const g = group.current
    if (!g) return
    const height = crateHeight(crate.at, getT())
    g.visible = height !== null
    if (height === null) return
    g.position.set(crate.x, height + half, crate.z)
    // Tumbles a little on the way down, then settles square.
    g.rotation.set(Math.min(height, 1) * crate.spin * 0.6, crate.spin, Math.min(height, 1) * crate.spin * 0.4)
  })
  const body = <meshStandardMaterial color={color} emissive={color} emissiveIntensity={0.22} roughness={0.7} />
  const dark = <meshStandardMaterial color="#14161a" roughness={0.9} />
  return (
    <group ref={group} visible={false}>
      {kind === 'crate' && (
        <>
          <mesh castShadow receiveShadow>
            <boxGeometry args={[0.7, 0.7, 0.7]} />
            {body}
          </mesh>
          {[-0.24, 0.24].map((y) => (
            <mesh key={y} position-y={y}>
              <boxGeometry args={[0.72, 0.09, 0.72]} />
              {dark}
            </mesh>
          ))}
        </>
      )}
      {kind === 'barrel' && (
        <>
          <mesh castShadow receiveShadow>
            <cylinderGeometry args={[0.33, 0.33, 0.9, 18]} />
            {body}
          </mesh>
          {[-0.28, 0.28].map((y) => (
            <mesh key={y} position-y={y}>
              <cylinderGeometry args={[0.345, 0.345, 0.07, 18]} />
              {dark}
            </mesh>
          ))}
        </>
      )}
      {kind === 'suitcase' && (
        <>
          <mesh castShadow receiveShadow>
            <boxGeometry args={[0.62, 0.9, 0.32]} />
            {body}
          </mesh>
          <mesh position={[0, 0.5, 0]}>
            <boxGeometry args={[0.24, 0.1, 0.06]} />
            {dark}
          </mesh>
          {[-0.18, 0.18].map((x) => (
            <mesh key={x} position={[x, 0, 0.165]}>
              <boxGeometry args={[0.05, 0.92, 0.01]} />
              {dark}
            </mesh>
          ))}
        </>
      )}
      {kind === 'parcel' && (
        <>
          <mesh castShadow receiveShadow>
            <boxGeometry args={[0.8, 0.55, 0.6]} />
            {body}
          </mesh>
          <mesh position-y={0.001}>
            <boxGeometry args={[0.1, 0.56, 0.61]} />
            <meshStandardMaterial color="#e8dcb5" roughness={0.6} />
          </mesh>
        </>
      )}
    </group>
  )
}

/* --------------------------------- Vehicle --------------------------------- */

interface Rig {
  body: { size: [number, number, number]; x: number; y: number }
  cab: { size: [number, number, number]; x: number; y: number } | null
  frontX: number
  headY: number
  roof: { x: number; y: number }
  wheels: number[]
  /** The path is stretched for long vehicles, so they leave the picture before the incident ends. */
  reach: number
  length: number
}

const RIGS: Record<VehicleKind, Rig> = {
  truck: { body: { size: [3.9, 2.3, 2.2], x: -0.7, y: 1.95 }, cab: { size: [1.5, 1.75, 2.1], x: 2.05, y: 1.5 }, frontX: 2.84, headY: 0.98, roof: { x: 2.05, y: 2.5 }, wheels: [2.1, -1.2, -2.2], reach: 1, length: 5.6 },
  van: { body: { size: [3, 1.9, 1.9], x: -0.5, y: 1.55 }, cab: { size: [1.5, 1.4, 1.9], x: 1.75, y: 1.2 }, frontX: 2.5, headY: 0.85, roof: { x: 1.7, y: 2.1 }, wheels: [1.7, -1.3], reach: 1, length: 4.4 },
  tram: { body: { size: [9.4, 2.5, 2.4], x: -0.4, y: 1.95 }, cab: null, frontX: 4.3, headY: 0.9, roof: { x: 3.7, y: 3.35 }, wheels: [3.4, -3.6], reach: 1.18, length: 9.4 },
}

const HEADLIGHT_ON = new THREE.Color('#fff4d6').multiplyScalar(7)
const HEADLIGHT_OFF = new THREE.Color('#3a3f45')
const OFF = new THREE.Color('#1a1d22')
/** The roof lights flash in these colours, alternating by chirp. */
const SIGNAL_COLORS: Record<SignalKind, [string, string]> = {
  siren: ['#ff2a2a', '#2a6bff'],
  horn: ['#ffb020', '#ffb020'],
  alarm: ['#ff2a2a', '#ffffff'],
}
const SIGNAL_BRIGHT = 8
const TRACK_Y = -0.95

/** The vehicle driving across the scene, facing +x (turned around to drive the other way). */
export function Vehicle({ scene, incident, getT }: ActorProps) {
  const rig = RIGS[scene.vehicle.kind]
  const group = useRef<THREE.Group>(null)
  const lamps = useRef<(THREE.MeshBasicMaterial | null)[]>([])
  const beam = useRef<THREE.ShaderMaterial>(null)
  const spot = useRef<THREE.SpotLight>(null)
  const barA = useRef<THREE.MeshBasicMaterial>(null)
  const barB = useRef<THREE.MeshBasicMaterial>(null)
  const signalLight = useRef<THREE.PointLight>(null)
  const body = useMemo(() => new THREE.Color(incident.truck.color.hex), [incident.truck.color.hex])
  const cab = useMemo(() => body.clone().multiplyScalar(0.8), [body])
  const [colorA, colorB] = useMemo(() => SIGNAL_COLORS[scene.signal.kind].map((c) => new THREE.Color(c)), [scene.signal.kind])
  const target = useMemo(() => {
    const object = new THREE.Object3D()
    object.position.set(rig.frontX + 11, 0.3, 0)
    return object
  }, [rig.frontX])
  const beamUniforms = useMemo(() => ({ uColor: { value: new THREE.Color('#fff1d0') }, uStrength: { value: 0 } }), [])
  const lift = scene.vehicle.kind === 'tram' ? TRACK_Y : 0

  useFrame(() => {
    const t = getT()
    const g = group.current
    if (g) {
      g.position.set(truckX(incident, t) * rig.reach, lift, LANE_Z)
      g.rotation.y = incident.truck.direction === 1 ? 0 : Math.PI
    }
    const lit = headlightsOn(incident, t)
    for (const lamp of lamps.current) lamp?.color.copy(lit ? HEADLIGHT_ON : HEADLIGHT_OFF)
    if (spot.current) spot.current.intensity = lit ? 120 : 0
    if (beam.current) beam.current.uniforms.uStrength.value = lit ? 0.55 : 0

    // Each chirp lights the roof bar, alternating between the signal's two colours.
    const chirp = sirenChirp(incident, t)
    barA.current?.color.copy(chirp >= 0 && chirp % 2 === 0 ? colorA.clone().multiplyScalar(SIGNAL_BRIGHT) : OFF)
    barB.current?.color.copy(chirp >= 0 && chirp % 2 === 1 ? colorB.clone().multiplyScalar(SIGNAL_BRIGHT) : OFF)
    if (signalLight.current) {
      signalLight.current.intensity = chirp >= 0 ? 70 : 0
      signalLight.current.color.copy(chirp % 2 === 0 ? colorA : colorB)
    }
  })

  const { body: b, cab: c } = rig
  return (
    <group ref={group}>
      <mesh position={[0.2, 0.62, 0]} castShadow>
        <boxGeometry args={[rig.length, 0.36, 2]} />
        <meshStandardMaterial color="#23272d" metalness={0.5} roughness={0.6} />
      </mesh>
      <mesh position={[b.x, b.y, 0]} castShadow receiveShadow>
        <boxGeometry args={b.size} />
        <meshStandardMaterial color={body} metalness={0.25} roughness={0.65} />
      </mesh>
      {c && (
        <>
          <mesh position={[c.x, c.y, 0]} castShadow>
            <boxGeometry args={c.size} />
            <meshStandardMaterial color={cab} metalness={0.3} roughness={0.55} />
          </mesh>
          <mesh position={[rig.frontX - 0.02, c.y + 0.35, 0]}>
            <boxGeometry args={[0.05, 0.8, c.size[2] - 0.4]} />
            <meshStandardMaterial color="#0b1019" metalness={0.8} roughness={0.15} />
          </mesh>
        </>
      )}
      {/* A tram has a long window band and a dark nose instead of a cab */}
      {!c &&
        [-1, 1].map((s) => (
          <mesh key={s} position={[b.x, b.y + 0.25, s * (b.size[2] / 2 + 0.01)]} rotation-y={s === 1 ? 0 : Math.PI}>
            <planeGeometry args={[b.size[0] - 1, 0.8]} />
            <meshStandardMaterial color="#0b1019" metalness={0.8} roughness={0.15} />
          </mesh>
        ))}
      {!c && (
        <mesh position={[rig.frontX - 0.02, 1.9, 0]}>
          <boxGeometry args={[0.05, 1, 2.1]} />
          <meshStandardMaterial color="#0b1019" metalness={0.8} roughness={0.15} />
        </mesh>
      )}
      {rig.wheels.map((x) =>
        [-1.02, 1.02].map((z) => (
          <mesh key={`${x}:${z}`} position={[x, 0.5, z]} rotation-x={Math.PI / 2} castShadow>
            <cylinderGeometry args={[0.52, 0.52, 0.34, 18]} />
            <meshStandardMaterial color="#0e0f12" roughness={0.9} />
          </mesh>
        )),
      )}

      {/* Headlights, the light they throw ahead, and its visible beam */}
      {[-0.72, 0.72].map((z, i) => (
        <mesh key={z} position={[rig.frontX, rig.headY, z]} rotation-y={Math.PI / 2}>
          <circleGeometry args={[0.17, 16]} />
          <meshBasicMaterial ref={(m) => void (lamps.current[i] = m)} color={HEADLIGHT_OFF} toneMapped={false} />
        </mesh>
      ))}
      <primitive object={target} />
      <spotLight ref={spot} position={[rig.frontX - 0.04, rig.headY + 0.05, 0]} target={target} color="#fff1d0" intensity={0} angle={0.5} penumbra={0.55} distance={16} decay={1.4} />
      <mesh position={[rig.frontX + 5, rig.headY - 0.03, 0]} rotation-z={Math.PI / 2}>
        <cylinderGeometry args={[0.18, 2.3, 10, 28, 1, true]} />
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

      {/* Roof signal bar */}
      <mesh position={[rig.roof.x, rig.roof.y, -0.5]}>
        <boxGeometry args={[0.6, 0.26, 0.7]} />
        <meshBasicMaterial ref={barA} color={OFF} toneMapped={false} />
      </mesh>
      <mesh position={[rig.roof.x, rig.roof.y, 0.5]}>
        <boxGeometry args={[0.6, 0.26, 0.7]} />
        <meshBasicMaterial ref={barB} color={OFF} toneMapped={false} />
      </mesh>
      <pointLight ref={signalLight} position={[rig.roof.x, rig.roof.y + 0.5, 0]} intensity={0} distance={9} decay={2} />
    </group>
  )
}
