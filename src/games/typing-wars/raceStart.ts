import { supabase } from '../../shared/supabase'
import { startRace } from '../../shared/roomApi'
import { buildPassage } from './passages'
import { toRaceMode } from './types'

/** Starts a race with a passage matching the text type and length the host picked. */
export async function startTypingRace(roomCode: string): Promise<void> {
  const { data } = await supabase.from('rooms').select('mode').eq('code', roomCode).maybeSingle()
  const mode = toRaceMode((data?.mode as Record<string, unknown> | null) ?? {})
  await startRace(roomCode, buildPassage(mode.textType, mode.length))
}
