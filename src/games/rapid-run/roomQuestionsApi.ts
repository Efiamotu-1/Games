import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../../shared/supabase'
import { FULL_SET_SECONDS, toRapidMode } from './types'
import type { ExtraQuestion } from './questions'

/**
 * The bank of questions used only by multiplayer rooms (table room_questions, grown by generate-room-trivia).
 * The host draws a set for the game and pins just their ids in the room, so every player loads the same ones.
 */

interface Row {
  id: string
  category: string
  difficulty: 'normal' | 'expert'
  text: string
  answer: string
  wrong: string[]
}

function toExtra(r: Row): ExtraQuestion {
  return { id: r.id, category: r.category, level: r.difficulty, text: r.text, answer: r.answer, wrong: r.wrong }
}

/** Below this many matching questions the bank is too thin, and the room plays today's daily set instead. */
export const MIN_BANK = 60
const MAX_SAMPLE = 400

const SEEN_KEY = 'party-arcade:seen-room-questions'
const SEEN_LIMIT = 3000

function readSeen(): string[] {
  try {
    const parsed = JSON.parse(localStorage.getItem(SEEN_KEY) ?? '[]')
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : []
  } catch {
    return []
  }
}

/** Remembers, on the host's device, which questions it has already dealt so the next game picks others. */
function rememberSeen(ids: string[]) {
  try {
    const merged = [...readSeen().filter((id) => !ids.includes(id)), ...ids].slice(-SEEN_LIMIT)
    localStorage.setItem(SEEN_KEY, JSON.stringify(merged))
  } catch {
    // Not remembering only means a few questions could come back sooner.
  }
}

/** How many questions a game of this room's mode needs: enough that every round gets its own, with a little spare. */
function wanted(mode: ReturnType<typeof toRapidMode>): number {
  if (mode.roundSeconds === FULL_SET_SECONDS) return 160
  const perRound = Math.ceil(mode.roundSeconds / 2)
  // Elimination runs until one player is left; plan for six rounds and let it wrap past that.
  const rounds = mode.format === 'elimination' ? 6 : mode.rounds
  return Math.min(MAX_SAMPLE, Math.max(MIN_BANK, Math.ceil(rounds * perRound * 1.1)))
}

/** Picks the question ids for a new game from the bank, or null when the bank can't fill it yet. */
export async function pickRoomQuestionIds(roomCode: string): Promise<string[] | null> {
  try {
    const { data: room } = await supabase.from('rooms').select('mode').eq('code', roomCode).maybeSingle()
    const mode = toRapidMode((room?.mode as Record<string, unknown> | null) ?? {})
    const limit = wanted(mode)
    const draw = async (exclude: string[]) => {
      const { data, error } = await supabase.rpc('sample_room_questions', {
        p_difficulty: mode.difficulty,
        p_categories: mode.categories,
        p_exclude: exclude,
        p_limit: limit,
      })
      if (error || !Array.isArray(data)) return null
      return (data as Row[]).map((r) => r.id)
    }
    let ids = await draw(readSeen())
    // Everything matching has been seen on this device: start over rather than run short.
    if (ids && ids.length < Math.min(limit, MIN_BANK)) ids = await draw([])
    if (!ids || ids.length < MIN_BANK) return null
    rememberSeen(ids)
    return ids
  } catch {
    return null
  }
}

const cache = new Map<string, ExtraQuestion[]>()

async function fetchRoomQuestions(ids: string[]): Promise<ExtraQuestion[] | null> {
  const key = ids.join(',')
  const hit = cache.get(key)
  if (hit) return hit
  const { data, error } = await supabase.rpc('get_room_questions', { p_ids: ids })
  if (error || !Array.isArray(data) || data.length !== ids.length) return null
  const questions = (data as Row[]).map(toExtra)
  cache.set(key, questions)
  return questions
}

export type BankState =
  | { status: 'ready'; questions: ExtraQuestion[] }
  | { status: 'loading' }
  | { status: 'error'; retry: () => void }

/** For rooms: waits until this device has exactly the questions the host picked. */
export function useRoomQuestions(ids: string[] | undefined): BankState {
  const [loaded, setLoaded] = useState<{ key: string; questions: ExtraQuestion[] } | null>(null)
  const [failedKey, setFailedKey] = useState<string | null>(null)
  const [attempt, setAttempt] = useState(0)
  const key = ids ? ids.join(',') : ''

  useEffect(() => {
    if (!ids) return
    const pinned = ids
    let cancelled = false
    ;(async () => {
      for (let i = 0; i < 4 && !cancelled; i++) {
        const questions = await fetchRoomQuestions(pinned).catch(() => null)
        if (questions) {
          if (!cancelled) setLoaded({ key, questions })
          return
        }
        await new Promise((r) => setTimeout(r, 800))
      }
      if (!cancelled) setFailedKey(`${key}#${attempt}`)
    })()
    return () => {
      cancelled = true
    }
    // The ids array is rebuilt whenever the room refreshes; its joined key says whether the set really changed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, attempt])

  const retry = useCallback(() => {
    setFailedKey(null)
    setAttempt((n) => n + 1)
  }, [])

  if (!ids) return { status: 'ready', questions: [] }
  if (loaded?.key === key) return { status: 'ready', questions: loaded.questions }
  if (failedKey === `${key}#${attempt}`) return { status: 'error', retry }
  return { status: 'loading' }
}

/** How many questions in the bank match a difficulty and categories, for the lobby. Null while loading. */
export function useBankCount(difficulty: string, categories: string[]): number | null {
  const [result, setResult] = useState<{ key: string; count: number } | null>(null)
  const key = `${difficulty}|${categories.join(',')}`

  useEffect(() => {
    let cancelled = false
    let query = supabase.from('room_questions').select('id', { count: 'exact', head: true })
    if (difficulty !== 'mixed') query = query.eq('difficulty', difficulty)
    if (categories.length > 0) query = query.in('category', categories)
    query.then(({ count, error }) => {
      if (!cancelled) setResult({ key, count: error ? 0 : (count ?? 0) })
    })
    return () => {
      cancelled = true
    }
    // The key stands in for the categories array, which is rebuilt on every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])

  return result?.key === key ? result.count : null
}
