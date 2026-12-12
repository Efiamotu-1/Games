import { useSyncExternalStore } from 'react'
import AgoraRTC, { type IAgoraRTCClient, type IAgoraRTCRemoteUser, type IMicrophoneAudioTrack, type IRemoteAudioTrack } from 'agora-rtc-sdk-ng'
import { supabase } from './supabase'

AgoraRTC.setLogLevel(3)

/**
 * Voice chat for a room, over Agora. The connection lives here, outside React, so it carries on while players
 * move between the lobby, the game and the results. It starts only when the player asks, with the mic muted.
 */

export type VoiceStatus = 'off' | 'connecting' | 'on' | 'error'

export interface VoiceState {
  status: VoiceStatus
  roomCode: string | null
  /** Whether this player's microphone is live. */
  micOn: boolean
  /** Player ids currently speaking. */
  speaking: ReadonlySet<string>
  /** Player ids who are in the call. */
  inCall: ReadonlySet<string>
  /** Player ids this player has silenced, for themselves only. */
  silenced: ReadonlySet<string>
  error: string | null
}

const EMPTY: ReadonlySet<string> = new Set()
const INITIAL: VoiceState = { status: 'off', roomCode: null, micOn: false, speaking: EMPTY, inCall: EMPTY, silenced: EMPTY, error: null }

let state: VoiceState = INITIAL
let client: IAgoraRTCClient | null = null
let micTrack: IMicrophoneAudioTrack | null = null
const remoteAudio = new Map<string, IRemoteAudioTrack>()
let speakingNow: ReadonlySet<string> = EMPTY
let attempt = 0
let watchTimer: number | null = null
let lastActivity = 0
let aloneSince: number | null = null
/** Player ids the host has muted, and this player's own id. Nobody hears a muted player, and they can't turn their mic on. */
let hostMuted: ReadonlySet<string> = EMPTY
let selfPlayerId: string | null = null

function volumeFor(id: string): number {
  return state.silenced.has(id) || hostMuted.has(id) ? 0 : 100
}

/** Tells the call who the host has muted. Call it whenever the room's players change. */
export function applyHostMutes(mutedIds: string[], selfId: string) {
  hostMuted = new Set(mutedIds)
  selfPlayerId = selfId
  remoteAudio.forEach((track, id) => track.setVolume(volumeFor(id)))
  if (hostMuted.has(selfId) && state.micOn) {
    void setMic(false).then(() => set({ error: 'The host has muted you.' }))
  }
}

/**
 * Every minute spent in a call counts against the free allowance, even when nobody says anything. So a player is
 * disconnected, with a note, once the call has been silent and their mic muted for this long...
 */
const QUIET_MINUTES = 10
/** ...or once nobody else has been in the call for this long. They can join again with one tap. */
const ALONE_MINUTES = 5
const WATCH_EVERY_MS = 15_000

function startWatching() {
  stopWatching()
  lastActivity = Date.now()
  aloneSince = null
  watchTimer = window.setInterval(() => {
    if (state.status !== 'on') return
    const now = Date.now()
    if (state.micOn || speakingNow.size > 0) lastActivity = now
    const alone = (client?.remoteUsers.length ?? 0) === 0
    aloneSince = alone ? (aloneSince ?? now) : null

    if (aloneSince !== null && now - aloneSince >= ALONE_MINUTES * 60_000) {
      void leaveWithNote(`Nobody else joined, so voice was switched off after ${ALONE_MINUTES} minutes.`)
    } else if (now - lastActivity >= QUIET_MINUTES * 60_000) {
      void leaveWithNote(`Nobody spoke for ${QUIET_MINUTES} minutes, so voice was switched off. Join again any time.`)
    }
  }, WATCH_EVERY_MS)
}

function stopWatching() {
  if (watchTimer !== null) window.clearInterval(watchTimer)
  watchTimer = null
}

async function leaveWithNote(note: string) {
  const roomCode = state.roomCode
  await leaveVoice()
  set({ roomCode, error: note })
}
const listeners = new Set<() => void>()

