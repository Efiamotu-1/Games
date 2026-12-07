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
  const rows = placings(standings).map(({ player, placement, points }) => ({
    room_code: room.code,
    session: `${room.gameId}:${room.startedAt}`,
    game_id: room.gameId,
    player_id: player.id,
    player_key: player.deviceId ?? player.id,
    nickname: player.nickname,
    placement,
    players: standings.length,
    points,
  }))
  const { error } = await supabase.from('game_results').upsert(rows, { onConflict: 'room_code,session,player_id', ignoreDuplicates: true })
  if (error) console.warn('Could not record the result for the ranking:', error.message)
}

export interface RankedPlayer {
  key: string
  nickname: string
  points: number
  games: number
  wins: number
}

/** Totals one day's results. Most points first; wins break a tie. */
export function rankDay(rows: ResultRow[]): RankedPlayer[] {
  const byPlayer = new Map<string, RankedPlayer>()
  for (const row of [...rows].sort((a, b) => a.created_at.localeCompare(b.created_at))) {
    const entry = byPlayer.get(row.player_key) ?? { key: row.player_key, nickname: row.nickname, points: 0, games: 0, wins: 0 }
    entry.nickname = row.nickname
    entry.points += row.points
    entry.games += 1
    if (row.placement === 1) entry.wins += 1
    byPlayer.set(row.player_key, entry)
  }
  return [...byPlayer.values()].sort((a, b) => b.points - a.points || b.wins - a.wins || a.nickname.localeCompare(b.nickname))
}

/** Every result this room has recorded, kept up to date. */
export function useRoomResults(roomCode: string): ResultRow[] {
  const [rows, setRows] = useState<ResultRow[]>([])

  useEffect(() => {
    let cancelled = false
    function refresh() {
      supabase
        .from('game_results')
        .select('*')
        .eq('room_code', roomCode)
        .order('created_at', { ascending: false })
        .limit(1000)
        .then(({ data }) => {
          if (!cancelled && data) setRows(data as ResultRow[])
        })
    }
    refresh()
    const channel = supabase
      .channel(`results:${roomCode}`)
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
