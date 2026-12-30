import { serverNow, syncServerTime } from './serverTime'
import { supabase } from './supabase'
import type { Player, RaceResult, Room } from './types'
import { colorForIndex, makeRoomCode } from './room'
import { deviceId } from './identity'
import { emailKey, rememberEmail } from './email'
import { withCoHost } from './hosting'

/** Seconds between "start" being triggered and the race actually beginning, so every player sees a synced countdown. */
export const START_COUNTDOWN_SECONDS = 3

async function futureStartTime(): Promise<string> {
  await syncServerTime()
  return new Date(serverNow() + START_COUNTDOWN_SECONDS * 1000).toISOString()
}

interface RoomRow {
  code: string
  game_id: string
  status: Room['status']
  passage: string | null
  round_payload: unknown
  started_at: string | null
  mode: Record<string, unknown>
  round_number: number
  eliminated_ids: string[]
}

interface PlayerRow {
  id: string
  room_code: string
  nickname: string
  color: string
  is_host: boolean
  ready: boolean
  /** Added by schema_late_join.sql. */
  waiting?: boolean
  /** Added by schema_mute.sql. */
  muted?: boolean
  /** Added by schema_ranking.sql. */
  device_id?: string | null
  /** Added by schema_player_email.sql. */
  email_key?: string | null
}

function playerFromRow(row: PlayerRow): Player {
  return {
    id: row.id,
    nickname: row.nickname,
    color: row.color,
    isHost: row.is_host,
    ready: row.ready,
    waiting: row.waiting ?? false,
    muted: row.muted ?? false,
    deviceId: row.device_id ?? undefined,
    emailKey: row.email_key ?? undefined,
  }
}

async function fetchRoom(code: string): Promise<Room | null> {
  const [{ data: roomRow, error: roomError }, { data: playerRows, error: playersError }] = await Promise.all([
    supabase
      .from('rooms')
      .select('code, game_id, status, passage, round_payload, started_at, mode, round_number, eliminated_ids')
      .eq('code', code)
      .maybeSingle(),
    supabase.from('room_players').select('*').eq('room_code', code).order('joined_at', { ascending: true }),
  ])

  if (roomError) throw roomError
  if (playersError) throw playersError
  if (!roomRow) return null

  const room = roomRow as RoomRow
  return {
    code: room.code,
    gameId: room.game_id,
    status: room.status,
    passage: room.passage,
    roundPayload: room.round_payload ?? null,
    startedAt: room.started_at ? new Date(room.started_at).getTime() : null,
    mode: room.mode ?? {},
    roundNumber: room.round_number ?? 1,
    eliminatedIds: room.eliminated_ids ?? [],
    players: withCoHost(((playerRows ?? []) as PlayerRow[]).map(playerFromRow)),
  }
}

async function insertPlayer(row: PlayerRow) {
  let error = (await supabase.from('room_players').insert({ ...row, device_id: deviceId() })).error
  // The device_id column is missing until schema_ranking.sql has been run.
  if (error?.message.includes('device_id')) error = (await supabase.from('room_players').insert(row)).error
  if (!error) logJoin(row)
  return error
}

/**
 * Keeps a lasting note that this player joined, because their room_players row is deleted when they leave. It only
 * feeds the owner's numbers, so it never blocks or fails a join (it does nothing until schema_analytics.sql is run).
 */
function logJoin(row: PlayerRow): void {
  void supabase
    .from('room_joins')
    .insert({ room_code: row.room_code, player_id: row.id, device_id: deviceId(), is_host: row.is_host })
    .then(
      () => {},
      () => {},
    )
}

/** Ties (or, with an empty email, unties) this player's points to an email. Only its scrambled code is sent. */
export async function saveEmail(roomCode: string, playerId: string, email: string): Promise<void> {
  const address = email.trim()
  rememberEmail(address)
  const key = address ? await emailKey(roomCode, address) : null
  const { error } = await supabase.from('room_players').update({ email_key: key }).eq('id', playerId)
  // The column is missing until schema_player_email.sql has been run.
  if (error && !error.message.includes('email_key')) throw error
}

export async function createRoomOnServer(gameId: string, hostId: string, hostNickname: string): Promise<Room> {
  let code = makeRoomCode()

  for (let attempt = 0; attempt < 5; attempt++) {
    const { error } = await supabase.from('rooms').insert({ code, game_id: gameId, status: 'lobby' })
    if (!error) break
    if (error.code === '23505') {
      code = makeRoomCode()
      continue
    }
    throw error
  }

  const host: PlayerRow = {
    id: hostId,
    room_code: code,
    nickname: hostNickname,
    color: colorForIndex(0),
    is_host: true,
    ready: true,
  }
  const playerError = await insertPlayer(host)
  if (playerError) throw playerError

  const room = await fetchRoom(code)
  if (!room) throw new Error('Failed to create room')
  return room
}