function set(patch: Partial<VoiceState>) {
  state = { ...state, ...patch }
  listeners.forEach((l) => l())
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function useVoice(): VoiceState {
  return useSyncExternalStore(subscribe, () => state)
}

function refreshPeople() {
  if (!client) return
  const inCall = new Set<string>(client.remoteUsers.map((u) => String(u.uid)))
  if (client.uid !== undefined) inCall.add(String(client.uid))
  set({ inCall, speaking: speakingNow })
}

interface Ticket {
  token: string
  appId: string
  channel: string
  uid: string
}

async function fetchTicket(roomCode: string, playerId: string): Promise<Ticket> {
  const { data, error } = await supabase.functions.invoke('agora-token', { body: { roomCode, playerId } })
  if (error) {
    // A failed call hides the server's message inside the error, so dig it out.
    const body = await (error as { context?: Response }).context?.json?.().catch(() => null)
    throw new Error(body?.error || 'Could not start voice.')
  }
  if (!data?.token) throw new Error(data?.error || 'Could not start voice.')
  return data as Ticket
}

function playRemote(user: IAgoraRTCRemoteUser) {
  const track = user.audioTrack
  if (!track) return
  const id = String(user.uid)
  remoteAudio.set(id, track)
  track.setVolume(volumeFor(id))
  track.play()
}

export async function joinVoice(roomCode: string, playerId: string): Promise<void> {
  if (state.roomCode === roomCode && (state.status === 'on' || state.status === 'connecting')) return
  await leaveVoice()
  const mine = ++attempt
  set({ ...INITIAL, status: 'connecting', roomCode })
  const agora = AgoraRTC.createClient({ mode: 'rtc', codec: 'vp8' })
  try {
    const ticket = await fetchTicket(roomCode, playerId)
    if (mine !== attempt) return

    client = agora
    agora.on('user-published', async (user, mediaType) => {
      if (mediaType !== 'audio') return
      await agora.subscribe(user, 'audio')
      playRemote(user)
    })
    agora.on('user-unpublished', (user, mediaType) => {
      if (mediaType === 'audio') remoteAudio.delete(String(user.uid))
    })
    agora.on('user-joined', refreshPeople)
    agora.on('user-left', (user) => {
      remoteAudio.delete(String(user.uid))
      refreshPeople()
    })
    agora.on('volume-indicator', (volumes) => {
      speakingNow = new Set(volumes.filter((v) => v.level > 8).map((v) => String(v.uid)))
      refreshPeople()
    })
    agora.on('token-privilege-will-expire', async () => {
      try {
        await agora.renewToken((await fetchTicket(roomCode, playerId)).token)
      } catch {
        // The call drops when the ticket runs out, and the player can rejoin.
      }
    })
    agora.on('connection-state-change', (current) => {
      if (current === 'DISCONNECTED' && client === agora) void leaveVoice()
    })
    agora.enableAudioVolumeIndicator()
    await agora.join(ticket.appId, ticket.channel, ticket.token, ticket.uid)
    if (mine !== attempt) {
      await agora.leave().catch(() => {})
      return
    }
    set({ status: 'on' })
    refreshPeople()
    startWatching()
  } catch (e) {
    if (mine !== attempt) return
    client = null
    await agora.leave().catch(() => {})
    set({ ...INITIAL, status: 'error', roomCode, error: (e as Error).message || 'Could not start voice.' })
  }
}

export async function leaveVoice(): Promise<void> {
  attempt++
  stopWatching()
  const leaving = client
  const mic = micTrack
  client = null
  micTrack = null
  remoteAudio.clear()
  speakingNow = EMPTY
  set(INITIAL)
  mic?.close()
  await leaving?.leave().catch(() => {})
}

/** Turns this player's microphone on or off. The browser asks for permission the first time. */
export async function setMic(on: boolean): Promise<void> {
  if (!client || state.status !== 'on') return
  if (on && selfPlayerId && hostMuted.has(selfPlayerId)) {
    set({ error: 'The host has muted you.' })
    return
  }
  const agora = client
  try {
    if (on) {
      micTrack ??= await AgoraRTC.createMicrophoneAudioTrack({ AEC: true, ANS: true, AGC: true })
      // Left while the browser was asking for the microphone.
      if (client !== agora) {
        micTrack.close()
        micTrack = null
        return
      }
      await agora.publish(micTrack)
    } else if (micTrack) {
      await agora.unpublish(micTrack)
      micTrack.close()
      micTrack = null
    }
    set({ micOn: on, error: null })
  } catch {
    micTrack?.close()
    micTrack = null
    set({ micOn: false, error: 'Microphone blocked. Allow it in your browser to talk.' })
  }
}

/** Silences or restores one player for this listener only. */
export function silencePlayer(playerId: string, silence: boolean) {
  const silenced = new Set(state.silenced)
  if (silence) silenced.add(playerId)
  else silenced.delete(playerId)
  set({ silenced })
  remoteAudio.get(playerId)?.setVolume(volumeFor(playerId))
}

// ---------------------------------------------------------------------------------------------------------------
// LiveKit version of this file, kept for now in case we go back to it (its free minutes ran out). To switch back:
// replace everything above with the code below (remove the leading "// ") and set the LIVEKIT_* secrets. It calls
// the 'livekit-token' function (supabase/functions/livekit-token), which is still here, and the livekit-client
// package is still installed.
// ---------------------------------------------------------------------------------------------------------------
// import { useSyncExternalStore } from 'react'
// import { Room as LiveKitRoom, RoomEvent, Track, type RemoteTrack } from 'livekit-client'
// import { supabase } from './supabase'
//
// /**
//  * Voice chat for a room, over LiveKit. The connection lives here, outside React, so it carries on while players
//  * move between the lobby, the game and the results. It starts only when the player asks, with the mic muted.
//  */
//
// export type VoiceStatus = 'off' | 'connecting' | 'on' | 'error'
//
// export interface VoiceState {
//   status: VoiceStatus
//   roomCode: string | null
//   /** Whether this player's microphone is live. */
//   micOn: boolean
//   /** Player ids currently speaking. */
//   speaking: ReadonlySet<string>
//   /** Player ids who are in the call. */
//   inCall: ReadonlySet<string>
//   /** Player ids this player has silenced, for themselves only. */
//   silenced: ReadonlySet<string>
//   error: string | null
// }
//
// const EMPTY: ReadonlySet<string> = new Set()
// const INITIAL: VoiceState = { status: 'off', roomCode: null, micOn: false, speaking: EMPTY, inCall: EMPTY, silenced: EMPTY, error: null }
//
// let state: VoiceState = INITIAL
// let lk: LiveKitRoom | null = null
// let attempt = 0
// const listeners = new Set<() => void>()
// const audioEls = new Map<string, HTMLMediaElement[]>()
//
// function set(patch: Partial<VoiceState>) {
//   state = { ...state, ...patch }
//   listeners.forEach((l) => l())
// }
//
// function subscribe(listener: () => void) {
//   listeners.add(listener)
//   return () => {
//     listeners.delete(listener)
//   }
// }
//
// export function useVoice(): VoiceState {
//   return useSyncExternalStore(subscribe, () => state)
// }
//
// function refreshPeople() {
//   if (!lk) return
//   const inCall = new Set<string>([...lk.remoteParticipants.values()].map((p) => p.identity))
//   inCall.add(lk.localParticipant.identity)
//   const speaking = new Set(lk.activeSpeakers.map((p) => p.identity))
//   set({ inCall, speaking })
// }
//
// function attach(track: RemoteTrack, identity: string) {
//   if (track.kind !== Track.Kind.Audio) return
//   const el = track.attach()
//   el.muted = state.silenced.has(identity)
//   el.style.display = 'none'
//   document.body.appendChild(el)
//   audioEls.set(identity, [...(audioEls.get(identity) ?? []), el])
// }
//
// function detach(track: RemoteTrack, identity: string) {
//   if (track.kind !== Track.Kind.Audio) return
//   const detached = track.detach()
//   detached.forEach((el) => el.remove())
//   audioEls.set(
//     identity,
//     (audioEls.get(identity) ?? []).filter((el) => !detached.includes(el)),
//   )
// }
//
// export async function joinVoice(roomCode: string, playerId: string): Promise<void> {
//   if (state.roomCode === roomCode && (state.status === 'on' || state.status === 'connecting')) return
//   await leaveVoice()
//   const mine = ++attempt
//   set({ ...INITIAL, status: 'connecting', roomCode })
//   try {
//     const { data, error } = await supabase.functions.invoke('livekit-token', { body: { roomCode, playerId } })
//     if (error) {
//       // A failed call hides the server's message inside the error, so dig it out.
//       const body = await (error as { context?: Response }).context?.json?.().catch(() => null)
//       throw new Error(body?.error || 'Could not start voice.')
//     }
//     if (!data?.token) throw new Error(data?.error || 'Could not start voice.')
//     if (mine !== attempt) return
//
//     const room = new LiveKitRoom({
//       audioCaptureDefaults: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
//     })
//     lk = room
//     room
//       .on(RoomEvent.TrackSubscribed, (track, _pub, p) => attach(track, p.identity))
//       .on(RoomEvent.TrackUnsubscribed, (track, _pub, p) => detach(track, p.identity))
//       .on(RoomEvent.ParticipantConnected, refreshPeople)
//       .on(RoomEvent.ParticipantDisconnected, refreshPeople)
//       .on(RoomEvent.ActiveSpeakersChanged, refreshPeople)
//       .on(RoomEvent.Disconnected, () => {
//         if (lk === room) void leaveVoice()
//       })
//     await room.connect(data.url, data.token)
//     if (mine !== attempt) {
//       room.disconnect()
//       return
//     }
//     // Browsers only play sound after a click, and joining was a click.
//     await room.startAudio().catch(() => {})
//     set({ status: 'on' })
//     refreshPeople()
//   } catch (e) {
//     if (mine !== attempt) return
//     lk?.disconnect()
//     lk = null
//     set({ ...INITIAL, status: 'error', roomCode, error: (e as Error).message || 'Could not start voice.' })
//   }
// }
//
// export async function leaveVoice(): Promise<void> {
//   attempt++
//   const room = lk
//   lk = null
//   audioEls.forEach((els) => els.forEach((el) => el.remove()))
//   audioEls.clear()
//   set(INITIAL)
//   room?.disconnect()
// }
//
// /** Turns this player's microphone on or off. The browser asks for permission the first time. */
// export async function setMic(on: boolean): Promise<void> {
//   if (!lk || state.status !== 'on') return
//   try {
//     await lk.localParticipant.setMicrophoneEnabled(on)
//     set({ micOn: on, error: null })
//   } catch {
//     set({ micOn: false, error: 'Microphone blocked. Allow it in your browser to talk.' })
//   }
// }
//
// /** Silences or restores one player for this listener only. */
// export function silencePlayer(playerId: string, silence: boolean) {
//   const silenced = new Set(state.silenced)
//   if (silence) silenced.add(playerId)
//   else silenced.delete(playerId)
//   audioEls.get(playerId)?.forEach((el) => (el.muted = silence))
//   set({ silenced })
// }
