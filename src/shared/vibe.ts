/**
 * A "vibe": how a room's screen looks and is laid out for a theme. A model proposes one (colours, emoji, a layout
 * and two lines of flavour text); this file decides what is allowed. The model only ever picks values, never
 * writes markup or code, and everything is checked and corrected here so a strange answer can't make a screen
 * unreadable.
 */

export const LAYOUTS = ['list', 'cards', 'bubbles'] as const
export type Layout = (typeof LAYOUTS)[number]

export interface Vibe {
  /** One to three emoji for the theme. */
  emoji: string[]
  /** Highlights: selected answers, bars. Always bright enough to see on the background. */
  accent: string
  accent2: string
  /** The background, a gradient from one to the other. Always dark enough for white text. */
  bg1: string
  bg2: string
  layout: Layout
  /** A short line shown while voting. */
  voteLine: string
  /** A short line shown on the results. */
  revealLine: string
}

export const DEFAULT_ACCENT = '#a78bfa'

const HEX = /^#[0-9a-f]{6}$/i
const EMOJI = /^\p{Extended_Pictographic}(\u200d\p{Extended_Pictographic}|\ufe0f|\p{Emoji_Modifier})*$/u

function rgb(hex: string): [number, number, number] {
  return [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as [number, number, number]
}

function toHex([r, g, b]: [number, number, number]): string {
  return '#' + [r, g, b].map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('')
}

/** Brightness from 0 (black) to 1 (white). */
function luminance(hex: string): number {
  const [r, g, b] = rgb(hex).map((v) => {
    const s = v / 255
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

/** Blends `hex` towards `target` by `amount` (0 to 1). */
function mix(hex: string, target: [number, number, number], amount: number): string {
  const c = rgb(hex)
  return toHex(c.map((v, i) => v + (target[i] - v) * amount) as [number, number, number])
}

/** Darkens until the background is dark enough for white text. */
function darkBackground(hex: string): string {
  let out = hex
  for (let i = 0; i < 12 && luminance(out) > 0.03; i++) out = mix(out, [0, 0, 0], 0.25)
  return out
}

/** Lightens until the colour stands out against the dark background. */
function brightAccent(hex: string): string {
  let out = hex
  for (let i = 0; i < 12 && luminance(out) < 0.3; i++) out = mix(out, [255, 255, 255], 0.2)
  return out
}

const line = (value: unknown, max: number): string => (typeof value === 'string' ? value.replace(/\s+/g, ' ').trim().slice(0, max) : '')

/** Turns whatever came from the server into a safe vibe, or null if there is nothing usable. */
export function sanitizeVibe(value: unknown): Vibe | null {
  if (!value || typeof value !== 'object') return null
  const v = value as Record<string, unknown>
  const color = (x: unknown) => (typeof x === 'string' && HEX.test(x.trim()) ? x.trim().toLowerCase() : null)
  const accent = color(v.accent)
  const accent2 = color(v.accent2) ?? accent
  const bg1 = color(v.bg1)
  const bg2 = color(v.bg2) ?? bg1
  if (!accent || !accent2 || !bg1 || !bg2) return null
  const emoji = (Array.isArray(v.emoji) ? v.emoji : []).filter((e): e is string => typeof e === 'string' && EMOJI.test(e.trim())).map((e) => e.trim()).slice(0, 3)
  return {
    emoji: emoji.length ? emoji : ['✨'],
    accent: brightAccent(accent),
    accent2: brightAccent(accent2),
    bg1: darkBackground(bg1),
    bg2: darkBackground(bg2),
    layout: (LAYOUTS as readonly unknown[]).includes(v.layout) ? (v.layout as Layout) : 'list',
    voteLine: line(v.voteLine, 70),
    revealLine: line(v.revealLine, 70),
  }
}
