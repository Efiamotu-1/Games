import { seededRandom } from '../../shared/random'
import { sceneFor, scenePool } from './scenes'
import type { SceneBatch } from './scenes'
import type { SceneSpec } from './sceneSpec'

export const ROUNDS = 5
/** How the seconds of a round divide. The incident replays in the debrief, so the debrief matches its length. */
export const INCIDENT_SECONDS = 7
export const INTERROGATION_SECONDS = 15
export const DEBRIEF_SECONDS = 7
export const PHASE_SECONDS = { incident: INCIDENT_SECONDS, interrogation: INTERROGATION_SECONDS, debrief: DEBRIEF_SECONDS } as const
export type Phase = keyof typeof PHASE_SECONDS
export const PHASE_ORDER: Phase[] = ['incident', 'interrogation', 'debrief']
export const ROUND_SECONDS = INCIDENT_SECONDS + INTERROGATION_SECONDS + DEBRIEF_SECONDS
/** In a room, how long players get to read the briefing before the first incident. */
export const BRIEFING_SECONDS = 20

export const QUESTIONS_PER_ROUND = 3
/** In solo, a round is passed with this many right answers, and passing keeps the streak alive. */
export const PASS_MARK = 2
export const CORRECT_POINTS = 100
/** Extra for answering fast: all of it for an instant answer, none at the buzzer. */
export const SPEED_POINTS = 100

/* -------------------------------- The incident -------------------------------- */

export interface Color {
  name: string
  hex: string
}

export const CRATE_COLORS: Color[] = [
  { name: 'Red', hex: '#e5383b' },
  { name: 'Blue', hex: '#2f6fed' },
  { name: 'Yellow', hex: '#f2c230' },
  { name: 'Green', hex: '#2fbf71' },
  { name: 'Purple', hex: '#9b5de5' },
  { name: 'Orange', hex: '#f77f00' },
]
export const TRUCK_COLORS: Color[] = [...CRATE_COLORS, { name: 'White', hex: '#e9edf2' }]

/** Seconds a crate takes to fall, and how high it drops from. */
export const FALL_SECONDS = 1.2
export const DROP_HEIGHT = 7
/** The truck crosses from -TRUCK_REACH to +TRUCK_REACH (or the other way), in metres. */
export const TRUCK_REACH = 13

export interface Incident {
  truck: { color: Color; /** +1 drives left to right as the player sees it. */ direction: 1 | -1; start: number; duration: number }
  headlights: { flashes: number; start: number; period: number; on: number }
  siren: { chirps: number; start: number; period: number; on: number }
  crates: { color: Color; /** When it is released. It lands FALL_SECONDS later. */ at: number; x: number; z: number; spin: number }[]
  code: { digits: string; start: number; duration: number }
}

/** The micro-event a seed plays out. Everything on screen, and every question, comes from this one object. */
export function makeIncident(seed: number): Incident {
  const random = seededRandom(seed)
  const int = (min: number, max: number) => min + Math.floor(random() * (max - min + 1))
  const range = (min: number, max: number) => min + random() * (max - min)

  const direction = random() < 0.5 ? 1 : -1
  const truckColor = TRUCK_COLORS[int(0, TRUCK_COLORS.length - 1)]
  const headlights = { flashes: int(2, 5), start: range(1.1, 1.5), period: 0.42, on: 0.2 }
  const siren = { chirps: int(2, 4), start: range(3.5, 3.9), period: 0.5, on: 0.22 }

  // Distinct colours, released at least 0.8s apart so each landing can be told from the last.
  const count = int(2, 4)
  const palette = [...CRATE_COLORS]
  const colors: Color[] = []
  for (let i = 0; i < count; i++) colors.push(palette.splice(int(0, palette.length - 1), 1)[0])
  let at = range(0.8, 1.2)
  const crates = colors.map((color, i) => {
    const crate = {
      color,
      at,
      x: count === 1 ? 0 : -1.8 + (i * 3.6) / (count - 1) + range(-0.2, 0.2),
      z: range(-1.1, 0.5),
      spin: range(-0.6, 0.6),
    }
    at += range(0.8, 1.15)
    return crate
  })

  const code = { digits: String(int(100, 999)), start: range(1.2, 5.4), duration: 0.9 }
  return { truck: { color: truckColor, direction, start: 0.2, duration: 6.6 }, headlights, siren, crates, code }
}

/* ---- What is happening at time t (seconds into the incident) ---- */

export const truckX = (inc: Incident, t: number): number => {
  const progress = Math.min(1, Math.max(0, (t - inc.truck.start) / inc.truck.duration))
  return inc.truck.direction * (-TRUCK_REACH + 2 * TRUCK_REACH * progress)
}

