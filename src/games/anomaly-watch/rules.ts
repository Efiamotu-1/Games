import { seededRandom } from '../../shared/random'

export const SHIFTS = 10
export const PHASE_SECONDS = { patrol: 8, glitch: 3, report: 20, debrief: 8 } as const
/** In a room, how long players get to read the briefing before the first patrol begins. */
export const BRIEFING_SECONDS = 20
export type Phase = keyof typeof PHASE_SECONDS
export const PHASE_ORDER: Phase[] = ['patrol', 'glitch', 'report', 'debrief']
export const SHIFT_SECONDS = PHASE_ORDER.reduce((sum, phase) => sum + PHASE_SECONDS[phase], 0)

export const BATTERY_BARS = 3
/** This many false reports in one shift locks reporting until the next. */
export const MAX_STRIKES = 3
/** Chance that a shift after the first has nothing wrong with it. */
const CLEAR_CHANCE = 0.2

export const TAG_POINTS = 100
export const CLEAR_POINTS = 150
/** Per second left in the report phase, so a quick report is worth up to about as much as the tag itself. */
export const SPEED_POINTS_PER_SECOND = 5
export const PERFECT_BONUS = 50
export const STRIKE_PENALTY = 75

/** What a room stores: the seed every device turns into the same ten shifts. */
export interface AnomalyPayload {
  seed: number
  /** Final scores per player id, written when the game ends. */
  totals?: Record<string, number>
}

export const newAnomalyPayload = (): AnomalyPayload => ({ seed: Math.floor(Math.random() * 2 ** 32) })

export function isAnomalyPayload(value: unknown): value is AnomalyPayload {
  return !!value && typeof value === 'object' && typeof (value as AnomalyPayload).seed === 'number'
}

/* -------------------------------- Anomalies ------------------------------- */

interface AnomalyKind {
  label: string
  /** 1 is obvious, 3 is subtle. Harder kinds unlock on later shifts. */
  tier: 1 | 2 | 3
  /** How many different versions exist, e.g. which cone floats. */
  variants: number
  /** Things this mutation touches. Two anomalies in one shift never share any. */
  claims: (variant: number) => string[]
}

export const ANOMALIES = {
  'vending-blood': { label: 'Vending machine turned blood red', tier: 1, variants: 1, claims: () => ['vending'] },
  'cone-extra': { label: 'A fourth traffic cone appeared', tier: 1, variants: 1, claims: () => ['cone-count'] },
  'cone-float': { label: 'A cone is floating', tier: 1, variants: 3, claims: (v) => [`cone-${v}`] },
  'dumpster-gone': { label: 'The dumpster vanished', tier: 1, variants: 1, claims: () => ['dumpster'] },
  'lamp-green': { label: 'The streetlamp turned green', tier: 1, variants: 1, claims: () => ['lamp'] },
  'shadow-figure': { label: 'Someone is standing in the fog', tier: 1, variants: 3, claims: () => ['figure'] },
  'clock-reverse': { label: 'The camera clock is running backward', tier: 1, variants: 1, claims: () => ['clock'] },
  'cone-gone': { label: 'A cone is missing', tier: 2, variants: 3, claims: (v) => ['cone-count', `cone-${v}`] },
  'cone-tipped': { label: 'A cone tipped over', tier: 2, variants: 3, claims: (v) => [`cone-${v}`] },
  'pallet-gone': { label: 'The wooden pallet vanished', tier: 2, variants: 1, claims: () => ['pallet'] },
  'pallet-upright': { label: 'The pallet is standing upright', tier: 2, variants: 1, claims: () => ['pallet'] },
  'dumpster-open': { label: 'The dumpster lid is open', tier: 2, variants: 1, claims: () => ['dumpster'] },
  'vending-sign': { label: 'The vending sign changed', tier: 2, variants: 1, claims: () => ['vending'] },
  'stop-gone': { label: 'A wheel stop is missing', tier: 2, variants: 3, claims: (v) => [`stop-${v}`] },
  'stop-turned': { label: 'A wheel stop is crooked', tier: 3, variants: 3, claims: (v) => [`stop-${v}`] },
  'dumpster-moved': { label: 'The dumpster moved', tier: 3, variants: 1, claims: () => ['dumpster'] },
  'vending-shelf': { label: 'A vending shelf is empty', tier: 3, variants: 4, claims: () => ['vending'] },
} satisfies Record<string, Omit<AnomalyKind, 'claims'> & { claims: (variant: number) => string[] }>

export type AnomalyId = keyof typeof ANOMALIES

export interface Anomaly {
  id: AnomalyId
  variant: number
}

