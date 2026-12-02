import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { beamFragmentShader, beamVertexShader } from '../../shared/three/beamShader'
import type { Vec3 } from '../../shared/three/constants'

const UP = new THREE.Vector3(0, 1, 0)

/** A visible shaft of light through the haze, narrow at `from` and widening to `to`. */
export function LightShaft({ from, to, startRadius, endRadius, color, strength }: { from: Vec3; to: Vec3; startRadius: number; endRadius: number; color: string; strength: number }) {
  const { position, quaternion, length } = useMemo(() => {
    const a = new THREE.Vector3(...from)
    const b = new THREE.Vector3(...to)
    const direction = a.clone().sub(b)
    const length = direction.length()
    return {
      position: a.clone().add(b).multiplyScalar(0.5),
      // The cylinder's top is its narrow end, so point it at the source.
      quaternion: new THREE.Quaternion().setFromUnitVectors(UP, direction.normalize()),
      length,
    }
  }, [from, to])
  const uniforms = useMemo(() => ({ uColor: { value: new THREE.Color(color) }, uStrength: { value: strength } }), [color, strength])
  return (
    <mesh position={position} quaternion={quaternion}>
      <cylinderGeometry args={[startRadius, endRadius, length, 36, 1, true]} />
      <shaderMaterial
        uniforms={uniforms}
        vertexShader={beamVertexShader}
        fragmentShader={beamFragmentShader}
        transparent
        depthWrite={false}
        side={THREE.DoubleSide}
        blending={THREE.AdditiveBlending}
      />
    </mesh>
  )
}

/**
 * The scene's main light: a shadow-casting spot aimed at where the incident happens, with a faint hum and a
 * visible shaft. `source` is where the lamp is; the glowing lens is drawn there by the caller.
 */
export function KeySpot({ source, aim = [0, 0, -1.6], color, intensity = 320, angle = 0.8 }: { source: Vec3; aim?: Vec3; color: string; intensity?: number; angle?: number }) {
  const light = useRef<THREE.SpotLight>(null)
  const target = useMemo(() => {
    const object = new THREE.Object3D()
    object.position.set(...aim)
    return object
  }, [aim])
  useEffect(() => {
    if (light.current) light.current.target = target
  }, [target])
  useFrame(({ clock }) => {
    if (light.current) light.current.intensity = intensity * (0.97 + Math.sin(clock.elapsedTime * 41) * 0.015 + Math.sin(clock.elapsedTime * 3.1) * 0.015)
  })
  return (
    <>
      <primitive object={target} />
      <spotLight
        ref={light}
        position={source}
        color={color}
        intensity={intensity}
        angle={angle}
        penumbra={0.7}
        distance={26}
        decay={2}
        castShadow
        shadow-mapSize={[1024, 1024]}
        shadow-camera-near={0.5}
        shadow-camera-far={20}
        shadow-bias={-0.0004}
        shadow-normalBias={0.02}
      />
      <LightShaft from={source} to={[aim[0], 0, aim[2]]} startRadius={0.25} endRadius={2.6} color={color} strength={0.16} />
    </>
  )
}
