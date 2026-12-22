import { useCallback, useEffect, useState } from 'react'
import { supabase } from './supabase'

/** How many games each player can vote for. */
export const VOTES_PER_PLAYER = 3
/** How many games a Special Edition offers when it runs until the host ends it. */
export const OPEN_ENDED_GAMES = 10

export interface Vote {
  player_id: string
  game_id: string
}

/** How many games the edition offers: as many as it lasts, or 10 if it has no limit. */
export const slotsFor = (maxGames: number) => (maxGames > 0 ? maxGames : OPEN_ENDED_GAMES)

/** Everyone's votes for this edition, refreshed every few seconds. `refresh` looks again straight away. */
export function useEditionVotes(editionId: string | null): { votes: Vote[]; refresh: () => void } {
  const [votes, setVotes] = useState<Vote[]>([])
  const [tick, setTick] = useState(0)
  const refresh = useCallback(() => setTick((n) => n + 1), [])

  useEffect(() => {
    if (!editionId) return setVotes([])
    let cancelled = false
    function load() {
      supabase
        .from('edition_votes')
        .select('player_id, game_id')
        .eq('edition_id', editionId)
        .then(({ data }) => {
          if (!cancelled && data) setVotes(data as Vote[])
        })
    }
    load()
    const timer = window.setInterval(load, 3000)
    return () => {
      cancelled = true
      window.clearInterval(timer)
    }
  }, [editionId, tick])

  return { votes, refresh }
}

/** Saves a player's whole list of votes (up to 3 games). */
export async function castVotes(editionId: string, playerId: string, games: string[]): Promise<void> {
  const { data, error } = await supabase.functions.invoke('edition-vote', { body: { editionId, playerId, games } })
  const reason = (data as { error?: string } | null)?.error
  if (reason) throw new Error(reason)
  if (error) throw new Error('Could not save your votes. Check your connection and try again.')
}

export interface Ranked {
  id: string
  votes: number
}

export interface Cut {
  /** Every offered game, most votes first (ties in the order given). */
  ranked: Ranked[]
  /** Safely in: more votes than the cutoff. */
  sure: Ranked[]
  /** Tied at the cutoff, and not all of them fit. The host decides between them. */
  tied: Ranked[]
  /** How many of the tied games get in. */
  openSlots: number
}

/**
 * The ranking and the cutoff. Only votes from players still in the room, for games on offer, count; each player counts
 * once per game. `offered` is in the order ties are shown in.
 */
export function cutAt(votes: Vote[], playerIds: string[], offered: string[], slots: number): Cut {
  const present = new Set(playerIds)
  const onOffer = new Set(offered)
  const seen = new Set<string>()
  const counts = new Map(offered.map((id) => [id, 0]))
  for (const v of votes) {
    const key = `${v.player_id}|${v.game_id}`
    if (!present.has(v.player_id) || !onOffer.has(v.game_id) || seen.has(key)) continue
    seen.add(key)
    counts.set(v.game_id, (counts.get(v.game_id) ?? 0) + 1)
  }
  const ranked = offered.map((id) => ({ id, votes: counts.get(id) ?? 0 })).sort((a, b) => b.votes - a.votes)
  const take = Math.min(slots, ranked.length)
  if (take === 0) return { ranked, sure: [], tied: [], openSlots: 0 }
  const cutoff = ranked[take - 1].votes
  const sure = ranked.filter((r) => r.votes > cutoff)
  const atCutoff = ranked.filter((r) => r.votes === cutoff)
  const openSlots = take - sure.length
  // If they all fit, there is nothing to decide.
  return atCutoff.length <= openSlots ? { ranked, sure: [...sure, ...atCutoff], tied: [], openSlots: 0 } : { ranked, sure, tied: atCutoff, openSlots }
}

/** A repeatable shuffle: the same edition always starts from the same tie-break, which the host can then change. */
export function defaultPicks(tied: Ranked[], openSlots: number, seed: string): string[] {
  const hash = (text: string) => {
    let h = 2166136261
    for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619)
    return h >>> 0
  }
  return [...tied]
    .sort((a, b) => hash(seed + a.id) - hash(seed + b.id))
    .slice(0, openSlots)
    .map((r) => r.id)
}

/** The final list, best first: the safe games, then the host's picks among the tied ones. */
export function finalGames(cut: Cut, picks: string[]): string[] {
  const chosen = new Set(picks)
  return [...cut.sure, ...cut.tied.filter((r) => chosen.has(r.id))].map((r) => r.id)
}
