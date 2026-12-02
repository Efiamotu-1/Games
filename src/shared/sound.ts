/**
 * Plumbing for small synthesised sound effects, so games need no audio files. Browsers only allow sound after a
 * click, so `armAudio` must be called from one (a Start button, say). Until then `audio()` returns null and every
 * effect is silent.
 */
let context: AudioContext | null = null

export function armAudio(): void {
  try {
    context ??= new AudioContext()
    if (context.state === 'suspended') void context.resume()
  } catch {
    context = null
  }
}

/** The audio context, once it exists and is running. */
export function audio(): AudioContext | null {
  return context && context.state === 'running' ? context : null
}

/** A buffer of white noise, ready to start. */
export function noise(ctx: AudioContext, seconds: number): AudioBufferSourceNode {
  const buffer = ctx.createBuffer(1, Math.max(1, Math.floor(ctx.sampleRate * seconds)), ctx.sampleRate)
  const data = buffer.getChannelData(0)
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
  const source = ctx.createBufferSource()
  source.buffer = buffer
  return source
}
