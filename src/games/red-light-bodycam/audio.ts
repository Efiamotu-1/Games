import { armAudio, audio as ready, noise } from '../../shared/sound'

export { armAudio }

/** A bulb straining to light: a hum that climbs and stutters over `seconds`. */
export function playWarmup(seconds: number): void {
  const ctx = ready()
  if (!ctx) return
  const now = ctx.currentTime
  const osc = ctx.createOscillator()
  osc.type = 'sawtooth'
  osc.frequency.setValueAtTime(55, now)
  osc.frequency.exponentialRampToValueAtTime(420, now + seconds)
  const gain = ctx.createGain()
  gain.gain.setValueAtTime(0.0001, now)
  // Stutter: the hum cuts in and out faster as it climbs.
  for (let i = 0; i < 7; i++) {
    const at = now + (i / 7) * seconds
    gain.gain.setValueAtTime(0.02, at)
    gain.gain.setValueAtTime(0.09 + (i / 7) * 0.08, at + 0.04)
  }
  gain.gain.linearRampToValueAtTime(0.0001, now + seconds + 0.02)
  osc.connect(gain).connect(ctx.destination)
  osc.start(now)
  osc.stop(now + seconds + 0.05)
}

/** The light slamming on: a heavy thunk and a burst of electrical crackle. */
export function playSnapOn(): void {
  const ctx = ready()
  if (!ctx) return
  const now = ctx.currentTime
  const thump = ctx.createOscillator()
  thump.type = 'sine'
  thump.frequency.setValueAtTime(130, now)
  thump.frequency.exponentialRampToValueAtTime(38, now + 0.28)
  const thumpGain = ctx.createGain()
  thumpGain.gain.setValueAtTime(0.5, now)
  thumpGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.32)
  thump.connect(thumpGain).connect(ctx.destination)
  thump.start(now)
  thump.stop(now + 0.35)

  const crackle = noise(ctx, 0.25)
  const filter = ctx.createBiquadFilter()
  filter.type = 'highpass'
  filter.frequency.value = 2500
  const crackleGain = ctx.createGain()
  crackleGain.gain.setValueAtTime(0.22, now)
  crackleGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.22)
  crackle.connect(filter).connect(crackleGain).connect(ctx.destination)
  crackle.start(now)
}

/** Caught moving: a harsh falling buzz with static. */
export function playAlert(): void {
  const ctx = ready()
  if (!ctx) return
  const now = ctx.currentTime
  const buzz = ctx.createOscillator()
  buzz.type = 'square'
  buzz.frequency.setValueAtTime(880, now)
  buzz.frequency.exponentialRampToValueAtTime(110, now + 0.7)
  const buzzGain = ctx.createGain()
  buzzGain.gain.setValueAtTime(0.16, now)
  buzzGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.75)
  buzz.connect(buzzGain).connect(ctx.destination)
  buzz.start(now)
  buzz.stop(now + 0.8)

  const hiss = noise(ctx, 0.7)
  const hissGain = ctx.createGain()
  hissGain.gain.setValueAtTime(0.14, now)
  hissGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.7)
  hiss.connect(hissGain).connect(ctx.destination)
  hiss.start(now)
}

/** Reaching the door: two rising chimes. */
export function playExtract(): void {
  const ctx = ready()
  if (!ctx) return
  const now = ctx.currentTime
  ;[523, 784].forEach((frequency, i) => {
    const osc = ctx.createOscillator()
    osc.type = 'triangle'
    osc.frequency.value = frequency
    const gain = ctx.createGain()
    const at = now + i * 0.16
    gain.gain.setValueAtTime(0.0001, at)
    gain.gain.exponentialRampToValueAtTime(0.25, at + 0.02)
    gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.6)
    osc.connect(gain).connect(ctx.destination)
    osc.start(at)
    osc.stop(at + 0.65)
  })
}
