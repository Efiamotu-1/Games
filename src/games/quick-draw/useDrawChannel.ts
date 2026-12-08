import { useCallback, useEffect, useRef, useState } from 'react'
import { supabase } from '../../shared/supabase'

/** One pen line. Points are x, y pairs on the canvas's own 800 × 600 grid. */
export interface Stroke {
  id: string
  color: string
  size: number
  points: number[]
}

export interface Guess {
  id: string
  playerId: string
  /** Empty for a correct guess, so the word isn't shown to the others. */
  text: string
  correct: boolean
}

type Message =
  | { type: 'line'; key: string; stroke: Stroke; at: number }
  | { type: 'board'; key: string; strokes: Stroke[] }
  | { type: 'ask'; key: string }
  | { type: 'guess'; key: string; guess: Guess }

/** Points are collected and sent this often. Realtime allows about 10 messages a second per player. */
const SEND_EVERY_MS = 120

const storageKey = (roomCode: string, key: string) => `quickdraw:${roomCode}:${key}`

function savedBoard(roomCode: string, key: string): Stroke[] {
  try {
    return JSON.parse(sessionStorage.getItem(storageKey(roomCode, key)) ?? '[]') as Stroke[]
  } catch {
    return []
  }
}

/**
 * Shares the drawing and the guesses over a Realtime broadcast channel. Nothing is written to the database. The
 * artist holds the true drawing: anyone who arrives late or reconnects asks for it.
 */
export function useDrawChannel(roomCode: string, turnKey: string, isArtist: boolean) {
  const [boards, setBoards] = useState<Record<string, Stroke[]>>({})
  const [feeds, setFeeds] = useState<Record<string, Guess[]>>({})
  const channelRef = useRef<ReturnType<typeof supabase.channel> | null>(null)
  const ready = useRef(false)
  // The artist's copy, kept outside React so it is current the instant the pen moves.
  const mine = useRef<{ key: string; strokes: Stroke[]; sent: Map<string, number> }>({ key: '', strokes: [], sent: new Map() })
  const live = useRef({ turnKey, isArtist })
  useEffect(() => {
    live.current = { turnKey, isArtist }
  })

  const send = useCallback((message: Message) => {
    if (ready.current) void channelRef.current?.send({ type: 'broadcast', event: 'qd', payload: message })
  }, [])

  const own = useCallback(() => {
    const key = live.current.turnKey
    if (mine.current.key !== key) mine.current = { key, strokes: savedBoard(roomCode, key), sent: new Map() }
    return mine.current
  }, [roomCode])

  useEffect(() => {
    const channel = supabase.channel(`quickdraw:${roomCode}`, { config: { broadcast: { self: false } } })
    channelRef.current = channel
    channel.on('broadcast', { event: 'qd' }, ({ payload }) => {
      const m = payload as Message
      if (m.type === 'line') {
        setBoards((all) => {
          const strokes = all[m.key] ?? []
          const old = strokes.find((s) => s.id === m.stroke.id)
          const next = { ...m.stroke, points: [...(old?.points.slice(0, m.at) ?? []), ...m.stroke.points] }
          return { ...all, [m.key]: old ? strokes.map((s) => (s === old ? next : s)) : [...strokes, next] }
        })
      } else if (m.type === 'board') {
        setBoards((all) => ({ ...all, [m.key]: m.strokes }))
      } else if (m.type === 'guess') {
        setFeeds((all) => ({ ...all, [m.key]: [...(all[m.key] ?? []), m.guess] }))
      } else if (m.type === 'ask' && live.current.isArtist && m.key === live.current.turnKey) {
        send({ type: 'board', key: m.key, strokes: own().strokes })
      }
    })
    channel.subscribe((status) => {
      ready.current = status === 'SUBSCRIBED'
      if (ready.current && !live.current.isArtist) send({ type: 'ask', key: live.current.turnKey })
    })
    return () => {
      ready.current = false
      channelRef.current = null
      void supabase.removeChannel(channel)
    }
  }, [roomCode, send, own])

  // The artist's strokes go out in small batches.
  const flush = useCallback(() => {
    const board = mine.current
    if (!ready.current) return
    for (const stroke of board.strokes) {
      const at = board.sent.get(stroke.id) ?? 0
      if (stroke.points.length <= at) continue
      board.sent.set(stroke.id, stroke.points.length)
      send({ type: 'line', key: board.key, stroke: { ...stroke, points: stroke.points.slice(at) }, at })
    }
  }, [send])

  useEffect(() => {
    if (!isArtist) return
    const board = own()
    setBoards((all) => ({ ...all, [board.key]: board.strokes }))
    const id = window.setInterval(flush, SEND_EVERY_MS)
    return () => window.clearInterval(id)
  }, [isArtist, turnKey, own, flush])

  const keep = useCallback(
    (strokes: Stroke[]) => {
      const board = own()
      board.strokes = strokes
      setBoards((all) => ({ ...all, [board.key]: strokes }))
      try {
        sessionStorage.setItem(storageKey(roomCode, board.key), JSON.stringify(strokes))
      } catch {
        // Storage full or blocked: only a reload would miss it.
      }
    },
    [own, roomCode],
  )

  const startStroke = useCallback((stroke: Stroke) => keep([...own().strokes, stroke]), [keep, own])

  const extendStroke = useCallback(
    (x: number, y: number) => {
      const strokes = own().strokes
      const last = strokes[strokes.length - 1]
      if (last) keep([...strokes.slice(0, -1), { ...last, points: [...last.points, x, y] }])
    },
    [keep, own],
  )

  /** Undo and clear replace the whole drawing for everyone. */
  const replaceBoard = useCallback(
    (change: (strokes: Stroke[]) => Stroke[]) => {
      flush()
      keep(change(own().strokes))
      send({ type: 'board', key: mine.current.key, strokes: mine.current.strokes })
    },
    [flush, keep, own, send],
  )

  const sendGuess = useCallback(
    (guess: Guess) => {
      const key = live.current.turnKey
      setFeeds((all) => ({ ...all, [key]: [...(all[key] ?? []), guess] }))
      send({ type: 'guess', key, guess })
    },
    [send],
  )

  return {
    strokes: boards[turnKey] ?? [],
    guesses: feeds[turnKey] ?? [],
    startStroke,
    extendStroke,
    replaceBoard,
    sendGuess,
  }
}