/**
 * Makes sure the Special Edition room exists, with nobody in it yet. Safe to call as often as you like, from any
 * device: if it is already there the database says so and nothing changes. Whoever joins first runs it, until the
 * owner arrives and takes over (see RoomScreen).
 */
export async function ensureEventRoom(code: string): Promise<void> {
  const { error } = await supabase.from('rooms').insert({ code, game_id: 'typing-wars', status: 'lobby' })
  if (error && error.code !== '23505') throw error
}

export async function joinRoomOnServer(code: string, playerId: string, nickname: string): Promise<Room> {
  const room = await fetchRoom(code)
  if (!room) throw new Error('Room not found')
  // Someone already in the room (a second click, a reload) just carries on.
  if (room.players.some((p) => p.id === playerId)) return room
  // Joining a game that has started: sit out until the next round. The database lets them in when it begins.
  const late = room.status !== 'lobby'

  const player: PlayerRow = {
    id: playerId,
    room_code: code,
    nickname,
    color: colorForIndex(room.players.length),
    is_host: false,
    ready: false,
    ...(late ? { waiting: true } : {}),
  }
  const error = await insertPlayer(player)
  // The waiting column is missing until schema_late_join.sql has been run.
  if (error && late && error.message.includes('waiting')) throw new Error('This game has already started')
  if (error) throw error

  const updated = await fetchRoom(code)
  if (!updated) throw new Error('Failed to join room')
  return updated
}

export async function setPlayerReady(playerId: string, ready: boolean): Promise<void> {
  const { error } = await supabase.from('room_players').update({ ready }).eq('id', playerId)
  if (error) throw error
}

export async function setRoomStatus(code: string, status: Room['status']): Promise<void> {
  const { error } = await supabase.from('rooms').update({ status }).eq('code', code)
  if (error) throw error
}

export async function setRoomMode(code: string, mode: Record<string, unknown>): Promise<void> {
  const { error } = await supabase.from('rooms').update({ mode }).eq('code', code)
  if (error) throw error
}

export async function startRace(code: string, passage: string): Promise<void> {
  const { error } = await supabase
    .from('rooms')
    .update({ status: 'in-game', passage, started_at: await futureStartTime(), round_number: 1, eliminated_ids: [] })
    .eq('code', code)
  if (error) throw error
}

export async function resetRoomForRematch(code: string, passage: string): Promise<void> {
  const { error: roomError } = await supabase
    .from('rooms')
    .update({ status: 'in-game', passage, started_at: await futureStartTime(), round_number: 1, eliminated_ids: [] })
    .eq('code', code)
  if (roomError) throw roomError

  const { error: progressError } = await supabase.from('race_progress').delete().eq('room_code', code)
  if (progressError) throw progressError
}

/**
 * Advance an Elimination Rounds tournament: mark a player eliminated,
 * bump the round counter, and seed a fresh passage/start time for the
 * next round. Progress rows are cleared so the next round starts clean.
 *
 * Any surviving player's client may call this (not just the host) so the
 * tournament doesn't stall if the host is the one eliminated, or their
 * tab is slow/backgrounded. `expectedRound` guards against duplicate
 * advances if more than one client races to call this simultaneously —
 * the update only applies if the room is still on that round.
 */
export async function advanceEliminationRound(
  code: string,
  expectedRound: number,
  eliminatedIds: string[],
  nextPassage: string,
): Promise<void> {
  const { error: roomError } = await supabase
    .from('rooms')
    .update({
      eliminated_ids: eliminatedIds,
      passage: nextPassage,
      started_at: await futureStartTime(),
      round_number: eliminatedIds.length + 1,
    })
    .eq('code', code)
    .eq('round_number', expectedRound)
  if (roomError) throw roomError

  const { error: progressError } = await supabase.from('race_progress').delete().eq('room_code', code)
  if (progressError) throw progressError
}

export async function finishTournament(code: string): Promise<void> {
  const { error } = await supabase.from('rooms').update({ status: 'finished' }).eq('code', code)
  if (error) throw error
}

let reloading = false

/** Reloads the page without giving up this player's place in the room, which closing the page normally does. */
export function reloadKeepingSeat(): void {
  reloading = true
  window.location.reload()
}

export async function leaveRoom(playerId: string): Promise<void> {
  if (reloading) return
  const { error } = await supabase.from('room_players').delete().eq('id', playerId)
  if (error) throw error
}