export const headlightsOn = (inc: Incident, t: number): boolean => {
  const { flashes, start, period, on } = inc.headlights
  for (let i = 0; i < flashes; i++) if (t >= start + i * period && t < start + i * period + on) return true
  return false
}

/** Which siren chirp is sounding, counting from 0, or -1 between chirps. */
export const sirenChirp = (inc: Incident, t: number): number => {
  const { chirps, start, period, on } = inc.siren
  for (let i = 0; i < chirps; i++) if (t >= start + i * period && t < start + i * period + on) return i
  return -1
}

export const codeVisible = (inc: Incident, t: number): boolean => t >= inc.code.start && t < inc.code.start + inc.code.duration

/** A crate's height above the ground: falling, then a small bounce, then at rest. Null before it is released. */
export function crateHeight(at: number, t: number): number | null {
  const fall = t - at
  if (fall < 0) return null
  if (fall < FALL_SECONDS) return DROP_HEIGHT * (1 - (fall / FALL_SECONDS) ** 2)
  const u = fall - FALL_SECONDS
  return u < 0.4 ? 0.22 * Math.sin((Math.PI * u) / 0.4) * (1 - u / 0.4) : 0
}

export type SoundKind = 'chirp' | 'thud' | 'beep'

/** Moments worth a sound, in order. */
export function soundCues(inc: Incident): { t: number; kind: SoundKind }[] {
  const cues: { t: number; kind: SoundKind }[] = []
  for (let i = 0; i < inc.siren.chirps; i++) cues.push({ t: inc.siren.start + i * inc.siren.period, kind: 'chirp' })
  for (const crate of inc.crates) cues.push({ t: crate.at + FALL_SECONDS, kind: 'thud' })
  cues.push({ t: inc.code.start, kind: 'beep' })
  return cues.sort((a, b) => a.t - b.t)
}

/* -------------------------------- The questions -------------------------------- */

export type QuestionKind = 'headlights' | 'siren' | 'crateCount' | 'truckColor' | 'firstCrate' | 'lastCrate' | 'direction' | 'code'

export interface Question {
  kind: QuestionKind
  text: string
  /** Four answers. */
  options: string[]
  /** Index into options. */
  correct: number
}

interface Fact {
  text: string
  answer: string
  /** Wrong answers to draw from. May include the answer. */
  pool: string[]
}

function around(n: number, spread: number): string[] {
  const values: string[] = []
  for (let v = Math.max(1, n - spread); v <= n + spread; v++) if (v !== n) values.push(String(v))
  return values
}

/**
 * Codes that look like the real one: two digits swapped, the whole code reversed, or one digit changed. There are
 * always plenty, even for a code like 999.
 */
function lookalikes(digits: string): string[] {
  const codes = new Set<string>()
  const swap = (i: number, j: number) => {
    const d = digits.split('')
    ;[d[i], d[j]] = [d[j], d[i]]
    return d.join('')
  }
  codes.add(swap(0, 1)).add(swap(1, 2)).add(swap(0, 2)).add([...digits].reverse().join(''))
  for (let i = 0; i < 3; i++) {
    for (let step = 1; step <= 9; step++) {
      const d = digits.split('')
      d[i] = String((Number(d[i]) + step) % 10)
      codes.add(d.join(''))
    }
  }
  return [...codes].filter((c) => c !== digits && c[0] !== '0')
}

function facts(inc: Incident, scene: SceneSpec): Record<QuestionKind, Fact> {
  const first = inc.crates[0].color.name
  const last = inc.crates[inc.crates.length - 1].color.name
  return {
    headlights: { text: `How many times did the ${scene.vehicle.noun}'s headlights flash?`, answer: String(inc.headlights.flashes), pool: around(inc.headlights.flashes, 3) },
    siren: { text: `How many times did the ${scene.signal.noun} ${scene.signal.verb}?`, answer: String(inc.siren.chirps), pool: around(inc.siren.chirps, 3) },
    crateCount: { text: `How many ${scene.cargo.plural} fell?`, answer: String(inc.crates.length), pool: around(inc.crates.length, 3) },
    truckColor: { text: `What color was the ${scene.vehicle.noun}?`, answer: inc.truck.color.name, pool: TRUCK_COLORS.map((c) => c.name) },
    firstCrate: { text: `What color was the FIRST ${scene.cargo.noun} to fall?`, answer: first, pool: CRATE_COLORS.map((c) => c.name) },
    lastCrate: { text: `What color was the LAST ${scene.cargo.noun} to fall?`, answer: last, pool: CRATE_COLORS.map((c) => c.name) },
    direction: {
      text: `Which way did the ${scene.vehicle.noun} drive?`,
      answer: inc.truck.direction === 1 ? 'Left to right' : 'Right to left',
      pool: ['Left to right', 'Right to left', 'Toward the camera', 'It stopped in the middle'],
    },
    code: { text: `What code appeared on the ${scene.display.noun}?`, answer: inc.code.digits, pool: lookalikes(inc.code.digits) },
  }
}

