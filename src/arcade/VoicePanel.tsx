import { useEffect, useState } from 'react'
import type { Room } from '../shared/types'
import { applyHostMutes, joinVoice, leaveVoice, setMic, silencePlayer, useVoice } from '../shared/voice'

interface Props {
  room: Room
  selfId: string
  /** Only a mic button, and only while in the call. Used over full-screen games, where there is no room for more. */
  compact?: boolean
}

/** Voice call controls for a room. Everyone joins muted; the mic only goes live when its owner turns it on. */
export default function VoicePanel({ room, selfId, compact = false }: Props) {
  const voice = useVoice()
  const [open, setOpen] = useState(false)
  const here = voice.roomCode === room.code
  const connected = here && voice.status === 'on'
  const connecting = here && voice.status === 'connecting'

  const mutedKey = room.players.filter((p) => p.muted).map((p) => p.id).join(',')
  useEffect(() => {
    applyHostMutes(mutedKey ? mutedKey.split(',') : [], selfId)
  }, [mutedKey, selfId])
  const mutedByHost = !!room.players.find((p) => p.id === selfId)?.muted

  if (compact && !connected) return null

  const micButton = (
    <button
      onClick={() => setMic(!voice.micOn)}
      disabled={mutedByHost}
      aria-label={voice.micOn ? 'Mute microphone' : 'Unmute microphone'}
      className={`flex items-center gap-2 rounded-full px-4 py-3 text-sm font-semibold text-white shadow-lg ${
        voice.micOn ? 'bg-emerald-500 hover:bg-emerald-400' : 'bg-neutral-700 hover:bg-neutral-600'
      }`}
    >
      {mutedByHost ? '🔇 Muted by host' : voice.micOn ? '🎙 Mic on' : '🔇 Muted'}
    </button>
  )

  if (compact) {
    return <div className="fixed bottom-4 left-4 z-[60]">{micButton}</div>
  }

  return (
    <div className="fixed bottom-4 left-4 z-40 flex flex-col items-start gap-2">
      {connected && open && (
        <div className="w-[min(18rem,calc(100vw-2rem))] rounded-2xl border border-neutral-800 bg-neutral-950/95 p-3 shadow-2xl backdrop-blur animate-pop-in">
          <p className="mb-2 text-sm font-medium text-neutral-200">Voice</p>
          <ul className="space-y-1">
            {room.players.map((p) => {
              const mine = p.id === selfId
              const inCall = voice.inCall.has(p.id)
              const speaking = voice.speaking.has(p.id)
              const silenced = voice.silenced.has(p.id)
              return (
                <li key={p.id} className="flex items-center gap-2 text-sm">
                  <span
                    className={`h-2.5 w-2.5 shrink-0 rounded-full ${speaking ? 'ring-2 ring-emerald-400' : ''}`}
                    style={{ backgroundColor: p.color, opacity: inCall ? 1 : 0.3 }}
                  />
                  <span className={`min-w-0 flex-1 truncate ${inCall ? 'text-neutral-100' : 'text-neutral-500'}`}>
                    {p.nickname}
                    {mine && <span className="text-neutral-500"> (you)</span>}
                  </span>
                  {!mine && inCall && (
                    <button
                      onClick={() => silencePlayer(p.id, !silenced)}
                      className="text-xs text-neutral-400 hover:text-neutral-200"
                      aria-label={silenced ? `Unmute ${p.nickname}` : `Mute ${p.nickname}`}
                    >
                      {silenced ? 'Unmute' : 'Mute'}
                    </button>
                  )}
                  {p.muted && <span className="text-xs text-rose-300/80">muted by host</span>}
                  {!inCall && <span className="text-xs text-neutral-600">not in call</span>}
                </li>
              )
            })}
          </ul>
          <button onClick={() => leaveVoice()} className="mt-3 w-full rounded-xl border border-neutral-700 py-2 text-xs text-neutral-300 hover:border-neutral-500">
            Leave voice
          </button>
        </div>
      )}
      {voice.error && here && <p className="max-w-64 rounded-lg bg-neutral-950/90 px-3 py-2 text-xs text-rose-300">{voice.error}</p>}
      {connected ? (
        <div className="flex items-center gap-2">
          {micButton}
          <button
            onClick={() => setOpen((o) => !o)}
            aria-label="Who is in the call"
            className="rounded-full border border-neutral-700 bg-neutral-900 px-3 py-3 text-sm text-neutral-200 hover:border-neutral-500"
          >
            👥 {voice.inCall.size}
          </button>
        </div>
      ) : (
        <button
          onClick={() => joinVoice(room.code, selfId)}
          disabled={connecting}
          className="flex items-center gap-2 rounded-full border border-neutral-700 bg-neutral-900 px-4 py-3 text-sm font-semibold text-neutral-100 hover:border-violet-400 disabled:opacity-60"
        >
          {connecting ? 'Joining voice…' : '🎙 Join voice'}
        </button>
      )}
    </div>
  )
}
