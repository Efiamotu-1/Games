import { supabase } from '../../shared/supabase'
import { todayKey } from '../rapid-run/generatedApi'
import { makeRack, rackFromLetters, type Rack } from './rules'

export interface DailyRack {
  day: string
  rack: Rack
  theme: string | null
  themeWords: string[]
  /** 'ai' when the generator prepared it, 'local' when this device made up a rack for the day. */
  source: 'ai' | 'local'
}

/** A number that is the same for everyone on a given day. */
function daySeed(day: string): number {
  let hash = 7
  for (const ch of day) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0
  return hash
}

/**
 * Today's rack. The AI generator prepares it each night; if it hasn't (or the row looks wrong), everyone still gets
 * the same rack, derived from the date.
 */
export async function fetchDailyRack(canMakeWords: (word: string, letters: string[]) => boolean): Promise<DailyRack> {
  const day = todayKey()
  const local: DailyRack = { day, rack: makeRack(daySeed(day)), theme: null, themeWords: [], source: 'local' }
  try {
    const { data } = await supabase.from('word_blitz_daily').select('*').eq('day', day).maybeSingle()
    if (!data || !/^[a-z]{9}$/.test(data.letters ?? '')) return local
    const rack = rackFromLetters(data.letters, data.seed_word ?? '')
    const words = Array.isArray(data.theme_words) ? (data.theme_words as unknown[]).filter((w): w is string => typeof w === 'string') : []
    return {
      day,
      rack,
      theme: typeof data.theme === 'string' ? data.theme : null,
      // Only keep theme words the rack can really make.
      themeWords: words.filter((w) => canMakeWords(w, rack.letters)),
      source: 'ai',
    }
  } catch {
    return local
  }
}
