import { audio, noise } from './sound'

/**
 * Short game sounds, made in the browser so there are no audio files. They do nothing while the player has sound off.
 */
export type Effect = 'key' | 'mistake' | 'right' | 'wrong' | 'tick' | 'timeUp' | 'finish' | 'static'

function tone(ctx: AudioContext, type: OscillatorType, from: number, to: number, seconds: number, volume: number, delay = 0): void {
  const at = ctx.currentTime + delay
  const osc = ctx.createOscillator()
  osc.type = type
  osc.frequency.setValueAtTime(from, at)
  osc.frequency.exponentialRampToValueAtTime(to, at + seconds)
  const gain = ctx.createGain()
  gain.gain.setValueAtTime(0.0001, at)
  gain.gain.exponentialRampToValueAtTime(volume, at + 0.008)
  gain.gain.exponentialRampToValueAtTime(0.0001, at + seconds)
  osc.connect(gain).connect(ctx.destination)
  osc.start(at)
  osc.stop(at + seconds + 0.02)
}

const EFFECTS: Record<Effect, (ctx: AudioContext) => void> = {
  key: (ctx) => tone(ctx, 'triangle', 520, 380, 0.045, 0.07),
  mistake: (ctx) => tone(ctx, 'square', 150, 120, 0.09, 0.07),
  right: (ctx) => {
    tone(ctx, 'triangle', 660, 660, 0.11, 0.18)
    tone(ctx, 'triangle', 990, 990, 0.17, 0.18, 0.09)
  },
  wrong: (ctx) => tone(ctx, 'sawtooth', 210, 110, 0.25, 0.12),
  tick: (ctx) => tone(ctx, 'sine', 1100, 1100, 0.07, 0.12),
  timeUp: (ctx) => {
    tone(ctx, 'sine', 520, 520, 0.18, 0.2)
    tone(ctx, 'sine', 390, 390, 0.4, 0.2, 0.18)
  },
  finish: (ctx) => [523, 659, 784, 1047].forEach((f, i) => tone(ctx, 'triangle', f, f, 0.24, 0.18, i * 0.11)),
  static: (ctx) => {
    const hiss = noise(ctx, 0.6)
    const gain = ctx.createGain()
    gain.gain.setValueAtTime(0.13, ctx.currentTime)
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.58)
    hiss.connect(gain).connect(ctx.destination)
    hiss.start()
  },
}

export function play(effect: Effect): void {
  const ctx = audio()
  if (ctx) EFFECTS[effect](ctx)
}