/** Anomaly count range and hardest tier for a shift (1-based). */
function difficulty(shift: number): { min: number; max: number; tier: number } {
  if (shift <= 3) return { min: 1, max: 1, tier: shift === 1 ? 1 : 2 }
  if (shift <= 6) return { min: 1, max: 2, tier: 2 }
  return { min: 2, max: 3, tier: 3 }
}

/** The anomalies for one shift. Pure: equal inputs give equal plans on every device. */
export function planShift(seed: number, shift: number): Anomaly[] {
  const random = seededRandom((seed ^ Math.imul(shift, 0x9e3779b1)) >>> 0)
  const int = (n: number) => Math.floor(random() * n)

  if (shift > 1 && random() < CLEAR_CHANCE) return []

  const { min, max, tier } = difficulty(shift)
  const count = min + int(max - min + 1)
  const pool = (Object.keys(ANOMALIES) as AnomalyId[]).filter((id) => ANOMALIES[id].tier <= tier)

  const plan: Anomaly[] = []
  const claimed = new Set<string>()
  while (plan.length < count && pool.length > 0) {
    const [id] = pool.splice(int(pool.length), 1)
    const variant = int(ANOMALIES[id].variants)
    const claims = ANOMALIES[id].claims(variant)
    if (claims.some((c) => claimed.has(c))) continue
    claims.forEach((c) => claimed.add(c))
    plan.push({ id, variant })
  }
  return plan
}

/* --------------------------------- Scoring -------------------------------- */

/** One player's actions in one shift. */
export interface ShiftRecord {
  /** Indexes into the shift's plan. */
  found: number[]
  strikes: number
  clearCalled: boolean
  /** Points from tags and a correct all clear, including speed bonuses. */
  earned: number
}

export const EMPTY_RECORD: ShiftRecord = { found: [], strikes: 0, clearCalled: false, earned: 0 }

export type Report =
  /** A crosshair tag: the plan index hit, or null for a miss. */
  | { kind: 'tag'; index: number | null }
  | { kind: 'clock' }
  | { kind: 'clear' }

export type Outcome = 'found' | 'clear' | 'false' | 'ignored'

export function isLocked(record: ShiftRecord, plan: Anomaly[]): boolean {
  return record.strikes >= MAX_STRIKES || (plan.length === 0 && record.clearCalled)
}

export function applyReport(
  record: ShiftRecord,
  plan: Anomaly[],
  report: Report,
  secondsLeft: number,
): { record: ShiftRecord; outcome: Outcome } {
  const ignored = { record, outcome: 'ignored' as const }
  if (isLocked(record, plan)) return ignored

  const speed = Math.round(Math.max(0, secondsLeft) * SPEED_POINTS_PER_SECOND)
  const strike = (extra?: Partial<ShiftRecord>) => ({
    record: { ...record, ...extra, strikes: record.strikes + 1 },
    outcome: 'false' as const,
  })

  if (report.kind === 'clear') {
    // All clear contradicts an anomaly already found, and can only be called once.
    if (record.clearCalled || record.found.length > 0) return ignored
    if (plan.length > 0) return strike({ clearCalled: true })
    return { record: { ...record, clearCalled: true, earned: record.earned + CLEAR_POINTS + speed }, outcome: 'clear' }
  }

  const clockIndex = plan.findIndex((a) => a.id === 'clock-reverse')
  const index = report.kind === 'clock' ? (clockIndex < 0 ? null : clockIndex) : report.index
  if (index === null) return strike()
  if (record.found.includes(index)) return ignored
  return {
    record: { ...record, found: [...record.found, index], earned: record.earned + TAG_POINTS + speed },
    outcome: 'found',
  }
}

/** Everything wrong was found, or a clear lot was correctly reported clear. */
export function isComplete(record: ShiftRecord, plan: Anomaly[]): boolean {
  return plan.length === 0 ? record.clearCalled : record.found.length === plan.length
}

/** A shift is passed if it was completed; failing one costs a battery bar in solo. */
export function isPassed(record: ShiftRecord, plan: Anomaly[]): boolean {
  return isComplete(record, plan) && record.strikes < MAX_STRIKES
}

export function shiftScore(record: ShiftRecord, plan: Anomaly[]): number {
  const bonus = isComplete(record, plan) && record.strikes === 0 ? PERFECT_BONUS : 0
  return Math.max(0, record.earned + bonus - record.strikes * STRIKE_PENALTY)
}

/** Records keyed by shift number. */
export type Records = Record<number, ShiftRecord>

export function totalScore(seed: number, records: Records): number {
  return Object.entries(records).reduce(
    (sum, [shift, record]) => sum + shiftScore(record, planShift(seed, Number(shift))),
    0,
  )
}
