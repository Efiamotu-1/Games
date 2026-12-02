import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { beamFragmentShader, beamVertexShader } from './beamShader'

/** Procedural metal streetlamp with a flickering, shadow-casting spotlight and a visible light shaft. */

export const LAMP_WARM = '#ffb45c'
const LAMP_INTENSITY = 320
const LAMP_HEAD = new THREE.Vector3(1.5, 4.55, 0)

/** Mostly steady with a slight shimmer, broken by random stuttering bursts and rare dropouts. */
function useFlicker() {
  const state = useRef({ level: 1, burstEnds: 0, nextBurst: 1.5, nextStep: 0 })

  return (time: number) => {
    const f = state.current
    if (time >= f.nextBurst) {
      f.burstEnds = time + 0.15 + Math.random() * 0.9
      f.nextBurst = f.burstEnds + 1 + Math.random() * 5
    }
    if (time < f.burstEnds) {
      if (time >= f.nextStep) {
        f.level = Math.random() < 0.35 ? 0.04 + Math.random() * 0.12 : 0.45 + Math.random() * 0.65
        f.nextStep = time + 0.03 + Math.random() * 0.09
      }
    } else {
      f.level = 0.97 + Math.sin(time * 47) * 0.015 + Math.random() * 0.02
    }
    return f.level
  }
}

export function Streetlamp({
  position,
  color = LAMP_WARM,
}: {
  position: [number, number, number]
  color?: string
}) {
  const light = useRef<THREE.SpotLight>(null)
  const glow = useRef<THREE.PointLight>(null)
  const lens = useRef<THREE.MeshBasicMaterial>(null)
  const beam = useRef<THREE.ShaderMaterial>(null)
  const flicker = useFlicker()

  const target = useMemo(() => {
    const object = new THREE.Object3D()
    object.position.set(LAMP_HEAD.x + 0.5, 0, 0.4)
    return object
  }, [])

  const armCurve = useMemo(
    () =>
      new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 4.2, 0),
        new THREE.Vector3(0.15, 4.65, 0),
        new THREE.Vector3(0.6, 4.86, 0),
        new THREE.Vector3(1.25, 4.76, 0),
      ]),
    [],
  )

  const beamUniforms = useMemo(
    () => ({ uColor: { value: new THREE.Color(LAMP_WARM) }, uStrength: { value: 0.16 } }),
    [],
  )

  useFrame(({ clock }) => {
    const level = flicker(clock.elapsedTime)
    if (light.current) light.current.intensity = LAMP_INTENSITY * level
    if (glow.current) glow.current.intensity = 5 * level
    if (lens.current) lens.current.color.set(color).multiplyScalar(0.15 + level * 5)
    if (beam.current) {
      beam.current.uniforms.uStrength.value = 0.16 * level
      beam.current.uniforms.uColor.value.set(color)
    }
  })

  const metal = <meshStandardMaterial color="#3a4148" metalness={0.85} roughness={0.42} />

  return (
    <group position={position}>
      {/* Concrete footing, flange and bolts */}
      <mesh position-y={0.12} castShadow receiveShadow>
        <cylinderGeometry args={[0.26, 0.3, 0.24, 20]} />
        <meshStandardMaterial color="#3d3d3a" roughness={0.9} />
      </mesh>
      <mesh position-y={0.27} castShadow>
        <cylinderGeometry args={[0.18, 0.18, 0.06, 20]} />
        {metal}
      </mesh>
      {[0, 1, 2, 3].map((i) => (
        <mesh key={i} position={[Math.cos((i * Math.PI) / 2) * 0.14, 0.32, Math.sin((i * Math.PI) / 2) * 0.14]}>
          <cylinderGeometry args={[0.022, 0.022, 0.05, 6]} />
          {metal}
        </mesh>
      ))}

      {/* Tapered pole with collars */}
      <mesh position-y={2.25} castShadow>
        <cylinderGeometry args={[0.065, 0.11, 3.9, 16]} />
        {metal}
      </mesh>
      {[0.75, 4.2].map((y) => (
        <mesh key={y} position-y={y} castShadow>
          <cylinderGeometry args={[0.125, 0.125, 0.09, 16]} />
          {metal}
        </mesh>
      ))}

      {/* Curved arm */}
      <mesh castShadow>
        <tubeGeometry args={[armCurve, 32, 0.045, 10, false]} />
        {metal}
      </mesh>

      {/* Lamp head. It does not cast shadows, so it cannot occlude its own light. */}
      <group position={[LAMP_HEAD.x, LAMP_HEAD.y + 0.17, 0]}>
        <mesh>
          <cylinderGeometry args={[0.14, 0.36, 0.22, 24]} />
          {metal}
        </mesh>
        <mesh position-y={0.14}>
          <sphereGeometry args={[0.14, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2]} />
          {metal}
        </mesh>
        <mesh position-y={-0.115} rotation-x={Math.PI / 2}>
          <circleGeometry args={[0.28, 24]} />
          <meshBasicMaterial ref={lens} color={color} toneMapped={false} />
        </mesh>
      </group>

      <primitive object={target} />
      <spotLight
        ref={light}
        position={LAMP_HEAD}
        target={target}
        color={color}
        intensity={LAMP_INTENSITY}
        angle={0.78}
        penumbra={0.7}
        distance={18}
        decay={2}
        castShadow
        shadow-mapSize={[1024, 1024]}
        shadow-camera-near={0.5}
        shadow-camera-far={14}
        shadow-bias={-0.0004}
        shadow-normalBias={0.02}
      />
      <pointLight ref={glow} position={[LAMP_HEAD.x, LAMP_HEAD.y - 0.1, 0]} color={color} distance={4} />

      {/* Light shaft through the fog: an open cone from the lens to the ground */}
      <mesh position={[LAMP_HEAD.x + 0.25, LAMP_HEAD.y / 2, 0.2]} rotation={[-0.088, 0, 0.11]}>
        <cylinderGeometry args={[0.24, 2.5, LAMP_HEAD.y, 48, 1, true]} />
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
  )
}
