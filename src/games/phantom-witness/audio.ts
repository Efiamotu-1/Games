import { armAudio, audio, noise } from '../../shared/sound'
import type { SoundKind } from './incident'
import type { SignalKind } from './sceneSpec'

export { armAudio }

function tone(type: OscillatorType, from: number, to: number, seconds: number, volume: number, delay = 0): void {
  const ctx = audio()
  if (!ctx) return
  const at = ctx.currentTime + delay
  const osc = ctx.createOscillator()
  osc.type = type
  osc.frequency.setValueAtTime(from, at)
  osc.frequency.exponentialRampToValueAtTime(to, at + seconds)
  const gain = ctx.createGain()
  gain.gain.setValueAtTime(0.0001, at)
  gain.gain.exponentialRampToValueAtTime(volume, at + 0.015)
  gain.gain.exponentialRampToValueAtTime(0.0001, at + seconds)
  osc.connect(gain).connect(ctx.destination)
  osc.start(at)
  osc.stop(at + seconds + 0.05)
}

/** The signal sounds: a siren's two-tone "wee-oo", a horn's low honk, or an alarm's sharp beep. */
function chirp(signal: SignalKind): void {
  if (signal === 'horn') {
    tone('sawtooth', 190, 175, 0.28, 0.12)
    tone('square', 285, 262, 0.28, 0.05)
  } else if (signal === 'alarm') {
    tone('square', 1000, 1000, 0.1, 0.08)
    tone('square', 1000, 1000, 0.1, 0.08, 0.16)
  } else {
    tone('square', 640, 880, 0.11, 0.07)
    tone('square', 880, 640, 0.11, 0.07, 0.11)
  }
}

/** A crate hitting the asphalt: a dull thump and a rattle. */
function thud(): void {
  const ctx = audio()
  if (!ctx) return
  tone('sine', 120, 40, 0.3, 0.5)
  const rattle = noise(ctx, 0.2)
  const filter = ctx.createBiquadFilter()
  filter.type = 'lowpass'
  filter.frequency.value = 1400
  const gain = ctx.createGain()
  gain.gain.setValueAtTime(0.2, ctx.currentTime)
  gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.18)
  rattle.connect(filter).connect(gain).connect(ctx.destination)
  rattle.start()
}

/** The vending machine's display lighting up. */
function beep(): void {
  tone('sine', 1320, 1320, 0.14, 0.12)
}

export function playCue(kind: SoundKind, signal: SignalKind = 'siren'): void {
  if (kind === 'chirp') chirp(signal)
  else if (kind === 'thud') thud()
  else beep()
}

/** Feedback when an answer is locked in. */
export function playAnswer(right: boolean): void {
  if (right) {
    tone('triangle', 660, 660, 0.12, 0.2)
    tone('triangle', 990, 990, 0.18, 0.2, 0.1)
  } else {
    tone('sawtooth', 200, 110, 0.3, 0.16)
  }
}
