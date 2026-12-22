import { supabase } from '../../shared/supabase'
import { newTimedPayload, startTimedRun, type TimedPayload } from '../timed-run/runApi'
import { toVoteMode } from './VoteModePicker'

export type VoteKind = 'mlt' | 'wyr'

/** How long the host waits for themed prompts before the game starts with the built-in ones. */
const WAIT_MS = 8000

async function writePrompts(roomCode: string, kind: VoteKind, theme: string, count: number): Promise<{ prompts: unknown[]; vibe: unknown }> {
  const request = supabase.functions.invoke('generate-vote-prompts', { body: { roomCode, game: kind, theme, count } })
  const timeout = new Promise<never>((_, reject) => window.setTimeout(() => reject(new Error('slow')), WAIT_MS))
  const { data, error } = await Promise.race([request, timeout])
  if (error || !Array.isArray(data?.prompts) || data.prompts.length === 0) throw new Error('none')
  return { prompts: data.prompts, vibe: data.vibe ?? null }
}

/**
 * Starts a voting game. If the host set a theme, prompts are written for it first and stored in the payload, so
 * everyone plays the same ones. Anything that goes wrong just means the built-in prompts are used.
 */
export async function startVoteGame(code: string, kind: VoteKind, base: TimedPayload = newTimedPayload()): Promise<void> {
  const { data } = await supabase.from('rooms').select('mode').eq('code', code).maybeSingle()
  const mode = toVoteMode((data?.mode ?? {}) as Record<string, unknown>)
  let payload: TimedPayload = base
  if (mode.theme) {
    try {
      const written = await writePrompts(code, kind, mode.theme, mode.rounds)
      payload = { ...base, theme: mode.theme, prompts: written.prompts, vibe: written.vibe }
    } catch {
      payload = { ...base, themeFailed: true }
    }
  }
  await startTimedRun(code, payload)
}