const KINDS: QuestionKind[] = ['headlights', 'siren', 'crateCount', 'truckColor', 'firstCrate', 'lastCrate', 'direction', 'code']

function shuffled<T>(items: T[], random: () => number): T[] {
  const a = [...items]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

/**
 * Three questions about what actually happened, with four answers each. The right answers sit in three different
 * slots, picked at random, so no letter is worth guessing.
 */
export function makeQuestions(inc: Incident, seed: number, scene: SceneSpec): Question[] {
  const random = seededRandom(seed ^ 0x5bd1e995)
  const all = facts(inc, scene)
  const kinds = shuffled(KINDS, random).slice(0, QUESTIONS_PER_ROUND)
  const slots = shuffled([0, 1, 2, 3], random)
  return kinds.map((kind, i) => {
    const fact = all[kind]
    const wrong = shuffled(
      fact.pool.filter((p) => p !== fact.answer),
      random,
    ).slice(0, 3)
    const options = [...wrong]
    options.splice(slots[i], 0, fact.answer)
    return { kind, text: fact.text, options, correct: slots[i] }
  })
}

/** Different rounds of one game get different incidents, all fixed by the game's seed. */
export function roundSeed(seed: number, round: number): number {
  return Math.imul(seed ^ Math.imul(round + 1, 0x9e3779b1), 0x85ebca6b) >>> 0
}

export interface Round {
  scene: SceneSpec
  incident: Incident
  questions: Question[]
}

/** Round `round` of the game with this seed: where it happens, what happens, and what is asked about it. */
export function makeRound(seed: number, round: number, pool: SceneSpec[] = scenePool([])): Round {
  const s = roundSeed(seed, round)
  const scene = sceneFor(pool, seed, round)
  const incident = makeIncident(s)
  return { scene, incident, questions: makeQuestions(incident, s, scene) }
}

/* -------------------------------- Scoring -------------------------------- */

export function pointsFor(correct: boolean, secondsLeft: number): number {
  if (!correct) return 0
  return CORRECT_POINTS + Math.round(SPEED_POINTS * Math.min(1, Math.max(0, secondsLeft / INTERROGATION_SECONDS)))
}

/** What one player did in one round. -1 means a question went unanswered. */
export interface RoundRecord {
  picks: number[]
  points: number[]
}

export const emptyRecord = (): RoundRecord => ({ picks: Array(QUESTIONS_PER_ROUND).fill(-1), points: Array(QUESTIONS_PER_ROUND).fill(0) })

export type Records = Record<number, RoundRecord>

export const recordScore = (record: RoundRecord | undefined): number => (record ? record.points.reduce((a, b) => a + b, 0) : 0)
export const totalScore = (records: Records): number => Object.values(records).reduce((sum, r) => sum + recordScore(r), 0)

export const correctCount = (record: RoundRecord | undefined, questions: Question[]): number =>
  record ? questions.filter((q, i) => record.picks[i] === q.correct).length : 0
export const roundPassed = (record: RoundRecord | undefined, questions: Question[]): boolean => correctCount(record, questions) >= PASS_MARK

/* -------------------------------- Rooms -------------------------------- */

export interface PhantomPayload {
  seed: number
  /** The AI-written scenes this game plays, pinned so every device loads the same ones. Absent: built-in scenes only. */
  batch?: SceneBatch
  /** Everyone's final score, written when the game ends. */
  totals?: Record<string, number>
}

export const newPhantomPayload = (): PhantomPayload => ({ seed: Math.floor(Math.random() * 2 ** 32) })

export function isPhantomPayload(value: unknown): value is PhantomPayload {
  return !!value && typeof value === 'object' && typeof (value as PhantomPayload).seed === 'number'
}

/** A player's saved state in a room. `seed` ties it to the game it belongs to. */
export interface PhantomProgress {
  seed: number
  score: number
  records: Records
}

export function isProgressFor(value: unknown, seed: number): value is PhantomProgress {
  return !!value && typeof value === 'object' && (value as PhantomProgress).seed === seed
}
