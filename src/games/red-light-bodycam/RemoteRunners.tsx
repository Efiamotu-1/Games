import { memo, useEffect, useMemo, useRef, type MutableRefObject } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { createCanvasTexture } from '../../shared/three/textures'
import type { Player } from '../../shared/types'
import type { Peers } from './presence'

/** A peer silent for this long is gone: they left, or their tab froze. */
const STALE_MS = 4000
const CAUGHT_FLASH_MS = 1600

/** Everyone else in the room, drawn as a bodycam wearer: dark body, a glowing visor, a blinking REC light. */
export const RemoteRunners = memo(function RemoteRunners({
  players,
  peers,
}: {
  players: Player[]
  peers: MutableRefObject<Peers>
}) {
  return (
    <>
      {players.map((player) => (
        <Runner key={player.id} player={player} peers={peers} />
      ))}
    </>
  )
})

function nameTexture(name: string, color: string) {
  return createCanvasTexture(256, 64, (ctx) => {
    ctx.clearRect(0, 0, 256, 64)
    ctx.font = 'bold 30px ui-monospace, monospace'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.lineWidth = 6
    ctx.strokeStyle = 'rgba(0,0,0,0.85)'
    ctx.strokeText(name.slice(0, 14), 128, 34)
    ctx.fillStyle = color
    ctx.fillText(name.slice(0, 14), 128, 34)
  })
}

function Runner({ player, peers }: { player: Player; peers: MutableRefObject<Peers> }) {
  const group = useRef<THREE.Group>(null)
  const body = useRef<THREE.MeshStandardMaterial>(null)
  const visor = useRef<THREE.MeshBasicMaterial>(null)
  const rec = useRef<THREE.MeshBasicMaterial>(null)
  const smooth = useRef({ x: 0, z: 0, yaw: 0, seen: false, bob: 0 })
  const tag = useMemo(() => nameTexture(player.nickname, player.color), [player.nickname, player.color])
  useEffect(() => () => tag.dispose(), [tag])
  const colors = useMemo(
    () => ({
      own: new THREE.Color(player.color).multiplyScalar(3),
      red: new THREE.Color('#ff2a2a').multiplyScalar(3.5),
      green: new THREE.Color('#3dffb4').multiplyScalar(3),
      grey: new THREE.Color('#555a63'),
      dark: new THREE.Color('#171c24'),
      alarm: new THREE.Color('#5a0d0d'),
    }),
    [player.color],
  )

  useFrame(({ clock }, rawDelta) => {
    const g = group.current
    if (!g) return
    const delta = Math.min(rawDelta, 0.1)
    const snapshot = peers.current.get(player.id)
    const now = Date.now()
    if (!snapshot || now - snapshot.seenAt > STALE_MS) {
      g.visible = false
      smooth.current.seen = false
      return
    }
    const s = smooth.current
    if (!s.seen) {
      s.x = snapshot.x
      s.z = snapshot.z
      s.yaw = snapshot.yaw
      s.seen = true
    }
    // Ease towards the latest report, so runners glide between the few updates a second.
    const k = 1 - Math.exp(-14 * delta)
    const before = Math.hypot(snapshot.x - s.x, snapshot.z - s.z)
    s.x += (snapshot.x - s.x) * k
    s.z += (snapshot.z - s.z) * k
    let dYaw = snapshot.yaw - s.yaw
    if (dYaw > Math.PI) dYaw -= Math.PI * 2
    if (dYaw < -Math.PI) dYaw += Math.PI * 2
    s.yaw += dYaw * k
    s.bob += Math.min(before, 2) * 6 * delta * 6

    const out = snapshot.state === 'out'
    g.visible = true
    g.position.set(s.x, Math.abs(Math.sin(s.bob)) * 0.06, s.z)
    g.rotation.y = s.yaw
    g.rotation.x = out ? -1.2 : 0
    g.position.y += out ? 0.3 : 0

    const flashing = snapshot.state === 'caught' || now - snapshot.caughtAt < CAUGHT_FLASH_MS
    const strobe = flashing && Math.floor(clock.elapsedTime * 10) % 2 === 0
    if (body.current) body.current.emissive.copy(flashing ? colors.alarm : colors.dark).multiplyScalar(flashing ? (strobe ? 1 : 0.3) : 0)
    if (visor.current) {
      visor.current.color.copy(out ? colors.grey : flashing ? colors.red : snapshot.state === 'done' ? colors.green : colors.own)
    }
    if (rec.current) rec.current.color.set('#ff2a2a').multiplyScalar(Math.floor(clock.elapsedTime) % 2 === 0 ? 3 : 0.2)
  })

  return (
    <group ref={group} visible={false}>
      {/* Body and head */}
      <mesh position-y={0.82}>
        <capsuleGeometry args={[0.27, 0.9, 6, 14]} />
        <meshStandardMaterial ref={body} color="#1b212b" metalness={0.45} roughness={0.55} emissive="#000000" />
      </mesh>
      <mesh position-y={1.56}>
        <sphereGeometry args={[0.2, 14, 12]} />
        <meshStandardMaterial color="#1b212b" metalness={0.4} roughness={0.6} />
      </mesh>
      {/* The glowing visor, facing the way they run (-z in the runner's own frame). */}
      <mesh position={[0, 1.58, -0.17]}>
        <boxGeometry args={[0.34, 0.1, 0.1]} />
        <meshBasicMaterial ref={visor} color={colors.own} toneMapped={false} fog={false} />
      </mesh>
      {/* Bodycam on the chest */}
      <mesh position={[0, 1.15, -0.27]}>
        <boxGeometry args={[0.16, 0.1, 0.06]} />
        <meshStandardMaterial color="#0d1015" roughness={0.5} />
      </mesh>
      <mesh position={[0.05, 1.15, -0.305]}>
        <sphereGeometry args={[0.018, 8, 8]} />
        <meshBasicMaterial ref={rec} color="#ff2a2a" toneMapped={false} fog={false} />
      </mesh>
      <sprite position-y={2.12} scale={[1.7, 0.42, 1]}>
        <spriteMaterial map={tag} transparent depthWrite={false} fog={false} />
      </sprite>
    </group>
  )
}
