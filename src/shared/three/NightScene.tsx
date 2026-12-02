import { memo, useEffect, useMemo, type ReactNode } from 'react'
import { Canvas } from '@react-three/fiber'
import { MeshReflectorMaterial, PointerLockControls } from '@react-three/drei'
import { Bloom, ChromaticAberration, EffectComposer, Noise, ToneMapping, Vignette } from '@react-three/postprocessing'
import { BlendFunction, ToneMappingMode } from 'postprocessing'
import * as THREE from 'three'
import { seededRandom } from '../random'
import { createCanvasTexture } from './textures'
import { NIGHT, START } from './constants'

const CHROMATIC_OFFSET = new THREE.Vector2(0.0012, 0.0008)

/** The wet asphalt plane: its size and where its centre sits on the ground. */
export interface Ground {
  width: number
  length: number
  /** World z of the plane's centre. */
  z: number
}

const PARKING_LOT: Ground = { width: 60, length: 60, z: 0 }

/**
 * The shared night parking lot: fog, wet reflective asphalt, bay markings, base lighting, mouse look and
 * post-processing. Games add their own props, lamps and player rig as children.
 *
 * Clicking the view captures the mouse. `onLockChange` must be stable (a state setter is ideal), and
 * children should be memoised if the parent re-renders often.
 */
export default function NightScene({
  viewId,
  onLockChange,
  fogDensity = 0.06,
  ground = PARKING_LOT,
  bays = true,
  showGround = true,
  sky = NIGHT,
  ambient = 1.6,
  far = 80,
  children,
}: {
  /** DOM id for the clickable view; also lets a button start mouse look with element.click(). */
  viewId: string
  onLockChange: (locked: boolean) => void
  /** Exponential fog density. Lower sees further. */
  fogDensity?: number
  /** Size and position of the wet asphalt. Defaults to the parking lot. */
  ground?: Ground
  /** Paints the parking bay lines. Turn off for games that draw their own markings. */
  bays?: boolean
  /** Colour of the sky and the fog. Defaults to near-black night. */
  sky?: string
  /** Strength of the general sky light. Higher is brighter. */
  ambient?: number
  /** Draws the wet asphalt. Turn off when the game builds its own floor. */
  showGround?: boolean
  /** Camera far plane in metres. */
  far?: number
  children: ReactNode
}) {
  return (
    <div id={viewId} className="absolute inset-0 cursor-crosshair">
      <Canvas
        shadows="percentage"
        dpr={[1, 1.5]}
        // An explicit rotation stops R3F from tilting the camera down to face the origin.
        camera={{ position: START, rotation: [0.03, 0, 0], fov: 70, near: 0.05, far }}
        gl={{ antialias: false, powerPreference: 'high-performance' }}
      >
        <Backdrop fogDensity={fogDensity} width={ground.width} length={ground.length} z={ground.z} bays={bays} showGround={showGround} sky={sky} ambient={ambient} />
        {children}
        <MouseLook viewId={viewId} onLockChange={onLockChange} />
        <Effects />
      </Canvas>
    </div>
  )
}

// The pieces below are memoised: games re-render often, and the reflector would rebuild its buffers each time.
const Backdrop = memo(function Backdrop({
  fogDensity,
  width,
  length,
  z,
  bays,
  showGround,
  sky,
  ambient,
}: {
  fogDensity: number
  width: number
  length: number
  z: number
  bays: boolean
  showGround: boolean
  sky: string
  ambient: number
}) {
  return (
    <>
      <color attach="background" args={[sky]} />
      <fogExp2 attach="fog" args={[sky, fogDensity]} />
      <hemisphereLight args={['#4a679c', '#15181d', ambient]} />
      {/* Faint moonlight so unlit shapes still read in silhouette. */}
      <directionalLight position={[6, 10, 4]} color="#6f8fc4" intensity={0.55} />
      {showGround && <WetAsphalt width={width} length={length} z={z} />}
      {showGround && bays && <ParkingMarkings />}
    </>
  )
})

