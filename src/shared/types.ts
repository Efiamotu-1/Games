export interface Player {
  id: string
  nickname: string
  color: string
  isHost: boolean
  /** Has the host's controls too, so the room isn't stuck when the host is away. */
  isCoHost?: boolean
  ready: boolean
  /** The host has muted them: they can read the room chat but not post. */
  muted?: boolean
  /** Joined after the game started and is not taking part yet. */
  waiting?: boolean
  /** Stays with the player's browser across rooms and rejoins, for the ranking. */
  deviceId?: string
  /** The scrambled code of their optional email. Takes priority over the browser in the ranking. */
  emailKey?: string
}

export interface Room {
  code: string
  gameId: string
  players: Player[]
  status: 'lobby' | 'in-game' | 'finished'
  passage: string | null
  roundPayload: unknown
  startedAt: number | null
  mode: Record<string, unknown>
  roundNumber: number
  eliminatedIds: string[]
}

export interface RaceProgress {
  playerId: string
  charsTyped: number
  wpm: number
  accuracy: number
  finished: boolean
  finishedAt: number | null
  result: RaceResult | null
}

export interface RaceResult {
  wpm: number
  rawWpm: number
  accuracyChar: number
  accuracyWord: number
  correctWords: number
  incorrectWords: number
  correctChars: number
  incorrectChars: number
  durationSeconds: number
  backspaces: number
  correctionAttempts: number
  eliminated: boolean
}
