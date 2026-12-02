import { useSyncExternalStore } from 'react'
import { Room as LiveKitRoom, RoomEvent, Track, type RemoteTrack } from 'livekit-client'
import { supabase } from './supabase'

/**
 * Voice chat for a room, over LiveKit. The connection lives here, outside React, so it carries on while players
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
let lk: LiveKitRoom | null = null
let attempt = 0
const listeners = new Set<() => void>()
const audioEls = new Map<string, HTMLMediaElement[]>()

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
  if (!lk) return
  const inCall = new Set<string>([...lk.remoteParticipants.values()].map((p) => p.identity))
  inCall.add(lk.localParticipant.identity)
  const speaking = new Set(lk.activeSpeakers.map((p) => p.identity))
  set({ inCall, speaking })
}

function attach(track: RemoteTrack, identity: string) {
  if (track.kind !== Track.Kind.Audio) return
  const el = track.attach()
  el.muted = state.silenced.has(identity)
  el.style.display = 'none'
  document.body.appendChild(el)
  audioEls.set(identity, [...(audioEls.get(identity) ?? []), el])
}

function detach(track: RemoteTrack, identity: string) {
  if (track.kind !== Track.Kind.Audio) return
  const detached = track.detach()
  detached.forEach((el) => el.remove())
  audioEls.set(
    identity,
    (audioEls.get(identity) ?? []).filter((el) => !detached.includes(el)),
  )
}

export async function joinVoice(roomCode: string, playerId: string): Promise<void> {
  if (state.roomCode === roomCode && (state.status === 'on' || state.status === 'connecting')) return
  await leaveVoice()
  const mine = ++attempt
  set({ ...INITIAL, status: 'connecting', roomCode })
  try {
    const { data, error } = await supabase.functions.invoke('livekit-token', { body: { roomCode, playerId } })
    if (error) {
      // A failed call hides the server's message inside the error, so dig it out.
      const body = await (error as { context?: Response }).context?.json?.().catch(() => null)
      throw new Error(body?.error || 'Could not start voice.')
    }
    if (!data?.token) throw new Error(data?.error || 'Could not start voice.')
    if (mine !== attempt) return

    const room = new LiveKitRoom({
      audioCaptureDefaults: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
    })
    lk = room
    room
      .on(RoomEvent.TrackSubscribed, (track, _pub, p) => attach(track, p.identity))
      .on(RoomEvent.TrackUnsubscribed, (track, _pub, p) => detach(track, p.identity))
      .on(RoomEvent.ParticipantConnected, refreshPeople)
      .on(RoomEvent.ParticipantDisconnected, refreshPeople)
      .on(RoomEvent.ActiveSpeakersChanged, refreshPeople)
      .on(RoomEvent.Disconnected, () => {
        if (lk === room) void leaveVoice()
      })
    await room.connect(data.url, data.token)
    if (mine !== attempt) {
      room.disconnect()
      return
    }
    // Browsers only play sound after a click, and joining was a click.
    await room.startAudio().catch(() => {})
    set({ status: 'on' })
    refreshPeople()
  } catch (e) {
    if (mine !== attempt) return
    lk?.disconnect()
    lk = null
    set({ ...INITIAL, status: 'error', roomCode, error: (e as Error).message || 'Could not start voice.' })
  }
}

export async function leaveVoice(): Promise<void> {
  attempt++
  const room = lk
  lk = null
  audioEls.forEach((els) => els.forEach((el) => el.remove()))
  audioEls.clear()
  set(INITIAL)
  room?.disconnect()
}

/** Turns this player's microphone on or off. The browser asks for permission the first time. */
export async function setMic(on: boolean): Promise<void> {
  if (!lk || state.status !== 'on') return
  try {
    await lk.localParticipant.setMicrophoneEnabled(on)
    set({ micOn: on, error: null })
  } catch {
    set({ micOn: false, error: 'Microphone blocked. Allow it in your browser to talk.' })
  }
}

/** Silences or restores one player for this listener only. */
export function silencePlayer(playerId: string, silence: boolean) {
  const silenced = new Set(state.silenced)
  if (silence) silenced.add(playerId)
  else silenced.delete(playerId)
  audioEls.get(playerId)?.forEach((el) => (el.muted = silence))
  set({ silenced })
}
