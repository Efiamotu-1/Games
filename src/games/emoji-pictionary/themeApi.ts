import { supabase } from '../../shared/supabase'
import { startCategoriesRound } from '../categories/categoriesApi'
import { cleanGenerated, toEmojiMode, type EmojiPayload } from './rules'

/** How long the host waits for themed puzzles before the game starts with the built-in ones. */
const WAIT_MS = 10000

async function writePuzzles(roomCode: string, theme: string, count: number): Promise<unknown[]> {
  const request = supabase.functions.invoke('generate-vote-prompts', { body: { roomCode, game: 'emoji', theme, count } })
  const timeout = new Promise<never>((_, reject) => window.setTimeout(() => reject(new Error('slow')), WAIT_MS))
  const { data, error } = await Promise.race([request, timeout])
  if (error || !Array.isArray(data?.prompts) || data.prompts.length === 0) throw new Error('none')
  return data.prompts
}

/**
 * Starts an Emoji Pictionary game. If the host set a theme, puzzles are written for it first and stored in the
 * payload, so everyone plays the same ones. Anything that goes wrong just means the built-in puzzles are used.
 */
export async function startEmojiGame(code: string, base: EmojiPayload): Promise<void> {
  const { data } = await supabase.from('rooms').select('mode').eq('code', code).maybeSingle()
  const mode = toEmojiMode((data?.mode ?? {}) as Record<string, unknown>)
  let payload: EmojiPayload = base
  if (mode.theme) {
    try {
      const generated = cleanGenerated(await writePuzzles(code, mode.theme, mode.totalRounds), mode.theme)
      if (generated.length === 0) throw new Error('none')
      payload = { ...base, theme: mode.theme, generated }
    } catch {
      payload = { ...base, themeFailed: true }
    }
  }
  await startCategoriesRound(code, payload)
}
