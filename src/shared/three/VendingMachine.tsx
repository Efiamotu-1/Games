import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { createCanvasTexture } from './textures'
import type { Vec3 } from './constants'

const CAN_COLORS = ['#ff3b5c', '#ffd23f', '#2de2e6', '#7cff6b', '#ff8a1f', '#b56bff']
const SHELVES = [1.62, 1.31, 1.0, 0.69]
const SLOTS = [-0.36, -0.18, 0, 0.18]

function createSignTexture(label: string, ink: string, border: string) {
  const texture = createCanvasTexture(512, 128, (ctx) => {
    ctx.fillStyle = '#120a1c'
    ctx.fillRect(0, 0, 512, 128)
    ctx.strokeStyle = border
    ctx.lineWidth = 6
    ctx.strokeRect(10, 10, 492, 108)
    ctx.fillStyle = ink
    ctx.font = 'italic 900 68px "Arial Black", Impact, sans-serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(label, 256, 68, 450)
  })
  texture.colorSpace = THREE.SRGBColorSpace
  return texture
}

export function VendingMachine({
  position,
  rotationY,
  blood,
  sign: label,
  emptyShelf,
}: {
  position: Vec3
  rotationY: number
  /** Everything that glows or is painted turns blood red. */
  blood: boolean
  sign: string
  /** Index of a shelf with no cans, or null. */
  emptyShelf: number | null
}) {
  const glow = blood ? '#ff1220' : '#4fd8ff'
  const sign = useMemo(
    () => createSignTexture(label, blood ? '#ff2a2a' : '#ff4fa3', blood ? '#8a0010' : '#2de2e6'),
    [label, blood],
  )
  useEffect(() => () => sign.dispose(), [sign])

  const light = useRef<THREE.PointLight>(null)
  const backlight = useRef<THREE.MeshBasicMaterial>(null)

  useFrame(({ clock }) => {
    // Fluorescent-tube hum.
    const t = clock.elapsedTime
    const hum = 1 + Math.sin(t * 11) * 0.025 + Math.sin(t * 2.3) * 0.04
    if (light.current) light.current.intensity = 9 * hum
    backlight.current?.color.set(blood ? '#7d0610' : '#1c6f8c').multiplyScalar(hum)
  })

  const shell = <meshStandardMaterial color={blood ? '#4a0006' : '#12606e'} metalness={0.55} roughness={0.35} />
  const chrome = <meshStandardMaterial color="#aab4bd" metalness={0.95} roughness={0.22} />

  return (
    <group position={position} rotation-y={rotationY}>
      {/* Cabinet and feet */}
      <mesh position-y={1.07} castShadow receiveShadow>
        <boxGeometry args={[1.15, 2.02, 0.72]} />
        {shell}
      </mesh>
      {[-0.46, 0.46].map((x) =>
        [-0.26, 0.26].map((z) => (
          <mesh key={`${x}:${z}`} position={[x, 0.03, z]} castShadow>
            <boxGeometry args={[0.12, 0.06, 0.12]} />
            <meshStandardMaterial color="#111" />
          </mesh>
        )),
      )}

      <group position-z={0.362}>
        {/* Illuminated header */}
        <mesh position={[0, 1.91, 0.004]}>
          <planeGeometry args={[1.02, 0.255]} />
          <meshBasicMaterial map={sign} color={[1.9, 1.9, 1.9]} toneMapped={false} />
        </mesh>

        {/* Backlit product window */}
        <mesh position={[-0.09, 1.155, 0.002]}>
          <planeGeometry args={[0.8, 1.17]} />
          <meshBasicMaterial ref={backlight} color="#1c6f8c" toneMapped={false} />
        </mesh>
        {SHELVES.map((y, row) => (
          <group key={y} position-y={y}>
            {(emptyShelf === row ? [] : SLOTS).map((x, column) => {
              const color = blood ? '#b30d18' : CAN_COLORS[(row * 2 + column) % CAN_COLORS.length]
              return (
                <group key={x} position={[x, 0, 0.045]}>
                  <mesh>
                    <cylinderGeometry args={[0.05, 0.05, 0.19, 16]} />
                    <meshStandardMaterial color={color} emissive={color} emissiveIntensity={0.55} roughness={0.3} />
                  </mesh>
                  <mesh position-y={0.102}>
                    <cylinderGeometry args={[0.042, 0.05, 0.016, 16]} />
                    {chrome}
                  </mesh>
                </group>
              )
            })}
            <mesh position={[-0.09, -0.12, 0.05]}>
              <boxGeometry args={[0.8, 0.018, 0.1]} />
              {chrome}
            </mesh>
          </group>
        ))}

        {/* Chrome window frame */}
        {[1.75, 0.56].map((y) => (
          <mesh key={y} position={[-0.09, y, 0.06]}>
            <boxGeometry args={[0.85, 0.03, 0.12]} />
            {chrome}
          </mesh>
        ))}
        {[-0.505, 0.325].map((x) => (
          <mesh key={x} position={[x, 1.155, 0.06]}>
            <boxGeometry args={[0.03, 1.22, 0.12]} />
            {chrome}
          </mesh>
        ))}

        {/* Selector column: buttons, price readout and coin slot */}
        <mesh position={[0.45, 1.155, 0.012]}>
          <boxGeometry args={[0.18, 1.2, 0.024]} />
          <meshStandardMaterial color="#1b1f24" metalness={0.6} roughness={0.4} />
        </mesh>
        <mesh position={[0.45, 1.65, 0.027]}>
          <planeGeometry args={[0.13, 0.07]} />
          <meshBasicMaterial color={[0.3, 2.6, 0.7]} toneMapped={false} />
        </mesh>
        {[1.5, 1.38, 1.26, 1.14, 1.02].map((y, i) => (
          <mesh key={y} position={[0.45, y, 0.034]}>
            <boxGeometry args={[0.11, 0.055, 0.025]} />
            <meshStandardMaterial color={CAN_COLORS[i]} emissive={CAN_COLORS[i]} emissiveIntensity={1.6} />
          </mesh>
        ))}
        <mesh position={[0.45, 0.82, 0.03]}>
          <boxGeometry args={[0.08, 0.13, 0.015]} />
          {chrome}
        </mesh>
        <mesh position={[0.45, 0.82, 0.039]}>
          <planeGeometry args={[0.012, 0.075]} />
          <meshBasicMaterial color="#000" />
        </mesh>

        {/* Dispenser tray */}
        <mesh position={[-0.09, 0.32, 0.015]}>
          <boxGeometry args={[0.72, 0.24, 0.03]} />
          {chrome}
        </mesh>
        <mesh position={[-0.09, 0.32, 0.032]}>
          <planeGeometry args={[0.64, 0.16]} />
          <meshStandardMaterial color="#050505" roughness={0.9} />
        </mesh>

        {/* Neon side strips */}
        {[-0.555, 0.555].map((x) => (
          <mesh key={x} position={[x, 1.07, 0.008]}>
            <boxGeometry args={[0.018, 1.94, 0.018]} />
            <meshBasicMaterial color={blood ? [3, 0.08, 0.1] : [0.35, 2.8, 3]} toneMapped={false} />
          </mesh>
        ))}
      </group>

      <pointLight ref={light} position={[0, 1.25, 1]} color={glow} intensity={9} distance={7} decay={2} />
    </group>
  )
}
