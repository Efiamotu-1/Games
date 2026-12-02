import { memo, useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { seededRandom } from '../../shared/random'
import { createCanvasTexture } from '../../shared/three/textures'
import { DOOR_Z, FINISH_Z, WALL_X } from './layout'
import { LANE_LENGTH } from './rules'

const NEON = new THREE.Color('#3dffb4').multiplyScalar(2.6)
const AMBER = new THREE.Color('#ffb45c').multiplyScalar(2.2)
const COOL = new THREE.Color('#7fb4ff').multiplyScalar(1.6)

/** The 60-metre corridor: walls, props, floor markings and the extraction door. Static, so it renders once. */
export const Lane = memo(function Lane() {
  return (
    <>
      {/* Just enough fill that the walls and props show as shapes while the spotlight is off. */}
      <ambientLight color="#6d86b8" intensity={0.5} />
      <Walls />
      <Markings />
      <Props />
      <ExtractionDoor />
    </>
  )
})

/* --------------------------------- Walls --------------------------------- */

const WALL_LENGTH = LANE_LENGTH + 14
const WALL_CENTER_Z = FINISH_Z / 2 - 1

function Walls() {
  const posts = useMemo(() => Array.from({ length: 12 }, (_, i) => -2 - i * 5.6), [])
  const lamps = useMemo(() => Array.from({ length: 6 }, (_, i) => -4 - i * 11), [])
  return (
    <group>
      {/* Warehouse wall on the left, lower fence wall on the right, and blank ends. */}
      <mesh position={[-WALL_X - 0.4, 4, WALL_CENTER_Z]}>
        <boxGeometry args={[0.8, 8, WALL_LENGTH]} />
        <meshStandardMaterial color="#2a3038" roughness={0.95} />
      </mesh>
      <mesh position={[WALL_X + 0.4, 2.5, WALL_CENTER_Z]}>
        <boxGeometry args={[0.8, 5, WALL_LENGTH]} />
        <meshStandardMaterial color="#22272e" roughness={0.95} />
      </mesh>
      <mesh position={[0, 4, DOOR_Z - 1.4]}>
        <boxGeometry args={[11, 8, 0.8]} />
        <meshStandardMaterial color="#1d2127" roughness={0.95} />
      </mesh>
      <mesh position={[0, 4, 2.6]}>
        <boxGeometry args={[11, 8, 0.8]} />
        <meshStandardMaterial color="#1d2127" roughness={0.95} />
      </mesh>

      {/* Pilasters break up the walls so the player can feel the speed. */}
      {posts.map((z) =>
        [-1, 1].map((side) => (
          <mesh key={`${side}:${z}`} position={[side * (WALL_X - 0.2), side < 0 ? 3.6 : 2.3, z]}>
            <boxGeometry args={[0.4, side < 0 ? 7.2 : 4.6, 0.55]} />
            <meshStandardMaterial color="#343b44" roughness={0.9} />
          </mesh>
        )),
      )}

      {/* Pipe runs and roller shutters along the left wall. */}
      {[3.1, 3.55].map((y) => (
        <mesh key={y} position={[-WALL_X + 0.12, y, WALL_CENTER_Z]} rotation-x={Math.PI / 2}>
          <cylinderGeometry args={[0.075, 0.075, WALL_LENGTH - 4, 10]} />
          <meshStandardMaterial color="#4a525c" metalness={0.8} roughness={0.45} />
        </mesh>
      ))}
      {[-9, -27, -45].map((z) => (
        <mesh key={z} position={[-WALL_X + 0.05, 1.5, z]}>
          <boxGeometry args={[0.12, 3, 5]} />
          <meshStandardMaterial color="#3a424c" metalness={0.5} roughness={0.55} />
        </mesh>
      ))}

      {/* Runway lights: unfogged, so the lane's edges stay readable far ahead. */}
      {lamps.map((z) =>
        [-1, 1].map((side) => (
          <mesh key={`${side}:${z}`} position={[side * (WALL_X - 0.06), side < 0 ? 4.2 : 3.4, z]}>
            <boxGeometry args={[0.1, 0.22, 0.55]} />
            <meshBasicMaterial color={side < 0 ? AMBER : COOL} toneMapped={false} fog={false} />
          </mesh>
        )),
      )}
    </group>
  )
}

/* -------------------------------- Markings -------------------------------- */

function labelTexture(text: string, color: string) {
  return createCanvasTexture(256, 128, (ctx) => {
    ctx.clearRect(0, 0, 256, 128)
    ctx.fillStyle = color
    ctx.font = 'bold 84px "Arial Narrow", Arial, sans-serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(text, 128, 70)
  })
}

function checkerTexture() {
  return createCanvasTexture(256, 64, (ctx) => {
    const cell = 16
    for (let y = 0; y < 4; y++)
      for (let x = 0; x < 16; x++) {
        ctx.fillStyle = (x + y) % 2 ? '#e8ecef' : '#0c0e11'
        ctx.fillRect(x * cell, y * cell, cell, cell)
      }
  })
}

function Markings() {
  const marks = useMemo(
    () => [
      { text: 'START', z: 1.1, color: '#e8ecef' },
      ...[10, 20, 30, 40, 50].map((m) => ({ text: `${m}M`, z: -m + 1.1, color: '#cfd6dc' })),
    ],
    [],
  )
  const textures = useMemo(() => marks.map((mark) => labelTexture(mark.text, mark.color)), [marks])
  const checker = useMemo(checkerTexture, [])
  useEffect(
    () => () => {
      textures.forEach((t) => t.dispose())
      checker.dispose()
    },
    [textures, checker],
  )
  const dashes = useMemo(() => Array.from({ length: 21 }, (_, i) => -2.5 - i * 3), [])

  return (
    <group position-y={0.006}>
      {/* Start line */}
      <mesh position={[0, 0, -0.25]} rotation-x={-Math.PI / 2}>
        <planeGeometry args={[6.9, 0.3]} />
        <meshBasicMaterial color="#e8ecef" transparent opacity={0.75} fog={false} />
      </mesh>
      {/* Finish line */}
      <mesh position={[0, 0.002, FINISH_Z - 0.35]} rotation-x={-Math.PI / 2}>
        <planeGeometry args={[6.9, 0.7]} />
        <meshBasicMaterial map={checker} transparent opacity={0.9} fog={false} />
      </mesh>
      {/* Edge lines and a dashed centre line */}
      {[-3.5, 3.5].map((x) => (
        <mesh key={x} position={[x, 0, FINISH_Z / 2]} rotation-x={-Math.PI / 2}>
          <planeGeometry args={[0.1, LANE_LENGTH + 2]} />
          <meshBasicMaterial color="#cfd6dc" transparent opacity={0.3} />
        </mesh>
      ))}
      {dashes.map((z) => (
        <mesh key={z} position={[0, 0, z]} rotation-x={-Math.PI / 2}>
          <planeGeometry args={[0.16, 1.5]} />
          <meshBasicMaterial color="#d6c35a" transparent opacity={0.32} />
        </mesh>
      ))}
      {/* Distance markers, painted to read as you run towards the door. */}
      {marks.map((mark, i) => (
        <mesh key={mark.text} position={[0, 0.001, mark.z - 0.55]} rotation-x={-Math.PI / 2}>
          <planeGeometry args={[2.4, 1.2]} />
          <meshBasicMaterial map={textures[i]} transparent opacity={0.8} depthWrite={false} />
        </mesh>
      ))}
      {/* Green glow on the floor in front of the door. */}
      <mesh position={[0, 0.003, DOOR_Z + 2.6]} rotation-x={-Math.PI / 2}>
        <planeGeometry args={[5, 6]} />
        <meshBasicMaterial color="#3dffb4" transparent opacity={0.13} blending={THREE.AdditiveBlending} depthWrite={false} fog={false} />
      </mesh>
    </group>
  )
}

/* ---------------------------------- Props ---------------------------------- */

type PropKind = 'barrel' | 'cone' | 'crate' | 'dumpster' | 'pallet'

interface Prop {
  kind: PropKind
  x: number
  z: number
  rotation: number
  color: string
}

/** Clutter along both walls. It sits clear of the walkable lane, so it dresses the run without blocking it. */
function buildProps(): Prop[] {
  const random = seededRandom(60)
  const kinds: PropKind[] = ['barrel', 'barrel', 'cone', 'crate', 'crate', 'dumpster', 'pallet']
  const barrelColors = ['#7a2f22', '#2d5b8a', '#4a4f57']
  const props: Prop[] = []
  for (let z = -5; z > FINISH_Z + 2; z -= 2.4 + random() * 2.2) {
    const side = random() < 0.5 ? -1 : 1
    const kind = kinds[Math.floor(random() * kinds.length)]
    const inset = kind === 'cone' ? 3.58 : kind === 'dumpster' ? 3.85 : 3.95
    props.push({
      kind,
      x: side * (inset + (random() - 0.5) * 0.12),
      z,
      rotation: (random() - 0.5) * 0.5,
      color: kind === 'barrel' ? barrelColors[Math.floor(random() * barrelColors.length)] : '',
    })
  }
  return props
}

function Props() {
  const props = useMemo(buildProps, [])
  return (
    <group>
      {props.map((prop, i) => (
        <group key={i} position={[prop.x, 0, prop.z]} rotation-y={prop.rotation}>
          <PropModel prop={prop} />
        </group>
      ))}
    </group>
  )
}

function PropModel({ prop }: { prop: Prop }) {
  switch (prop.kind) {
    case 'barrel':
      return (
        <mesh position-y={0.46}>
          <cylinderGeometry args={[0.3, 0.3, 0.92, 14]} />
          <meshStandardMaterial color={prop.color} metalness={0.55} roughness={0.5} />
        </mesh>
      )
    case 'cone':
      return (
        <group>
          <mesh position-y={0.35}>
            <coneGeometry args={[0.2, 0.7, 14]} />
            <meshStandardMaterial color="#ff6a1a" roughness={0.6} />
          </mesh>
          <mesh position-y={0.4}>
            <cylinderGeometry args={[0.1, 0.13, 0.12, 14]} />
            <meshStandardMaterial color="#e8ecef" roughness={0.5} />
          </mesh>
        </group>
      )
    case 'crate':
      return (
        <mesh position-y={0.45}>
          <boxGeometry args={[0.9, 0.9, 0.9]} />
          <meshStandardMaterial color="#6b5236" roughness={0.85} />
        </mesh>
      )
    case 'dumpster':
      return (
        <group>
          <mesh position-y={0.6}>
            <boxGeometry args={[1.1, 1.2, 2]} />
            <meshStandardMaterial color="#2f5a3a" metalness={0.4} roughness={0.6} />
          </mesh>
          <mesh position={[0, 1.25, 0]}>
            <boxGeometry args={[1.18, 0.1, 2.08]} />
            <meshStandardMaterial color="#26482f" metalness={0.4} roughness={0.6} />
          </mesh>
        </group>
      )
    case 'pallet':
      return (
        <mesh position-y={0.08}>
          <boxGeometry args={[1.2, 0.16, 1]} />
          <meshStandardMaterial color="#8b6b45" roughness={0.9} />
        </mesh>
      )
  }
}

/* ----------------------------- The extraction door ----------------------------- */

function signTexture() {
  return createCanvasTexture(1024, 160, (ctx) => {
    ctx.fillStyle = '#06130e'
    ctx.fillRect(0, 0, 1024, 160)
    ctx.strokeStyle = '#3dffb4'
    ctx.lineWidth = 8
    ctx.strokeRect(8, 8, 1008, 144)
    ctx.shadowColor = '#3dffb4'
    ctx.shadowBlur = 26
    ctx.fillStyle = '#d8fff0'
    ctx.font = 'bold 96px "Arial Narrow", Arial, sans-serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText('EXTRACTION DOOR', 512, 86)
  })
}

function ExtractionDoor() {
  const sign = useMemo(signTexture, [])
  useEffect(() => () => sign.dispose(), [sign])
  // Neon and the sign ignore fog, so the door shines through it from the far end of the lane.
  const neon = <meshBasicMaterial color={NEON} toneMapped={false} fog={false} />
  return (
    <group position={[0, 0, DOOR_Z]}>
      <mesh position={[0, 1.5, 0]}>
        <boxGeometry args={[2.3, 3, 0.2]} />
        <meshStandardMaterial color="#20272f" metalness={0.65} roughness={0.4} />
      </mesh>
      <mesh position={[0, 2.3, 0.115]}>
        <planeGeometry args={[1.5, 0.45]} />
        <meshBasicMaterial color={NEON} toneMapped={false} fog={false} />
      </mesh>
      {/* Neon frame */}
      <mesh position={[0, 3.12, 0.1]}>
        <boxGeometry args={[2.9, 0.16, 0.2]} />
        {neon}
      </mesh>
      {[-1.4, 1.4].map((x) => (
        <mesh key={x} position={[x, 1.55, 0.1]}>
          <boxGeometry args={[0.16, 3.2, 0.2]} />
          {neon}
        </mesh>
      ))}
      <mesh position={[0, 4.35, 0.15]}>
        <planeGeometry args={[6.4, 1]} />
        <meshBasicMaterial map={sign} color={[1.5, 1.5, 1.5]} toneMapped={false} fog={false} />
      </mesh>
      <pointLight position={[0, 2.2, 1.2]} color="#3dffb4" intensity={55} distance={13} decay={2} />
    </group>
  )
}
