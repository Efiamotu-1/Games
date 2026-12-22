import { useEffect, useState } from 'react'
import { supabase } from './supabase'
import type { Player, Room } from './types'

export interface Standing {
  player: Player
  /** Higher is better. Only used to order players; equal scores tie. */
  score: number
}

export interface ResultRow {
  session: string
  game_id: string
  day: string
  player_id: string
  player_key: string
  /** The browser it came from. Missing on results recorded before emails. */
  device_key?: string | null
  nickname: string
  placement: number
  players: number
  points: number
  created_at: string
}

/** 1 point for taking part, plus 1 for every player you beat. Tied players get the same. */
export function placings(standings: Standing[]): { player: Player; placement: number; points: number }[] {
  return standings.map(({ player, score }) => ({
    player,
    placement: 1 + standings.filter((other) => other.score > score).length,
    points: 1 + standings.filter((other) => other.score < score).length,
  }))
}

/** For games that only know the finishing order, first to last. */
export function inOrder(players: Player[]): Standing[] {
  return players.map((player, i) => ({ player, score: players.length - i }))
}

/**
 * Adds a finished game to the room's ranking. Safe to call from more than one device: the same game is only
 * recorded once. A game with a single player doesn't count.
 */
export async function recordGameResult(room: Room, standings: Standing[]): Promise<void> {
  if (standings.length < 2 || !room.startedAt) return
  const all = placings(standings).map(({ player, placement, points }) => ({
    room_code: room.code,
    session: `${room.gameId}:${room.startedAt}`,
    game_id: room.gameId,
    player_id: player.id,
    player_key: player.emailKey ?? player.deviceId ?? player.id,
    device_key: player.deviceId ?? player.id,
    nickname: player.nickname,
    placement,
    players: standings.length,
    points,
  }))
  // The same email playing twice in one game (two devices at once) only scores once, with its best finish.
  const rows = all.filter(
    (row) => !row.player_key.startsWith('e:') || row === all.filter((o) => o.player_key === row.player_key).sort((a, b) => b.points - a.points)[0],
  )
  const options = { onConflict: 'room_code,session,player_id', ignoreDuplicates: true }
  let { error } = await supabase.from('game_results').upsert(rows, options)
  // The device_key column is missing until schema_player_email.sql has been run.
  if (error?.message.includes('device_key')) {
    ;({ error } = await supabase.from('game_results').upsert(rows.map(({ device_key: _, ...row }) => row), options))
  }
  if (error) console.warn('Could not record the result for the ranking:', error.message)
}

export interface RankedPlayer {
  key: string
  nickname: string
  points: number
  games: number
  wins: number
}

/**
 * Moves points earned in a browser before its player added an email over to that email. If more than one email has
 * been used in the browser (a shared computer), there is no telling whose they were, so they stay where they are.
 * Pass every result of the room, so earlier days are moved too.
 */
export function followEmails(rows: ResultRow[]): ResultRow[] {
  const emails = new Map<string, Set<string>>()
  for (const row of rows) {
    if (!row.player_key.startsWith('e:') || !row.device_key) continue
    emails.set(row.device_key, (emails.get(row.device_key) ?? new Set()).add(row.player_key))
  }
  return rows.map((row) => {
    const used = emails.get(row.player_key)
    return used?.size === 1 ? { ...row, player_key: [...used][0] } : row
  })
}

/** Totals the results of a day, or of all time. Most points first; wins break a tie. */
export function rankResults(rows: ResultRow[]): RankedPlayer[] {
  // One result per person per game: if two of theirs ended up in the same game, the better one counts.
  const best = new Map<string, ResultRow>()
  for (const row of rows) {
    const id = `${row.session}|${row.player_key}`
    const other = best.get(id)
    if (!other || row.points > other.points) best.set(id, row)
  }
  const byPlayer = new Map<string, RankedPlayer>()
  for (const row of [...best.values()].sort((a, b) => a.created_at.localeCompare(b.created_at))) {
    const entry = byPlayer.get(row.player_key) ?? { key: row.player_key, nickname: row.nickname, points: 0, games: 0, wins: 0 }
    entry.nickname = row.nickname
    entry.points += row.points
    entry.games += 1
    if (row.placement === 1) entry.wins += 1
    byPlayer.set(row.player_key, entry)
  }
  return [...byPlayer.values()].sort((a, b) => b.points - a.points || b.wins - a.wins || a.nickname.localeCompare(b.nickname))
}

/** The server hands out at most this many rows at a time. */
const PAGE = 1000

/** All of a room's results, however many, so no earlier day ever drops off. */
async function fetchAllResults(roomCode: string): Promise<ResultRow[] | null> {
  const all: ResultRow[] = []
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await supabase
      .from('game_results')
      .select('*')
      .eq('room_code', roomCode)
      .order('created_at', { ascending: false })
      .order('id')
      .range(from, from + PAGE - 1)
    if (error || !data) return null
    all.push(...(data as ResultRow[]))
    if (data.length < PAGE) return all
  }
}

/** Every result this room has recorded, kept up to date. */
export function useRoomResults(roomCode: string): ResultRow[] {
  const [rows, setRows] = useState<ResultRow[]>([])

  useEffect(() => {
    let cancelled = false
    function refresh() {
      fetchAllResults(roomCode).then((data) => {
        if (!cancelled && data) setRows(data)
      })
    }
    refresh()
    const channel = supabase
      .channel(`results:${roomCode}:${Math.random().toString(36).slice(2)}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'game_results', filter: `room_code=eq.${roomCode}` }, refresh)
      // Look again once listening, so nothing written in between is missed.
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') refresh()
      })
    return () => {
      cancelled = true
      supabase.removeChannel(channel)
    }
  }, [roomCode])

  return rows
}
