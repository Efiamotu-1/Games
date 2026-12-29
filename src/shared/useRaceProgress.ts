import { useEffect, useState } from 'react'
import { supabase } from './supabase'
import type { RaceProgress } from './types'

interface RaceProgressRow {
  player_id: string
  chars_typed: number
  wpm: number
  accuracy: number
  finished: boolean
  finished_at: string | null
  result: RaceProgress['result']
}

function fromRow(row: RaceProgressRow): RaceProgress {
  return {
    playerId: row.player_id,
    charsTyped: row.chars_typed,
    wpm: row.wpm,
    accuracy: row.accuracy,
    finished: row.finished,
    finishedAt: row.finished_at ? new Date(row.finished_at).getTime() : null,
    result: row.result,
  }
}

export function useRaceProgress(roomCode: string | null): RaceProgress[] {
  const [progress, setProgress] = useState<RaceProgress[]>([])

  useEffect(() => {
    if (!roomCode) {
      setProgress([])
      return
    }

    const code = roomCode
    let cancelled = false

    function refresh() {
      supabase
        .from('race_progress')
        .select('*')
        .eq('room_code', code)
        .then(({ data }) => {
          if (!cancelled && data) setProgress((data as RaceProgressRow[]).map(fromRow))
        })
    }

    refresh()

    const channel = supabase
      .channel(`race:${code}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'race_progress', filter: `room_code=eq.${code}` },
        (payload) => {
          // Apply the changed row directly. Re-reading the whole room on every change meant every player's
          // keystroke update made every other player run a query: with 18 players that is over a thousand a second.
          const row = payload.new as Partial<RaceProgressRow>
          if ((payload.eventType === 'INSERT' || payload.eventType === 'UPDATE') && row.player_id) {
            const next = fromRow(row as RaceProgressRow)
            setProgress((all) => (all.some((p) => p.playerId === next.playerId) ? all.map((p) => (p.playerId === next.playerId ? next : p)) : [...all, next]))
          } else {
            refresh()
          }
        },
      )
      .subscribe()
    // A slow re-read in case a change was missed.
    const backstop = window.setInterval(refresh, 10000)

    return () => {
      cancelled = true
      window.clearInterval(backstop)
      supabase.removeChannel(channel)
    }
  }, [roomCode])

  return progress
}
