import { audio, noise } from './sound'

/**
 * Soft background music: short pieces that take turns, each for a few minutes. The Afro-fusion groove opens, then
 * the calm pieces and the other beats come in a new order every time round.
 * The chords of a piece repeat, but the melody over them is made up as it plays, so a long session doesn't hear the
 * same thing again and again. It is all made in the browser, so there are no audio files.
 */
const PIECE_SECONDS = 150
const LOOK_AHEAD_SECONDS = 1.5
const VOLUME = 0.5
/** While in a voice call, so people can be heard over it. */
const QUIET_VOLUME = 0.15
let quiet = false
const volume = () => (quiet ? QUIET_VOLUME : VOLUME)

interface Piece {
  barSeconds: number
  /** Chance of a melody note on each of the bar's four beats. */
  busy: number
  tone: OscillatorType
  /** Chords as MIDI note numbers (60 is middle C), each with the notes the melody may use over it. */
  bars: { chord: number[]; melody: number[] }[]
  /** A beat under the chords. */
  groove?: Groove
}

/** Which of a bar's sixteen steps (0 to 15) each part plays on. */
interface Groove {
  /** How late every other step lands, as a share of a step. */
  swing: number
  /** Where the upper notes of the chord are plucked. */
  stabs: number[]
  /** Bass or log drum: the step, and its pitch as a multiple of the chord's root. */
  bass: [number, number][]
  /** Extra bass hits in the last bar of each time round. */
  fill?: [number, number][]
  /** How far above its pitch a bass note starts. A big drop sounds like a log drum, a small one like a bass. */
  drop: number
  bassSeconds: number
  bassVolume: number
  kick: number[]
  rim: number[]
  shaker: number[]
  /** Steps in `shaker` that are louder. */
  accents: number[]
  melody: number[]
}

const bar = (chord: number[], melody: number[]) => ({ chord, melody })

export const PIECES: Piece[] = [
  // C major, easy-going
  { barSeconds: 4.8, busy: 0.65, tone: 'sine', bars: [
    bar([48, 55, 59, 64], [72, 74, 76, 79]), bar([45, 52, 55, 60], [69, 72, 76, 79]),
    bar([41, 48, 52, 57], [69, 72, 76, 77]), bar([43, 50, 55, 57], [69, 71, 74, 79]),
  ] },
  // D dorian, slower and dreamier
  { barSeconds: 5.8, busy: 0.45, tone: 'sine', bars: [
    bar([50, 53, 57, 64], [74, 76, 81, 84]), bar([43, 50, 55, 59], [71, 74, 79, 83]),
    bar([50, 57, 60, 65], [72, 77, 81, 84]), bar([45, 52, 55, 60], [72, 76, 79, 81]),
  ] },
  // G major, light and a bit brighter
  { barSeconds: 4.2, busy: 0.75, tone: 'triangle', bars: [
    bar([43, 50, 54, 59], [71, 74, 78, 79]), bar([40, 47, 50, 55], [71, 74, 76, 79]),
    bar([48, 52, 55, 59], [72, 76, 79, 83]), bar([50, 55, 57, 62], [74, 79, 81, 86]),
  ] },
  // F lydian, floating
  { barSeconds: 5.2, busy: 0.55, tone: 'sine', bars: [
    bar([41, 48, 52, 59], [71, 72, 76, 81]), bar([43, 50, 55, 59], [74, 79, 83, 86]),
    bar([40, 47, 50, 55], [71, 74, 79, 83]), bar([45, 52, 55, 60], [72, 76, 81, 84]),
  ] },
  // A minor, thoughtful
  { barSeconds: 4.6, busy: 0.6, tone: 'triangle', bars: [
    bar([45, 52, 59, 60], [71, 72, 76, 81]), bar([41, 48, 52, 57], [69, 72, 76, 81]),
    bar([48, 55, 59, 64], [71, 76, 79, 83]), bar([43, 50, 55, 59], [67, 71, 74, 79]),
  ] },
  // E flat, warm and very calm
  { barSeconds: 6.4, busy: 0.35, tone: 'sine', bars: [
    bar([39, 46, 50, 55], [70, 74, 75, 79]), bar([48, 51, 55, 58], [70, 75, 79, 82]),
    bar([44, 51, 55, 60], [72, 75, 79, 80]), bar([46, 53, 56, 63], [72, 75, 77, 82]),
  ] },
]