/** The host takes someone out of the room, in the lobby or in the middle of a game. */
export async function removePlayer(roomCode: string, playerId: string): Promise<void> {
  await leaveRoom(playerId)
  // Realtime doesn't reliably announce deletions to a filtered subscription, so touch the room.
  await touchRoom(roomCode)
}

/** The host mutes or unmutes someone's voice in the call. Needs schema_mute.sql. */
export async function setPlayerMuted(roomCode: string, playerId: string, muted: boolean): Promise<void> {
  const { error } = await supabase.from('room_players').update({ muted }).eq('id', playerId)
  if (error) throw error
  await touchRoom(roomCode)
}

/**
 * Tells every device to reload the player list. The room is written back with the status it already has, so a game
 * under way carries on.
 */
async function touchRoom(roomCode: string): Promise<void> {
  const { data, error: readError } = await supabase.from('rooms').select('status').eq('code', roomCode).maybeSingle()
  if (readError) throw readError
  if (!data) return
  const { error } = await supabase.from('rooms').update({ status: data.status }).eq('code', roomCode).eq('status', data.status)
  if (error) throw error
}

export async function initRaceProgress(roomCode: string, playerId: string): Promise<void> {
  const { error } = await supabase.from('race_progress').upsert({
    player_id: playerId,
    room_code: roomCode,
    chars_typed: 0,
    wpm: 0,
    accuracy: 100,
    finished: false,
    finished_at: null,
    result: null,
  })
  if (error) throw error
}

export async function updateRaceProgress(
  playerId: string,
  data: { charsTyped: number; wpm: number; accuracy: number },
): Promise<void> {
  const { error } = await supabase
    .from('race_progress')
    .update({ chars_typed: data.charsTyped, wpm: data.wpm, accuracy: data.accuracy, updated_at: new Date().toISOString() })
    .eq('player_id', playerId)
  if (error) throw error
}

export async function finishRace(playerId: string, result: RaceResult): Promise<void> {
  const { error } = await supabase
    .from('race_progress')
    .update({
      finished: true,
      finished_at: new Date().toISOString(),
      result,
      wpm: result.wpm,
      accuracy: result.accuracyChar,
    })
    .eq('player_id', playerId)
  if (error) throw error
}

export { fetchRoom }

/**
 * Sends everyone in a finished game back to the room's lobby, so the host can change the settings and start again
 * without making a new room. Players stay in the room; the host stays ready, everyone else has to ready up again.
 */
export async function returnRoomToLobby(code: string): Promise<void> {
  const { error: roomError } = await supabase
    .from('rooms')
    .update({ status: 'lobby', passage: null, round_payload: null, started_at: null, round_number: 1, eliminated_ids: [] })
    .eq('code', code)
  if (roomError) throw roomError

  const { error: readyError } = await supabase.from('room_players').update({ ready: false }).eq('room_code', code).eq('is_host', false)
  if (readyError) throw readyError

  // Clear the finished game's leftovers. Categories resets its own answers when the next game starts.
  await supabase.from('race_progress').delete().eq('room_code', code)
}

/** The host moves the room on to a different game. Everyone stays; the others have to ready up again. */
export async function changeRoomGame(code: string, gameId: string, mode: Record<string, unknown>): Promise<void> {
  // Clear the last game's rows first, so the next game can't read them.
  await supabase.from('race_progress').delete().eq('room_code', code)

  const { error } = await supabase
    .from('rooms')
    .update({ game_id: gameId, mode, passage: null, round_payload: null, started_at: null, round_number: 1, eliminated_ids: [] })
    .eq('code', code)
    .eq('status', 'lobby')
  if (error) throw error

  const { error: readyError } = await supabase.from('room_players').update({ ready: false }).eq('room_code', code).eq('is_host', false)
  if (readyError) throw readyError
}

/** Takes over as host, for when the host has left the room. */
export async function claimHost(playerId: string): Promise<void> {
  const { error } = await supabase.from('room_players').update({ is_host: true, ready: true }).eq('id', playerId)
  if (error) throw error
}

/** Makes this player the only host of the room. */
export async function makeHost(roomCode: string, playerId: string): Promise<void> {
  await claimHost(playerId)
  const { error } = await supabase.from('room_players').update({ is_host: false }).eq('room_code', roomCode).neq('id', playerId)
  if (error) throw error
}

/** Sits a player out of the game in progress (they are let back in when the next round or game begins). */
export async function sitOut(playerId: string): Promise<void> {
  const { error } = await supabase.from('room_players').update({ waiting: true }).eq('id', playerId)
  if (error) throw error
}
