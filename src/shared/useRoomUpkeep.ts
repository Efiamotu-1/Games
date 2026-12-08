import { useEffect, useRef } from 'react'
import { supabase } from './supabase'
import { leaveRoom, makeHost, returnRoomToLobby } from './roomApi'
import { upkeep } from './upkeep'
import type { Room } from './types'

/**
 * Keeps a room from getting stuck on people who closed the page without leaving it. Every device in the room says it
 * is here, and the ones that stay silent are eventually moved past.
 */
export function useRoomUpkeep(room: Room | null, selfId: string | null, joined: boolean): void {
  const latest = useRef(room)
  latest.current = room
  const code = room?.code

  useEffect(() => {
    if (!code || !selfId || !joined) return
    // When each player was first noticed to be missing.
    const missingSince = new Map<string, number>()
    let connected = false

    const channel = supabase.channel(`presence:${code}`, { config: { presence: { key: selfId } } })
    channel
      // The library wants a listener before subscribing, to switch presence on.
      .on('presence', { event: 'sync' }, () => {})
      .subscribe((status) => {
        connected = status === 'SUBSCRIBED'
        if (connected) void channel.track({})
      })

    const timer = window.setInterval(() => {
      const current = latest.current
      const here = channel.presenceState()
      // If this device has lost touch itself, it can't tell who else is missing.
      if (!current || !connected || !here[selfId]) return missingSince.clear()

      const now = Date.now()
      for (const p of current.players) {
        if (here[p.id]) missingSince.delete(p.id)
        else if (!missingSince.has(p.id)) missingSince.set(p.id, now)
      }
      // Anyone missing counts as away for at least a moment, so they are never mistaken for being here.
      const todo = upkeep(current, selfId, (p) => {
        const since = missingSince.get(p.id)
        return since === undefined ? 0 : Math.max(1, now - since)
      })
      if (todo.takeHost) makeHost(code, selfId).catch(() => {})
      if (todo.toLobby) returnRoomToLobby(code).catch(() => {})
      for (const id of todo.remove) leaveRoom(id).catch(() => {})
    }, 5000)

    return () => {
      window.clearInterval(timer)
      void supabase.removeChannel(channel)
    }
  }, [code, selfId, joined])
}
