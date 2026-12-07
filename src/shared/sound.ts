/**
 * Plumbing for small synthesised sound effects, so games need no audio files. Browsers only allow sound after a
 * click, so `armAudio` must be called from one (a Start button, say). Until then `audio()` returns null and every
 * effect is silent.
 */
let context: AudioContext | null = null

const STORAGE_KEY = 'party-arcade-sound'
// Silent until the player turns sound on.
let soundOn = readChoice()

function readChoice(): boolean {
  try {
    return localStorage.getItem(STORAGE_KEY) === 'on'
  } catch {
    return false
  }
}

export function isSoundOn(): boolean {
  return soundOn
}

/** Remembers the choice in this browser. Call from a click, as turning sound on has to start the audio. */
export function setSound(on: boolean): void {
  soundOn = on
  if (on) armAudio()
  try {
    localStorage.setItem(STORAGE_KEY, on ? 'on' : 'off')
  } catch {
    // Storage unavailable: the choice lasts until the page is reloaded.
  }
}

export function armAudio(): void {
  try {
    context ??= new AudioContext()
    if (context.state === 'suspended') void context.resume()
  } catch {
    context = null
  }
}

/** The audio context, once it exists and is running, unless the player has sound off. */
export function audio(): AudioContext | null {
  if (!soundOn) return null
  return context && context.state === 'running' ? context : null
}

/** A buffer of white noise, ready to start. */
export function noise(ctx: BaseAudioContext, seconds: number): AudioBufferSourceNode {
  const buffer = ctx.createBuffer(1, Math.max(1, Math.floor(ctx.sampleRate * seconds)), ctx.sampleRate)
  const data = buffer.getChannelData(0)
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
  const source = ctx.createBufferSource()
  source.buffer = buffer
  return source
}
