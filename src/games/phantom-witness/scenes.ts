import { useCallback, useEffect, useMemo, useState } from 'react'
import { seededRandom } from '../../shared/random'
import { supabase } from '../../shared/supabase'
import { BUILT_IN_SCENES } from './builtInScenes'
import { parseScene, type SceneSpec } from './sceneSpec'

/** Pins exactly which AI-written scenes a room uses, so every device loads the same set. */
export interface SceneBatch {
  day: string
  /** The newest row's creation time, so scenes added later can't change a room's set. */
  upTo: string
  count: number
}

/** A batch needs at least this many scenes to be used on its own; smaller ones are mixed with the built-in set. */
const MIN_STANDALONE = 5
/** The trivia day starts at midnight in this time zone. Keep in sync with the generators. */
const TIME_ZONE = 'Africa/Lagos'

const todayKey = (): string => new Intl.DateTimeFormat('en-CA', { timeZone: TIME_ZONE }).format(new Date())

interface Row {
  id: string
  spec: unknown
  created_at: string
}

/** The newest day, no later than today, that has scenes, pinned at its newest row. Null when there are none. */
export async function fetchLatestSceneBatch(): Promise<SceneBatch | null> {
  const { data, error } = await supabase
    .from('phantom_scenes')
    .select('day, created_at')
    .lte('day', todayKey())
    .order('day', { ascending: false })
    .limit(200)
  if (error || !data || data.length === 0) return null
  const rows = data as { day: string; created_at: string }[]
  const day = rows[0].day
  const forDay = rows.filter((r) => r.day === day)
  const upTo = forDay.reduce((newest, r) => (r.created_at > newest ? r.created_at : newest), forDay[0].created_at)
  return { day, upTo, count: forDay.length }
}

const cache = new Map<string, SceneSpec[]>()

/** Loads exactly the scenes a batch points at. Null on a mismatch, so a half-written batch is never used. */
export async function fetchSceneBatch(batch: SceneBatch): Promise<SceneSpec[] | null> {
  const key = `${batch.day}|${batch.upTo}|${batch.count}`
  const hit = cache.get(key)
  if (hit) return hit
  const { data, error } = await supabase
    .from('phantom_scenes')
    .select('*')
    .eq('day', batch.day)
    .lte('created_at', batch.upTo)
    .order('id', { ascending: true })
  if (error || !data || data.length !== batch.count) return null
  // Anything that fails the checks is dropped, identically on every device, so the pool still matches.
  const scenes = (data as Row[]).flatMap((row) => {
    const scene = parseScene(row.spec, row.id)
    return scene ? [scene] : []
  })
  cache.set(key, scenes)
  return scenes
}

/** The scenes a game plays: the AI-written set when it is big enough, otherwise mixed with the built-in ones. */
export function scenePool(generated: SceneSpec[]): SceneSpec[] {
  const pool = generated.length >= MIN_STANDALONE ? generated : [...generated, ...BUILT_IN_SCENES]
  return [...pool].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
}

/**
 * The scene for each round: the pool shuffled by the game's seed, then dealt out in order, so rounds of one game
 * never repeat a scene while the pool lasts, and different games get different orders.
 */
export function sceneFor(pool: SceneSpec[], seed: number, round: number): SceneSpec {
  const random = seededRandom(seed ^ 0x2545f491)
  const order = [...pool]
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    ;[order[i], order[j]] = [order[j], order[i]]
  }
  return order[round % order.length]
}

/** The "no AI scenes" answer. One shared array, so callers can tell it hasn't changed. */
export const NO_SCENES: SceneSpec[] = []

export type SceneState =
  | { status: 'ready'; scenes: SceneSpec[] }
  | { status: 'loading' }
  | { status: 'error'; retry: () => void }

/** For rooms: waits until this device has exactly the scenes the host pinned. With no batch, only built-in scenes are used. */
export function useSceneBatch(batch: SceneBatch | undefined): SceneState {
  const [loaded, setLoaded] = useState<{ key: string; scenes: SceneSpec[] } | null>(null)
  const [failedKey, setFailedKey] = useState<string | null>(null)
  const [attempt, setAttempt] = useState(0)
  const key = batch ? `${batch.day}|${batch.upTo}|${batch.count}` : ''

  useEffect(() => {
    if (!batch) return
    const pinned = batch
    let cancelled = false
    ;(async () => {
      for (let i = 0; i < 4 && !cancelled; i++) {
        const scenes = await fetchSceneBatch(pinned).catch(() => null)
        if (scenes) {
          if (!cancelled) setLoaded({ key, scenes })
          return
        }
        await new Promise((r) => setTimeout(r, 800))
      }
      if (!cancelled) setFailedKey(`${key}#${attempt}`)
    })()
    return () => {
      cancelled = true
    }
  }, [batch, key, attempt])

  const retry = useCallback(() => {
    setFailedKey(null)
    setAttempt((n) => n + 1)
  }, [])

  if (!batch) return { status: 'ready', scenes: NO_SCENES }
  if (loaded?.key === key) return { status: 'ready', scenes: loaded.scenes }
  if (failedKey === `${key}#${attempt}`) return { status: 'error', retry }
  return { status: 'loading' }
}

/** For solo: the newest AI-written scenes if they load, and the built-in ones until then or if they never do. */
export function useLatestScenes(): SceneSpec[] {
  const [generated, setGenerated] = useState<SceneSpec[]>([])
  useEffect(() => {
    let cancelled = false
    ;(async () => {
      const batch = await fetchLatestSceneBatch().catch(() => null)
      const scenes = batch ? await fetchSceneBatch(batch).catch(() => null) : null
      if (!cancelled && scenes) setGenerated(scenes)
    })()
    return () => {
      cancelled = true
    }
  }, [])
  // Memoised: the pool must keep its identity, or every render would rebuild the whole round.
  return useMemo(() => scenePool(generated), [generated])
}
