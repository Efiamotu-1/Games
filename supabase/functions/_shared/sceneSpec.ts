/**
 * A scene is the setting and story of one round. The AI writes these as plain data, and the 3D code builds them
 * from a fixed set of procedural pieces, so the AI can vary the setting, the story and the things in it but can
 * never produce anything the game can't draw or that isn't safe to show. Everything is checked by `parseScene`.
 *
 * The function that generates scenes checks them with these same rules, from an identical copy of this file at
 * supabase/functions/_shared/sceneSpec.ts. Change one, change both.
 */

export type Setting = 'rooftop' | 'dock' | 'platform'
export type VehicleKind = 'truck' | 'van' | 'tram'
export type CargoKind = 'crate' | 'barrel' | 'suitcase' | 'parcel'
export type DisplayKind = 'vending' | 'board'
export type SignalKind = 'siren' | 'horn' | 'alarm'

export const SETTINGS: Setting[] = ['rooftop', 'dock', 'platform']
export const CARGO_KINDS: CargoKind[] = ['crate', 'barrel', 'suitcase', 'parcel']
export const DISPLAY_KINDS: DisplayKind[] = ['vending', 'board']
export const SIGNAL_KINDS: SignalKind[] = ['siren', 'horn', 'alarm']
/** What each setting can drive through it. Trams run on rails, so only the platform has one. */
export const VEHICLES_FOR: Record<Setting, VehicleKind[]> = {
  rooftop: ['truck', 'van'],
  dock: ['truck', 'van'],
  platform: ['tram'],
}
/** The sound words a signal can make, used in "How many times did the siren ___?" */
export const SIGNAL_VERBS = ['chirp', 'honk', 'beep', 'ring', 'wail', 'buzz'] as const

export interface SceneSpec {
  id: string
  setting: Setting
  /** Where this is, shown on screen. */
  title: string
  /** What is going on, shown as the incident starts. */
  blurb: string
  /** What the detective says to open the questioning. */
  detective: string
  palette: {
    /** The colour of the main light. */
    key: string
    /** The colour of glowing signs and displays. */
    accent: string
    /** Fog density: higher is thicker. */
    haze: number
    /** The sky and fog colour, which sets the time of day: near-black for midnight, grey-blue for dusk or overcast. */
    sky: string
    /** How bright the general light is, 0.8 to 3.5. */
    ambient: number
  }
  vehicle: { kind: VehicleKind; /** e.g. "delivery van", for "What color was the delivery van?" */ noun: string }
  cargo: { kind: CargoKind; noun: string; plural: string }
  display: { kind: DisplayKind; noun: string; /** What it shows when no code is up. */ idle: string }
  signal: { kind: SignalKind; noun: string; verb: string }
}

const DEFAULT_PALETTE: Record<Setting, SceneSpec['palette']> = {
  rooftop: { key: '#ffd7a0', accent: '#ff4fa3', haze: 0.045, sky: '#070b14', ambient: 1.6 },
  dock: { key: '#ffb45c', accent: '#3dd6ff', haze: 0.06, sky: '#070d14', ambient: 1.6 },
  platform: { key: '#dfe9ff', accent: '#ffd23f', haze: 0.04, sky: '#0a0c10', ambient: 2.2 },
}

export const HAZE_RANGE = { min: 0.03, max: 0.075 }
export const AMBIENT_RANGE = { min: 0.8, max: 3.5 }

/* -------------------------------- Cleaning -------------------------------- */

