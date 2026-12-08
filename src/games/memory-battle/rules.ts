import { seededRandom } from '../../shared/random'

export type Kind = 'tiles' | 'numbers'
export const KINDS: { id: Kind; label: string; description: string }[] = [
  { id: 'tiles', label: 'Tiles', description: 'Watch the tiles light up, then tap them in the same order.' },
  { id: 'numbers', label: 'Numbers', description: 'A number flashes up. Type it back once it has gone.' },
]
export const LIVES_OPTIONS = [1, 2, 3] as const

export interface MemoryMode {
  kind: Kind
  lives: number
}

export const DEFAULT_MEMORY_MODE: MemoryMode = { kind: 'tiles', lives: 3 }

export function toMemoryMode(mode: Record<string, unknown>): MemoryMode {
  return {
    kind: mode.kind === 'numbers' ? 'numbers' : 'tiles',
    lives: (LIVES_OPTIONS as readonly number[]).includes(mode.lives as number) ? (mode.lives as number) : DEFAULT_MEMORY_MODE.lives,
  }
}

/** Nobody is expected to get here; it only stops the game being endless. */
export const MAX_LEVEL = 30
export const TILE_COUNT = 9

/** Level 1 is three items long, and each level adds one. */
export const lengthFor = (level: number) => level + 2

/**
 * The sequence for a level. Everyone with the same seed gets the same one. `tries` counts the misses at this level,
 * so a retry is a new sequence and can't be memorised by failing it.
 */
export function sequenceFor(seed: number, kind: Kind, level: number, tries: number): number[] {
  const random = seededRandom(seed + level * 1009 + tries * 7919)
  const range = kind === 'tiles' ? TILE_COUNT : 10
  const out: number[] = []
  while (out.length < lengthFor(level)) {
    const next = Math.floor(random() * range)
    // The same tile twice running is hard to see.
    if (kind === 'tiles' && next === out[out.length - 1]) continue
    out.push(next)
  }
  return out
}

export const TILE_ON_MS = 450
export const TILE_GAP_MS = 200
export const numberShowMs = (length: number) => 1000 + length * 450
/** Time to answer. Running out counts as a miss, so a player who walks away can't hold up the room. */
export const recallMs = (length: number) => 5000 + length * 1500

export interface RunState {
  /** Levels passed. The level being played is one more than this. */
  cleared: number
  mistakes: number
  /** Misses at the current level. */
  tries: number
  /** Total time spent answering, to separate players who got equally far. */
  timeMs: number
}

export const NEW_RUN: RunState = { cleared: 0, mistakes: 0, tries: 0, timeMs: 0 }

export function isRunOver(run: RunState, lives: number): boolean {
  return run.mistakes >= lives || run.cleared >= MAX_LEVEL
}

export function afterAttempt(run: RunState, correct: boolean, tookMs: number): RunState {
  const timeMs = run.timeMs + tookMs
  return correct
    ? { ...run, cleared: run.cleared + 1, tries: 0, timeMs }
    : { ...run, mistakes: run.mistakes + 1, tries: run.tries + 1, timeMs }
}

/** Higher is better: furthest first, then fewest misses, then quickest. */
export function runScore(run: RunState): number {
  return run.cleared * 1_000_000_000 - run.mistakes * 10_000_000 - Math.min(run.timeMs, 9_999_999)
}
