import { memo, useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { seededRandom } from '../../shared/random'
import { createCanvasTexture } from '../../shared/three/textures'
import { KeySpot } from './Light'
import type { SceneSpec } from './sceneSpec'

/** Where the key light stands: to the left of the action, so shadows fall to the right. */
const LIGHT_X = -3.6
const LIGHT_Z = -0.6

/** Disposes textures when a scene changes, so five rounds don't pile them up. */
function useTexture(make: () => THREE.CanvasTexture, deps: unknown[]) {
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const texture = useMemo(make, deps)
  useEffect(() => () => texture.dispose(), [texture])
  return texture
}

/** The environment for a scene's setting, lit by the scene's key colour. */
export const Setting = memo(function Setting({ scene }: { scene: SceneSpec }) {
  const { key, accent } = scene.palette
  return (
    <>
      {/* Fill so shapes read in the dark, tinted by the scene's own light. */}
      <pointLight position={[0, 3, -1.5]} color={key} intensity={9} distance={11} />
      <pointLight position={[3.4, 2.4, 0.2]} color={accent} intensity={6} distance={7} />
      {scene.setting === 'rooftop' && <Rooftop key={scene.id} scene={scene} />}
      {scene.setting === 'dock' && <Dock key={scene.id} scene={scene} />}
      {scene.setting === 'platform' && <Platform key={scene.id} scene={scene} />}
    </>
  )
})

/** Where the vehicle's lane sits, so each setting can paint or lay a lane there. */
export const LANE_Z = -4.8

/* ---------------------------------- Rooftop ---------------------------------- */

function slabTexture() {
  return createCanvasTexture(256, 256, (ctx) => {
    const random = seededRandom(11)
    ctx.fillStyle = '#4a4e53'
    ctx.fillRect(0, 0, 256, 256)
    for (let i = 0; i < 2600; i++) {
      const shade = 60 + Math.floor(random() * 70)
      ctx.fillStyle = `rgba(${shade},${shade},${shade + 4},0.5)`
      ctx.fillRect(random() * 256, random() * 256, 1.6, 1.6)
    }
    ctx.strokeStyle = 'rgba(0,0,0,0.35)'
    ctx.lineWidth = 2
    ctx.strokeRect(0, 0, 256, 256)
  })
}

function windowsTexture() {
  return createCanvasTexture(128, 256, (ctx) => {
    const random = seededRandom(5)
    ctx.fillStyle = '#0b0e13'
    ctx.fillRect(0, 0, 128, 256)
    for (let y = 8; y < 250; y += 12)
      for (let x = 6; x < 124; x += 11) {
        if (random() < 0.34) {
          ctx.fillStyle = random() < 0.5 ? '#ffd9a0' : '#cfe3ff'
          ctx.globalAlpha = 0.45 + random() * 0.5
          ctx.fillRect(x, y, 6, 7)
        }
      }
    ctx.globalAlpha = 1
  })
}

function Rooftop({ scene }: { scene: SceneSpec }) {
  const slab = useTexture(() => {
    const t = slabTexture()
    t.wrapS = t.wrapT = THREE.RepeatWrapping
    t.repeat.set(10, 7)
    return t
  }, [])
  const windows = useTexture(windowsTexture, [])
  const buildings = useMemo(() => {
    const random = seededRandom(23)
    return Array.from({ length: 22 }, (_, i) => ({
      x: -34 + i * 3.1 + random() * 1.2,
      z: -22 - random() * 12,
      w: 2.4 + random() * 2.6,
      h: 7 + random() * 24,
    }))
  }, [])
  const { key } = scene.palette
  return (
    <group>
      {/* The deck, with a painted lane where the vehicle will drive */}
      <mesh rotation-x={-Math.PI / 2} position={[0, 0, -8]} receiveShadow>
        <planeGeometry args={[60, 36]} />
        <meshStandardMaterial map={slab} roughness={0.92} metalness={0.05} />
      </mesh>
      {[LANE_Z + 1.6, LANE_Z - 1.6].map((z) => (
        <mesh key={z} position={[0, 0.006, z]} rotation-x={-Math.PI / 2}>
          <planeGeometry args={[60, 0.12]} />
          <meshBasicMaterial color="#d8c45a" transparent opacity={0.4} />
        </mesh>
      ))}
      {/* Parapet round the edge, and the glowing city beyond it */}
      <mesh position={[0, 0.45, -11.4]} castShadow receiveShadow>
        <boxGeometry args={[60, 0.9, 0.7]} />
        <meshStandardMaterial color="#3a3e44" roughness={0.9} />
      </mesh>
      {buildings.map((b, i) => (
        <mesh key={i} position={[b.x, b.h / 2 - 3, b.z]}>
          <boxGeometry args={[b.w, b.h, b.w]} />
          <meshBasicMaterial map={windows} color="#cfd6e4" />
        </mesh>
      ))}
      {/* Roof clutter: air-handling units, a water tank and a stair hut */}
      {[-9, 8.5].map((x, i) => (
        <group key={x} position={[x, 0, -9.4 - i * 0.4]}>
          <mesh position-y={0.8} castShadow>
            <boxGeometry args={[3, 1.6, 1.6]} />
            <meshStandardMaterial color="#6a7078" metalness={0.5} roughness={0.55} />
          </mesh>
          <mesh position={[0, 1.65, 0.3]} rotation-x={-Math.PI / 2}>
            <cylinderGeometry args={[0.55, 0.55, 0.1, 20]} />
            <meshStandardMaterial color="#2a2e33" />
          </mesh>
        </group>
      ))}
      <group position={[11.5, 0, -5]}>
        {[-0.7, 0.7].map((x) => (
          <mesh key={x} position={[x, 1.2, 0]}>
            <cylinderGeometry args={[0.07, 0.07, 2.4, 8]} />
            <meshStandardMaterial color="#44484e" />
          </mesh>
        ))}
        <mesh position-y={3.1} castShadow>
          <cylinderGeometry args={[1.3, 1.3, 1.6, 24]} />
          <meshStandardMaterial color="#5b4b3c" roughness={0.8} />
        </mesh>
      </group>
      <mesh position={[-12, 1.5, -6]} castShadow>
        <boxGeometry args={[3.2, 3, 3]} />
        <meshStandardMaterial color="#3d4147" roughness={0.9} />
      </mesh>
      <mesh position={[-10.38, 1.1, -5.6]}>
        <planeGeometry args={[0.1, 2]} />
        <meshBasicMaterial color={scene.palette.accent} toneMapped={false} />
      </mesh>
      {/* The key light: a worksite floodlight on a tripod */}
      {[0, 1, 2].map((i) => {
        const angle = (i / 3) * Math.PI * 2
        return (
          <mesh key={i} position={[LIGHT_X + Math.cos(angle) * 0.35, 0.9, LIGHT_Z + Math.sin(angle) * 0.35]} rotation={[Math.sin(angle) * 0.2, 0, -Math.cos(angle) * 0.2]} castShadow>
            <cylinderGeometry args={[0.025, 0.03, 1.9, 6]} />
            <meshStandardMaterial color="#cfa51f" metalness={0.5} roughness={0.5} />
          </mesh>
        )
      })}
      <mesh position={[LIGHT_X, 1.95, LIGHT_Z]} castShadow>
        <cylinderGeometry args={[0.03, 0.03, 1.8, 8]} />
        <meshStandardMaterial color="#cfa51f" metalness={0.5} roughness={0.5} />
      </mesh>
      <mesh position={[LIGHT_X + 0.12, 2.95, LIGHT_Z]} rotation-z={-0.55} castShadow>
        <boxGeometry args={[0.8, 0.5, 0.2]} />
        <meshStandardMaterial color="#1f242a" metalness={0.7} roughness={0.45} />
      </mesh>
      <mesh position={[LIGHT_X + 0.38, 2.82, LIGHT_Z]} rotation-z={-0.55}>
        <boxGeometry args={[0.03, 0.44, 0.17]} />
        <meshBasicMaterial color={new THREE.Color(key).multiplyScalar(6)} toneMapped={false} fog={false} />
      </mesh>
      <KeySpot source={[LIGHT_X + 0.5, 2.8, LIGHT_Z]} color={key} intensity={150} />
    </group>
  )
}

/* ------------------------------------ Dock ------------------------------------ */

function planksTexture() {
  return createCanvasTexture(256, 256, (ctx) => {
    const random = seededRandom(3)
    for (let y = 0; y < 256; y += 32) {
      const shade = 62 + Math.floor(random() * 22)
      ctx.fillStyle = `rgb(${shade + 14},${shade},${shade - 14})`
      ctx.fillRect(0, y, 256, 31)
      ctx.fillStyle = 'rgba(0,0,0,0.45)'
      ctx.fillRect(0, y + 31, 256, 1)
      for (let k = 0; k < 4; k++) ctx.fillRect(random() * 256, y + 4 + random() * 22, 22 + random() * 40, 1)
    }
  })
}

function ribbedTexture() {
  return createCanvasTexture(128, 128, (ctx) => {
    ctx.fillStyle = '#9a9a9a'
    ctx.fillRect(0, 0, 128, 128)
    for (let x = 0; x < 128; x += 8) {
      ctx.fillStyle = 'rgba(0,0,0,0.28)'
      ctx.fillRect(x, 0, 3, 128)
    }
  })
}

const CONTAINER_COLORS = ['#8f3b2f', '#2f5d8f', '#a8741e', '#3e6e4f', '#6a4d8f']

function Dock({ scene }: { scene: SceneSpec }) {
  const ribs = useTexture(ribbedTexture, [])
  const planks = useTexture(() => {
    const t = planksTexture()
    t.wrapS = t.wrapT = THREE.RepeatWrapping
    t.repeat.set(12, 3)
    return t
  }, [])
  const stacks = useMemo(() => {
    const random = seededRandom(41)
    return [-14, -10.5, -7, 7.5, 11, 14.5].flatMap((x, i) =>
      Array.from({ length: 1 + (i % 2 ? 2 : 1) }, (_, level) => ({
        x,
        y: 1.3 + level * 2.6,
        z: -8 - random() * 1.2,
        color: CONTAINER_COLORS[Math.floor(random() * CONTAINER_COLORS.length)],
      })),
    )
  }, [])
  const shore = useMemo(() => {
    const random = seededRandom(7)
    return Array.from({ length: 16 }, () => ({ x: -26 + random() * 52, y: 0.6 + random() * 3, z: -36 - random() * 6 }))
  }, [])
  const { key, accent } = scene.palette
  return (
    <group>
      {/* The quay: worn planks and concrete, running out to the edge */}
      <mesh rotation-x={-Math.PI / 2} position={[0, 0, -2]} receiveShadow>
        <planeGeometry args={[60, 16]} />
        <meshStandardMaterial map={planks} roughness={0.85} />
      </mesh>
      {/* Quay edge and the black water beyond it */}
      <mesh position={[0, 0.12, -9.7]} receiveShadow>
        <boxGeometry args={[60, 0.24, 0.5]} />
        <meshStandardMaterial color="#555a60" roughness={0.9} />
      </mesh>
      <mesh rotation-x={-Math.PI / 2} position={[0, -0.5, -30]}>
        <planeGeometry args={[90, 40]} />
        <meshStandardMaterial color="#071521" metalness={0.85} roughness={0.22} />
      </mesh>
      {shore.map((l, i) => (
        <group key={i}>
          <mesh position={[l.x, l.y, l.z]}>
            <boxGeometry args={[0.4, 0.4, 0.2]} />
            <meshBasicMaterial color={new THREE.Color(i % 3 ? key : accent).multiplyScalar(2.2)} toneMapped={false} />
          </mesh>
          {/* Its reflection, smeared across the water */}
          <mesh position={[l.x, -0.45, l.z + 3]} rotation-x={-Math.PI / 2}>
            <planeGeometry args={[0.35, 5]} />
            <meshBasicMaterial color={i % 3 ? key : accent} transparent opacity={0.16} blending={THREE.AdditiveBlending} depthWrite={false} />
          </mesh>
        </group>
      ))}
      {/* Mooring bollards along the edge */}
      {Array.from({ length: 9 }, (_, i) => -12 + i * 3).map((x) => (
        <mesh key={x} position={[x, 0.3, -9.2]} castShadow>
          <cylinderGeometry args={[0.16, 0.22, 0.6, 12]} />
          <meshStandardMaterial color="#2c3036" metalness={0.7} roughness={0.5} />
        </mesh>
      ))}
      {/* Stacked containers */}
      {stacks.map((c, i) => (
        <mesh key={i} position={[c.x, c.y, c.z]} castShadow receiveShadow>
          <boxGeometry args={[3, 2.6, 5.4]} />
          <meshStandardMaterial map={ribs} color={c.color} roughness={0.7} metalness={0.3} />
        </mesh>
      ))}
      {/* A crane at the far end, with a blinking warning light */}
      <group position={[19, 0, -12]}>
        {[-1, 1].map((s) => (
          <mesh key={s} position={[s * 1.4, 7, 0]} castShadow>
            <boxGeometry args={[0.35, 14, 0.35]} />
            <meshStandardMaterial color="#2a2f35" metalness={0.6} roughness={0.55} />
          </mesh>
        ))}
        <mesh position={[-5, 14.2, 0]} castShadow>
          <boxGeometry args={[18, 0.6, 0.6]} />
          <meshStandardMaterial color="#2a2f35" metalness={0.6} roughness={0.55} />
        </mesh>
        <mesh position={[-13.8, 14.2, 0]}>
          <sphereGeometry args={[0.28, 10, 10]} />
          <meshBasicMaterial color={new THREE.Color('#ff3b2f').multiplyScalar(4)} toneMapped={false} fog={false} />
        </mesh>
      </group>
      {/* The key light: a cage lamp hanging from a gantry beam */}
      {[-5.6, 3.4].map((x) => (
        <mesh key={x} position={[x, 2.6, -2.2]} castShadow>
          <boxGeometry args={[0.22, 5.2, 0.22]} />
          <meshStandardMaterial color="#2b3037" metalness={0.7} roughness={0.5} />
        </mesh>
      ))}
      <mesh position={[-1.1, 5.1, -2.2]} castShadow>
        <boxGeometry args={[9.4, 0.26, 0.26]} />
        <meshStandardMaterial color="#2b3037" metalness={0.7} roughness={0.5} />
      </mesh>
      <mesh position={[LIGHT_X, 4.55, LIGHT_Z - 0.4]}>
        <cylinderGeometry args={[0.012, 0.012, 1.1, 6]} />
        <meshStandardMaterial color="#111" />
      </mesh>
      <mesh position={[LIGHT_X, 3.85, LIGHT_Z - 0.4]}>
        <sphereGeometry args={[0.2, 14, 12]} />
        <meshBasicMaterial color={new THREE.Color(key).multiplyScalar(6)} toneMapped={false} fog={false} />
      </mesh>
      <mesh position={[LIGHT_X, 3.85, LIGHT_Z - 0.4]}>
        <sphereGeometry args={[0.27, 10, 8]} />
        <meshBasicMaterial color="#1b1e22" wireframe />
      </mesh>
      <KeySpot source={[LIGHT_X, 3.8, LIGHT_Z - 0.4]} color={key} intensity={240} />
    </group>
  )
}

/* ---------------------------------- Platform ---------------------------------- */

const EDGE_Z = -2.9
const TRACK_Y = -0.95

function tilesTexture() {
  return createCanvasTexture(256, 256, (ctx) => {
    ctx.fillStyle = '#9ea3a8'
    ctx.fillRect(0, 0, 256, 256)
    ctx.strokeStyle = '#6f7479'
    ctx.lineWidth = 3
    for (let i = 0; i <= 256; i += 64) {
      ctx.beginPath()
      ctx.moveTo(i, 0)
      ctx.lineTo(i, 256)
      ctx.moveTo(0, i)
      ctx.lineTo(256, i)
      ctx.stroke()
    }
  })
}

function sleepersTexture() {
  return createCanvasTexture(64, 128, (ctx) => {
    ctx.fillStyle = '#23201d'
    ctx.fillRect(0, 0, 64, 128)
    ctx.fillStyle = '#3b332b'
    for (let y = 6; y < 128; y += 32) ctx.fillRect(0, y, 64, 12)
  })
}

function stationSign(name: string, accent: string) {
  return createCanvasTexture(512, 96, (ctx) => {
    ctx.fillStyle = '#0a1018'
    ctx.fillRect(0, 0, 512, 96)
    ctx.fillStyle = accent
    ctx.fillRect(0, 0, 512, 8)
    ctx.fillRect(0, 88, 512, 8)
    ctx.fillStyle = '#f2f4f7'
    ctx.font = 'bold 54px "Arial Narrow", Arial, sans-serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(name, 256, 50, 480)
  })
}

function Platform({ scene }: { scene: SceneSpec }) {
  const tiles = useTexture(() => {
    const t = tilesTexture()
    t.wrapS = t.wrapT = THREE.RepeatWrapping
    t.repeat.set(14, 3)
    return t
  }, [])
  const sleepers = useTexture(() => {
    const t = sleepersTexture()
    t.wrapS = t.wrapT = THREE.RepeatWrapping
    t.repeat.set(1, 18)
    return t
  }, [])
  const strips = useMemo(() => Array.from({ length: 7 }, (_, i) => -12 + i * 4), [])
  const { key, accent } = scene.palette
  const fixture = new THREE.Color(key).multiplyScalar(4)
  const name = scene.title.split(',')[0].toUpperCase().slice(0, 22)
  const sign = useTexture(() => stationSign(name, accent), [name, accent])
  return (
    <group>
      {/* Platform floor with the yellow safety strip, and the track bed below it */}
      <mesh rotation-x={-Math.PI / 2} position={[0, 0, (6 + EDGE_Z) / 2]} receiveShadow>
        <planeGeometry args={[60, 6 - EDGE_Z]} />
        <meshStandardMaterial map={tiles} roughness={0.45} metalness={0.1} />
      </mesh>
      <mesh rotation-x={-Math.PI / 2} position={[0, 0.006, EDGE_Z + 0.25]}>
        <planeGeometry args={[60, 0.5]} />
        <meshBasicMaterial color="#e8c32a" />
      </mesh>
      <mesh position={[0, -0.47, EDGE_Z - 0.04]}>
        <boxGeometry args={[60, 0.94, 0.08]} />
        <meshStandardMaterial color="#6a6f74" roughness={0.8} />
      </mesh>
      <mesh rotation-x={-Math.PI / 2} position={[0, TRACK_Y, -6.4]}>
        <planeGeometry args={[60, 7]} />
        <meshStandardMaterial map={sleepers} roughness={0.95} />
      </mesh>
      {[LANE_Z + 0.72, LANE_Z - 0.72].map((z) => (
        <mesh key={z} position={[0, TRACK_Y + 0.08, z]}>
          <boxGeometry args={[60, 0.12, 0.1]} />
          <meshStandardMaterial color="#8a9096" metalness={0.9} roughness={0.3} />
        </mesh>
      ))}
      {/* Tiled back wall, closed ends, ceiling and the strip lights on it */}
      <mesh position={[0, 3, -9.6]} receiveShadow>
        <boxGeometry args={[60, 6, 0.6]} />
        <meshStandardMaterial map={tiles} color="#b9c0c6" roughness={0.5} />
      </mesh>
      {[-1, 1].map((s) => (
        <mesh key={s} position={[s * 17, 2.5, -4]}>
          <boxGeometry args={[0.8, 5, 13]} />
          <meshStandardMaterial color="#14161a" roughness={1} />
        </mesh>
      ))}
      <mesh position={[0, 4.7, -2]}>
        <boxGeometry args={[60, 0.4, 16]} />
        <meshStandardMaterial color="#1c1f24" roughness={0.9} />
      </mesh>
      {strips.map((x) => (
        <mesh key={x} position={[x, 4.46, -1]}>
          <boxGeometry args={[2.4, 0.08, 0.35]} />
          <meshBasicMaterial color={fixture} toneMapped={false} />
        </mesh>
      ))}
      {/* Station sign: the first part of the location's name */}
      <mesh position={[-5.5, 3.1, -9.25]}>
        <planeGeometry args={[4.4, 0.8]} />
        <meshBasicMaterial map={sign} toneMapped={false} />
      </mesh>
      {/* Pillars on the platform */}
      {[-8, 8].map((x) => (
        <mesh key={x} position={[x, 2.3, -1.6]} castShadow>
          <boxGeometry args={[0.55, 4.6, 0.55]} />
          <meshStandardMaterial color="#8a9096" roughness={0.6} metalness={0.3} />
        </mesh>
      ))}
      <KeySpot source={[-3.4, 4.3, -0.2]} color={key} intensity={300} angle={0.9} />
    </group>
  )
}