const every = (gap: number, from = 0) => Array.from({ length: Math.ceil((16 - from) / gap) }, (_, i) => from + i * gap)

const beat = (bpm: number, busy: number, groove: Groove, bars: Piece['bars']): Piece => ({ barSeconds: 240 / bpm, busy, tone: 'sine', groove, bars })

// Our own loops in the style of each kind of music. The first is Afro-fusion, which opens.
const AFRO = beat(104, 0.55, {
  swing: 0.16, stabs: [3, 6, 11], bass: [[0, 1], [3, 1], [6, 1.5], [10, 1], [13, 2]], fill: [[14, 1.5], [15, 1]],
  drop: 2.2, bassSeconds: 0.34, bassVolume: 0.11, kick: [0, 8], rim: [4, 7, 12], shaker: every(1), accents: every(4, 2), melody: [2, 5, 8, 11, 14],
}, [
  bar([50, 54, 57, 61], [73, 76, 78, 81]), bar([49, 52, 56, 59], [71, 73, 76, 80]),
  bar([47, 50, 54, 57], [69, 73, 74, 78]), bar([52, 57, 59, 62], [71, 74, 76, 81]),
])

const BEATS: Piece[] = [
  AFRO,
  // Reggaeton: the dembow rhythm
  beat(92, 0.45, {
    swing: 0, stabs: [2, 10], bass: [[0, 1], [6, 1], [8, 1], [14, 1.5]],
    drop: 1.3, bassSeconds: 0.3, bassVolume: 0.08, kick: [0, 4, 8, 12], rim: [3, 6, 11, 14], shaker: every(2), accents: [], melody: [0, 5, 8, 13],
  }, [
    bar([45, 52, 57, 60], [69, 72, 76, 81]), bar([41, 48, 53, 57], [69, 72, 77, 81]),
    bar([48, 52, 55, 60], [72, 76, 79, 84]), bar([43, 50, 55, 59], [71, 74, 79, 83]),
  ]),
  // Amapiano: a long log drum and jazzy chords
  beat(112, 0.35, {
    swing: 0.12, stabs: [2, 7, 10], bass: [[3, 1], [7, 1.5], [10, 1], [14, 1.2]], fill: [[12, 2], [15, 1.5]],
    drop: 2.5, bassSeconds: 0.45, bassVolume: 0.09, kick: [0, 4, 8, 12], rim: [12], shaker: every(2), accents: every(4, 2), melody: [1, 6, 11],
  }, [
    bar([41, 45, 48, 52], [72, 76, 77, 81]), bar([40, 43, 47, 50], [71, 74, 76, 79]),
    bar([38, 41, 45, 48], [69, 72, 77, 81]), bar([48, 52, 55, 59], [72, 76, 79, 83]),
  ]),
  // Dancehall: bouncy and bright
  beat(96, 0.55, {
    swing: 0.08, stabs: [2, 6, 10, 14], bass: [[0, 1], [3, 1], [8, 1], [11, 1.5]],
    drop: 1.4, bassSeconds: 0.3, bassVolume: 0.08, kick: [0, 8], rim: [3, 6, 11, 14], shaker: every(2), accents: [], melody: [4, 7, 12, 15],
  }, [
    bar([43, 50, 55, 59], [71, 74, 79, 83]), bar([48, 52, 55, 60], [72, 76, 79, 84]),
    bar([40, 47, 52, 55], [71, 76, 79, 83]), bar([50, 54, 57, 62], [74, 78, 81, 86]),
  ]),
  // Lo-fi hip hop: slow and laid back
  beat(78, 0.5, {
    swing: 0.28, stabs: [6], bass: [[0, 1], [7, 1], [10, 1.5]],
    drop: 1.15, bassSeconds: 0.5, bassVolume: 0.07, kick: [0, 10], rim: [4, 12], shaker: every(2), accents: [], melody: [2, 6, 9, 14],
  }, [
    bar([48, 52, 55, 59], [71, 74, 76, 79]), bar([45, 48, 52, 55], [72, 74, 76, 79]),
    bar([50, 53, 57, 60], [69, 72, 76, 77]), bar([43, 47, 50, 53], [71, 74, 77, 79]),
  ]),
]
PIECES.push(...BEATS)

