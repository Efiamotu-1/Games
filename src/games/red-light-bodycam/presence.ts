import { useCallback, useEffect, useRef, type MutableRefObject } from 'react'
import { supabase } from '../../shared/supabase'
import type { Track } from './track'

/** What other players need to draw you. */
export type PeerState = 'run' | 'caught' | 'done' | 'out'

export interface PeerSnapshot {
  x: number
  z: number
  yaw: number
  state: PeerState
  lives: number
  /** When this device last heard from them. */
  seenAt: number
  /** When this device last saw them get caught, for the red flash. */
  caughtAt: number
}

export type Peers = Map<string, PeerSnapshot>

interface Packet {
  id: string
  x: number
  z: number
  yaw: number
  st: PeerState
  lives: number
}

/** Positions go out this often. Realtime allows about 10 messages a second per player. */
const SEND_EVERY_MS = 150

/**
 * Shares live positions with everyone in the room over a Realtime broadcast channel. Nothing is written to
 * the database: positions are only worth having for a moment, and ten writes a second per player would swamp it.
 * `local` is read at each send, so it never goes stale. Call `announce` after something important (a catch) to
 * send straight away instead of waiting for the next tick.
 */
export function useLanePresence({
  roomCode,
  selfId,
  track,
  local,
  onPeerCaught,
}: {
  roomCode: string
  selfId: string
  track: MutableRefObject<Track>
  local: () => { state: PeerState; lives: number }
  onPeerCaught?: (id: string) => void
}): { peers: MutableRefObject<Peers>; announce: () => void } {
  const peers = useRef<Peers>(new Map())
  const sender = useRef<() => void>(() => {})
  const live = useRef({ local, onPeerCaught })
  useEffect(() => {
    live.current = { local, onPeerCaught }
  })

  useEffect(() => {
    const channel = supabase.channel(`redlight:${roomCode}`, { config: { broadcast: { self: false } } })
    let subscribed = false

    channel.on('broadcast', { event: 'pos' }, ({ payload }) => {
      const p = payload as Packet
      if (!p || p.id === selfId || typeof p.x !== 'number' || typeof p.z !== 'number') return
      const now = Date.now()
      const before = peers.current.get(p.id)
      const justCaught = p.st === 'caught' && before?.state !== 'caught'
      peers.current.set(p.id, {
        x: p.x,
        z: p.z,
        yaw: p.yaw,
        state: p.st,
        lives: p.lives,
        seenAt: now,
        caughtAt: justCaught ? now : (before?.caughtAt ?? 0),
      })
      if (justCaught) live.current.onPeerCaught?.(p.id)
    })

    const send = () => {
      if (!subscribed) return
      const { state, lives } = live.current.local()
      const t = track.current
      const packet: Packet = { id: selfId, x: t.x, z: t.z, yaw: t.yaw, st: state, lives }
      void channel.send({ type: 'broadcast', event: 'pos', payload: packet })
    }
    sender.current = send

    channel.subscribe((status) => {
      subscribed = status === 'SUBSCRIBED'
      if (subscribed) send()
    })
    const id = window.setInterval(send, SEND_EVERY_MS)
    const map = peers.current
    return () => {
      window.clearInterval(id)
      sender.current = () => {}
      map.clear()
      void supabase.removeChannel(channel)
    }
  }, [roomCode, selfId, track])

  const announce = useCallback(() => sender.current(), [])
  return { peers, announce }
}