/** Letters, digits, spaces and a little punctuation, on one line, no longer than `max`. Null if nothing is left. */
function text(value: unknown, max: number): string | null {
  if (typeof value !== 'string') return null
  const cleaned = value
    .replace(/\p{Cc}/gu, ' ')
    .replace(/[^\p{L}\p{N} .,'’:;!?&()/#-]/gu, '')
    .replace(/\s+/g, ' ')
    .trim()
  return cleaned.length >= 2 && cleaned.length <= max ? cleaned : null
}

/** A short lowercase noun phrase, used inside a question. */
function noun(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const cleaned = value.trim().toLowerCase().replace(/\s+/g, ' ')
  return /^[a-z][a-z' -]{2,23}$/.test(cleaned) ? cleaned : null
}

function color(value: unknown, fallback: string): string {
  return typeof value === 'string' && /^#[0-9a-fA-F]{6}$/.test(value) ? value.toLowerCase() : fallback
}

function oneOf<T extends string>(value: unknown, allowed: readonly T[]): T | null {
  return typeof value === 'string' && (allowed as readonly string[]).includes(value) ? (value as T) : null
}

const plural = (word: string): string => (/(s|x|ch|sh)$/.test(word) ? `${word}es` : `${word}s`)

/** The display text shown when no code is up: capital letters and digits, short enough for the sign. */
function idleText(value: unknown, fallback: string): string {
  const cleaned = typeof value === 'string' ? value.toUpperCase().replace(/[^A-Z0-9 ]/g, '').trim() : ''
  return cleaned.length >= 2 && cleaned.length <= 10 ? cleaned : fallback
}

/**
 * Turns anything (a database row, a model's output) into a scene the game can safely build, or null when it is not
 * worth using. Small mistakes are repaired rather than rejected: a bad colour becomes the setting's default, a
 * vehicle the setting can't have becomes one it can. Nothing here can be an unknown kind or unbounded text.
 */
export function parseScene(raw: unknown, id: string): SceneSpec | null {
  if (!raw || typeof raw !== 'object') return null
  const r = raw as Record<string, any>
  const setting = oneOf(r.setting, SETTINGS)
  const title = text(r.title, 40)
  const blurb = text(r.blurb, 220)
  const detective = text(r.detective, 140)
  if (!setting || !title || !blurb || !detective) return null

  const vehicleNoun = noun(r.vehicle?.noun)
  const cargoNoun = noun(r.cargo?.noun)
  const displayNoun = noun(r.display?.noun)
  const signalNoun = noun(r.signal?.noun)
  if (!vehicleNoun || !cargoNoun || !displayNoun || !signalNoun) return null

  const allowed = VEHICLES_FOR[setting]
  const vehicleKind = oneOf(r.vehicle?.kind, allowed) ?? allowed[0]
  const displayKind = oneOf(r.display?.kind, DISPLAY_KINDS) ?? 'vending'
  const palette = DEFAULT_PALETTE[setting]
  const haze = Number(r.palette?.haze)
  const ambient = Number(r.palette?.ambient)

  return {
    id,
    setting,
    title,
    blurb,
    detective,
    palette: {
      key: color(r.palette?.key, palette.key),
      accent: color(r.palette?.accent, palette.accent),
      haze: Number.isFinite(haze) ? Math.min(HAZE_RANGE.max, Math.max(HAZE_RANGE.min, haze)) : palette.haze,
      sky: color(r.palette?.sky, palette.sky),
      ambient: Number.isFinite(ambient) ? Math.min(AMBIENT_RANGE.max, Math.max(AMBIENT_RANGE.min, ambient)) : palette.ambient,
    },
    vehicle: { kind: vehicleKind, noun: vehicleNoun },
    cargo: {
      kind: oneOf(r.cargo?.kind, CARGO_KINDS) ?? 'crate',
      noun: cargoNoun,
      plural: noun(r.cargo?.plural) ?? plural(cargoNoun),
    },
    display: { kind: displayKind, noun: displayNoun, idle: idleText(r.display?.idle, displayKind === 'vending' ? 'ICE COLD' : 'READY') },
    signal: {
      kind: oneOf(r.signal?.kind, SIGNAL_KINDS) ?? 'siren',
      noun: signalNoun,
      verb: oneOf(r.signal?.verb, SIGNAL_VERBS) ?? 'chirp',
    },
  }
}