const frequency = (note: number) => 440 * 2 ** ((note - 69) / 12)

function note(ctx: BaseAudioContext, out: AudioNode, type: OscillatorType, midi: number, at: number, seconds: number, volume: number, attack: number, detune = 0): void {
  const osc = ctx.createOscillator()
  osc.type = type
  osc.frequency.value = frequency(midi)
  osc.detune.value = detune
  const gain = ctx.createGain()
  gain.gain.setValueAtTime(0.0001, at)
  gain.gain.linearRampToValueAtTime(volume, at + attack)
  gain.gain.exponentialRampToValueAtTime(0.0001, at + seconds)
  osc.connect(gain).connect(out)
  osc.start(at)
  osc.stop(at + seconds + 0.05)
}

/** A short drum hit: a sine that drops quickly from `from` to `to` Hz. */
function thump(ctx: BaseAudioContext, out: AudioNode, from: number, to: number, at: number, seconds: number, volume: number): void {
  const osc = ctx.createOscillator()
  osc.frequency.setValueAtTime(from, at)
  osc.frequency.exponentialRampToValueAtTime(to, at + 0.07)
  const gain = ctx.createGain()
  gain.gain.setValueAtTime(0.0001, at)
  gain.gain.linearRampToValueAtTime(volume, at + 0.005)
  gain.gain.exponentialRampToValueAtTime(0.0001, at + seconds)
  osc.connect(gain).connect(out)
  osc.start(at)
  osc.stop(at + seconds + 0.05)
}

function shake(ctx: BaseAudioContext, out: AudioNode, at: number, volume: number): void {
  const source = noise(ctx, 0.06)
  const filter = ctx.createBiquadFilter()
  filter.type = 'highpass'
  filter.frequency.value = 6000
  const gain = ctx.createGain()
  gain.gain.setValueAtTime(0.0001, at)
  gain.gain.linearRampToValueAtTime(volume, at + 0.012)
  gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.06)
  source.connect(filter).connect(gain).connect(out)
  source.start(at)
}

/** One bar of the groove, counted in sixteen steps. Every other step lands a little late, for swing. */
function scheduleGroove(ctx: BaseAudioContext, out: AudioNode, piece: Piece, index: number, at: number): void {
  const { barSeconds, busy, bars } = piece
  const { chord, melody } = bars[index % bars.length]
  const groove = piece.groove!
  const step = barSeconds / 16
  const time = (i: number) => at + (i + (i % 2) * groove.swing) * step

  // A soft pad, with the upper notes plucked off the beat.
  for (const midi of chord) note(ctx, out, 'sine', midi, at, barSeconds + 0.4, 0.028, 0.25)
  for (const i of groove.stabs) {
    for (const midi of chord.slice(1)) note(ctx, out, 'triangle', midi + 12, time(i), 0.45, 0.009, 0.01)
  }

  const root = frequency(chord[0] - 12)
  const last = index % bars.length === bars.length - 1
  for (const [i, ratio] of last ? [...groove.bass, ...(groove.fill ?? [])] : groove.bass) {
    thump(ctx, out, root * ratio * groove.drop, root * ratio, time(i), groove.bassSeconds, groove.bassVolume)
  }

  for (const i of groove.kick) thump(ctx, out, 130, 48, time(i), 0.22, 0.12)
  for (const i of groove.rim) thump(ctx, out, 1700, 900, time(i), 0.05, 0.025)
  for (const i of groove.shaker) shake(ctx, out, time(i), groove.accents.includes(i) ? 0.03 : 0.012)

  for (const i of groove.melody) {
    if (Math.random() >= busy) continue
    note(ctx, out, 'sine', melody[Math.floor(Math.random() * melody.length)], time(i), 0.7, 0.03, 0.02)
  }
}