const MouseLook = memo(function MouseLook({
  viewId,
  onLockChange,
}: {
  viewId: string
  onLockChange: (locked: boolean) => void
}) {
  return (
    <PointerLockControls
      selector={`#${viewId}`}
      onLock={() => onLockChange(true)}
      onUnlock={() => onLockChange(false)}
    />
  )
})

// Memoised so the effect chain is never rebuilt by a parent re-render.
const Effects = memo(function Effects() {
  return (
    <EffectComposer multisampling={4}>
      <Bloom mipmapBlur intensity={0.9} luminanceThreshold={0.85} luminanceSmoothing={0.2} />
      <ChromaticAberration offset={CHROMATIC_OFFSET} radialModulation modulationOffset={0.2} />
      <Vignette offset={0.25} darkness={0.75} />
      <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
      <Noise blendFunction={BlendFunction.SOFT_LIGHT} opacity={0.45} />
    </EffectComposer>
  )
})

/* --------------------------------- Ground --------------------------------- */

/** Roughness map: dark blotches are standing water, light speckle is dry grit. */
function createWetnessTexture() {
  const size = 512
  return createCanvasTexture(size, size, (ctx) => {
    const random = seededRandom(404)
    ctx.fillStyle = 'rgb(170,170,170)'
    ctx.fillRect(0, 0, size, size)

    for (let i = 0; i < 70; i++) {
      const x = random() * size
      const y = random() * size
      const radius = 12 + random() * 60
      // Repeat each puddle across the edges so the texture tiles without seams.
      for (const dx of [-size, 0, size]) {
        for (const dy of [-size, 0, size]) {
          const cx = x + dx
          const cy = y + dy
          const blot = ctx.createRadialGradient(cx, cy, 0, cx, cy, radius)
          blot.addColorStop(0, 'rgba(20,20,20,0.95)')
          blot.addColorStop(0.65, 'rgba(35,35,35,0.7)')
          blot.addColorStop(1, 'rgba(40,40,40,0)')
          ctx.fillStyle = blot
          ctx.fillRect(cx - radius, cy - radius, radius * 2, radius * 2)
        }
      }
    }

    for (let i = 0; i < 9000; i++) {
      const shade = Math.floor(90 + random() * 165)
      ctx.fillStyle = `rgba(${shade},${shade},${shade},0.35)`
      ctx.fillRect(random() * size, random() * size, 1.5, 1.5)
    }
  })
}

function WetAsphalt({ width, length, z }: { width: number; length: number; z: number }) {
  const wetness = useMemo(() => {
    const texture = createWetnessTexture()
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping
    // One tile per 15 m, so puddles keep their size whatever the plane's shape.
    texture.repeat.set(width / 15, length / 15)
    return texture
  }, [width, length])
  useEffect(() => () => wetness.dispose(), [wetness])

  return (
    // Rotated flat, so the plane's own y is world -z.
    <mesh rotation-x={-Math.PI / 2} position={[0, 0, z]} receiveShadow>
      <planeGeometry args={[width, length]} />
      <MeshReflectorMaterial
        resolution={1024}
        blur={[320, 90]}
        mixBlur={1}
        mixStrength={9}
        mixContrast={1.05}
        mirror={0.6}
        depthScale={1}
        minDepthThreshold={0.4}
        maxDepthThreshold={1.3}
        color="#15181d"
        metalness={0.45}
        roughness={0.9}
        roughnessMap={wetness}
      />
    </mesh>
  )
}

const BAY_LINES = [-8.4, -5.6, -2.8, 0, 2.8, 5.6, 8.4]

function ParkingMarkings() {
  return (
    <group position-y={0.004}>
      {[-9.5, 4.5].map((z) =>
        BAY_LINES.map((x) => (
          <mesh key={`${x}:${z}`} position={[x, 0, z]} rotation-x={-Math.PI / 2} receiveShadow>
            <planeGeometry args={[0.11, 4.6]} />
            <meshStandardMaterial color="#8d8a72" roughness={0.55} transparent opacity={0.55} depthWrite={false} />
          </mesh>
        )),
      )}
    </group>
  )
}