/** One bar of a piece, starting at `at`. Chords swell in and overlap the next, so there are no gaps. */
export function scheduleBar(ctx: BaseAudioContext, out: AudioNode, piece: Piece, index: number, at: number): void {
  if (piece.groove) return scheduleGroove(ctx, out, piece, index, at)
  const { barSeconds, busy, tone, bars } = piece
  const { chord, melody } = bars[index % bars.length]
  for (const midi of chord) {
    note(ctx, out, 'sine', midi, at, barSeconds + 1.6, 0.045, 1.4)
    note(ctx, out, 'triangle', midi, at, barSeconds + 1.2, 0.012, 1.8, 7)
  }
  const beat = barSeconds / 4
  for (let i = 0; i < 4; i++) {
    if (Math.random() >= busy) continue
    const midi = melody[Math.floor(Math.random() * melody.length)]
    // A triangle wave sounds louder than a sine, so it is played more softly.
    note(ctx, out, tone, midi, at + (i + 0.3) * beat, Math.min(2.2, beat * 1.8), tone === 'sine' ? 0.03 : 0.018, 0.04)
  }
}

/** Every piece in a shuffled order, not starting with the one just heard. */
export function shuffledPieces(last?: Piece): Piece[] {
  const order = [...PIECES]
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[order[i], order[j]] = [order[j], order[i]]
  }
  if (order[0] === last) order.push(order.shift()!)
  return order
}

let timer: number | undefined
let master: GainNode | null = null

export function startMusic(): void {
  if (timer !== undefined) return
  let queue = [AFRO, ...shuffledPieces().filter((p) => p !== AFRO)]
  let piece = queue.shift()!
  let index = 0
  let played = 0
  let nextAt = 0
  const tick = () => {
    // Nothing until the browser lets audio play, and nothing while the tab is out of sight.
    const ctx = audio()
    if (!ctx || document.hidden) return
    if (!master) {
      master = ctx.createGain()
      master.gain.setValueAtTime(0.0001, ctx.currentTime)
      master.gain.linearRampToValueAtTime(volume(), ctx.currentTime + 1)
      master.connect(ctx.destination)
    }
    if (nextAt < ctx.currentTime) nextAt = ctx.currentTime + 0.05
    while (nextAt < ctx.currentTime + LOOK_AHEAD_SECONDS) {
      scheduleBar(ctx, master, piece, index++, nextAt)
      nextAt += piece.barSeconds
      played += piece.barSeconds
      // Move on once this piece has had its turn, at the end of its chords.
      if (played >= PIECE_SECONDS && index % piece.bars.length === 0) {
        if (queue.length === 0) queue = shuffledPieces(piece)
        piece = queue.shift()!
        index = 0
        played = 0
      }
    }
  }
  timer = window.setInterval(tick, 250)
}

export function setMusicQuiet(on: boolean): void {
  quiet = on
  if (!master) return
  const now = master.context.currentTime
  master.gain.cancelScheduledValues(now)
  master.gain.setValueAtTime(master.gain.value, now)
  master.gain.linearRampToValueAtTime(volume(), now + 0.5)
}

/** Fades out and lets go of whatever was still to play. */
export function stopMusic(): void {
  window.clearInterval(timer)
  timer = undefined
  const fading = master
  master = null
  if (!fading) return
  const now = fading.context.currentTime
  fading.gain.cancelScheduledValues(now)
  fading.gain.setValueAtTime(fading.gain.value, now)
  fading.gain.linearRampToValueAtTime(0.0001, now + 0.3)
  window.setTimeout(() => fading.disconnect(), 400)
}
