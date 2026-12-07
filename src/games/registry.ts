import { lazy, type ComponentType } from 'react'
import TypingWarsGame from './typing-wars/TypingWarsGame'
import MultiplayerRace from './typing-wars/MultiplayerRace'
import TypingWarsModePicker from './typing-wars/TypingWarsModePicker'
import { startTypingRace } from './typing-wars/raceStart'
import { DEFAULT_RACE_MODE } from './typing-wars/types'
import CategoriesSolo from './categories/CategoriesSolo'
import MultiplayerCategories from './categories/MultiplayerCategories'
import CategoriesModePicker from './categories/CategoriesModePicker'
import { getRandomPrompt, type CategoryPrompt } from './categories/wordBank'
import { startCategoriesRound } from './categories/categoriesApi'
import { DEFAULT_CATEGORIES_MODE } from './categories/types'
import WordBlitzSolo from './word-blitz/WordBlitzSolo'
import MultiplayerWordBlitz from './word-blitz/MultiplayerWordBlitz'
import WordBlitzModePicker from './word-blitz/WordBlitzModePicker'
import { newBlitzPayload, startWordBlitz } from './word-blitz/blitzApi'
import { DEFAULT_BLITZ_MODE, type BlitzPayload } from './word-blitz/types'
import RapidRunGame from './rapid-run/RapidRunGame'
import MultiplayerRapidRun from './rapid-run/MultiplayerRapidRun'
import RapidRunModePicker from './rapid-run/RapidRunModePicker'
import { startRapidRun } from './rapid-run/rapidApi'
import { DEFAULT_RAPID_MODE, newRapidPayload, type RapidPayload } from './rapid-run/types'
import MultiplayerTruthOrDare from './truth-or-dare/MultiplayerTruthOrDare'
import TruthOrDareModePicker from './truth-or-dare/TruthOrDareModePicker'
import { startTruthOrDare } from './truth-or-dare/todApi'
import { DEFAULT_TOD_MODE, newTodPayload, type TodPayload } from './truth-or-dare/types'
import MultiplayerTwentyQuestions from './twenty-questions/MultiplayerTwentyQuestions'
import TwentyQuestionsModePicker from './twenty-questions/TwentyQuestionsModePicker'
import { startTwentyQuestions } from './twenty-questions/twentyQApi'
import { DEFAULT_TWENTYQ_MODE, newTwentyQPayload, type TwentyQPayload } from './twenty-questions/types'
import { startAnomalyWatch } from './anomaly-watch/anomalyApi'
import { newAnomalyPayload, type AnomalyPayload } from './anomaly-watch/rules'
import { startRedLight } from './red-light-bodycam/redLightApi'
import { newRedLightPayload, type RedLightPayload } from './red-light-bodycam/rules'
import { startPhantom } from './phantom-witness/phantomApi'
import { newPhantomPayload, type PhantomPayload } from './phantom-witness/incident'
import { isTruthOrDareEnabled } from '../shared/featureFlags'
import type { Room } from '../shared/types'

// Loaded on demand so the 3D libraries stay out of the initial bundle.
const AnomalyWatchSolo = lazy(() => import('./anomaly-watch/AnomalyWatchSolo'))
const MultiplayerAnomalyWatch = lazy(() => import('./anomaly-watch/MultiplayerAnomalyWatch'))
const RedLightSolo = lazy(() => import('./red-light-bodycam/RedLightSolo'))
const MultiplayerRedLight = lazy(() => import('./red-light-bodycam/MultiplayerRedLight'))
const PhantomSolo = lazy(() => import('./phantom-witness/PhantomSolo'))
const MultiplayerPhantom = lazy(() => import('./phantom-witness/MultiplayerPhantom'))

export interface MultiplayerGameProps {
  room: Room
  selfId: string
  onExit: () => void
}

export interface ModePickerProps {
  mode: Record<string, unknown>
  onChange: (mode: Record<string, unknown>) => void
  disabled: boolean
}

export interface GameDefinition {
  id: string
  name: string
  tagline: string
  minPlayers: number
  maxPlayers: number
  available: boolean
  /** Hidden games are not listed and cannot be opened by URL. */
  hidden?: boolean
  /** Needs a mouse and keyboard, so phones and tablets are shown an explanation instead of the game. */
  desktopOnly?: boolean
  supportsSolo: boolean
  /** Text for the solo button on the home screen. Defaults to "Practice Solo". */
  soloLabel?: string
  soloComponent: ComponentType<{ onExit: () => void }> | null
  multiplayerComponent: ComponentType<MultiplayerGameProps> | null
  /** Returns the payload (passage text, prompt object, etc.) to seed a fresh multiplayer round. */
  getStartPayload: (() => unknown) | null
  /** Starts the room using this game's payload shape (e.g. race passage vs. category prompt). */
  startGame: ((roomCode: string, payload: unknown) => Promise<void>) | null
  /** Default mode config for a freshly created room. */
  defaultMode: Record<string, unknown>
  /** Host-only UI for picking mode settings in the lobby. */
  modePickerComponent: ComponentType<ModePickerProps> | null
}

export const GAMES: GameDefinition[] = [
  {
    id: 'typing-wars',
    name: 'Typing Wars',
    tagline: 'Race to type the fastest: proverbs, Nigeria, code, tongue twisters and more.',
    minPlayers: 1,
    maxPlayers: 8,
    available: true,
    supportsSolo: true,
    soloComponent: TypingWarsGame,
    multiplayerComponent: MultiplayerRace,
    getStartPayload: () => null,
    startGame: (code) => startTypingRace(code),
    defaultMode: { ...DEFAULT_RACE_MODE },
    modePickerComponent: TypingWarsModePicker,
  },
  {
    id: 'word-blitz',
    name: 'Word Blitz',
    tagline: 'Make words from nine random letters before time runs out. Daily themed rack, or race your friends.',
    minPlayers: 2,
    maxPlayers: 12,
    available: true,
    supportsSolo: true,
    soloLabel: 'Practice Solo',
    soloComponent: WordBlitzSolo,
    multiplayerComponent: MultiplayerWordBlitz,
    getStartPayload: newBlitzPayload,
    startGame: (code, payload) => startWordBlitz(code, payload as BlitzPayload),
    defaultMode: { ...DEFAULT_BLITZ_MODE },
    modePickerComponent: WordBlitzModePicker,
  },
  {
    id: 'categories',
    name: 'Categories',
    tagline: "You get a topic and a letter (like Animals + S). Type a word that fits before time's up!",
    minPlayers: 2,
    maxPlayers: 12,
    available: true,
    supportsSolo: true,
    soloComponent: CategoriesSolo,
    multiplayerComponent: MultiplayerCategories,
    getStartPayload: getRandomPrompt,
    startGame: (code, payload) => startCategoriesRound(code, payload as CategoryPrompt),
    defaultMode: { ...DEFAULT_CATEGORIES_MODE },
    modePickerComponent: CategoriesModePicker,
  },
  {
    id: 'rapid-run',
    name: 'Rapid-Run Trivia',
    tagline: "Play today's daily trivia and climb the leaderboard, or race your friends on the same questions.",
    minPlayers: 2,
    maxPlayers: 12,
    available: true,
    supportsSolo: true,
    soloLabel: 'Play Daily Trivia',
    soloComponent: RapidRunGame,
    multiplayerComponent: MultiplayerRapidRun,
    getStartPayload: newRapidPayload,
    startGame: (code, payload) => startRapidRun(code, payload as RapidPayload),
    defaultMode: { ...DEFAULT_RAPID_MODE },
    modePickerComponent: RapidRunModePicker,
  },
  {
    id: 'anomaly-watch',
    name: 'Anomaly Watch',
    desktopOnly: true,
    tagline: 'Memorise a foggy 3D parking lot, then tag everything that changes after the signal cuts out.',
    minPlayers: 2,
    maxPlayers: 8,
    available: true,
    supportsSolo: true,
    soloComponent: AnomalyWatchSolo,
    multiplayerComponent: MultiplayerAnomalyWatch,
    getStartPayload: newAnomalyPayload,
    startGame: (code, payload) => startAnomalyWatch(code, payload as AnomalyPayload),
    defaultMode: {},
    modePickerComponent: null,
  },
  {
    id: 'red-light-bodycam',
    name: 'Red Light, Bodycam',
    desktopOnly: true,
    tagline: 'Sprint down a foggy alley to the exit, but freeze the instant the spotlight snaps on.',
    minPlayers: 2,
    maxPlayers: 8,
    available: true,
    supportsSolo: true,
    soloComponent: RedLightSolo,
    multiplayerComponent: MultiplayerRedLight,
    getStartPayload: newRedLightPayload,
    startGame: (code, payload) => startRedLight(code, payload as RedLightPayload),
    defaultMode: {},
    modePickerComponent: null,
  },
  {
    id: 'phantom-witness',
    name: 'Phantom Witness',
    tagline: 'Watch a seven-second incident through your bodycam, then answer the detectives before the feed gives out.',
    minPlayers: 2,
    maxPlayers: 8,
    available: true,
    supportsSolo: true,
    soloComponent: PhantomSolo,
    multiplayerComponent: MultiplayerPhantom,
    getStartPayload: newPhantomPayload,
    startGame: (code, payload) => startPhantom(code, payload as PhantomPayload),
    defaultMode: {},
    modePickerComponent: null,
  },
  {
    id: 'truth-or-dare',
    name: 'Truth or Dare',
    tagline: 'Take turns picking truth or dare. Answer honestly or do the dare.',
    minPlayers: 2,
    maxPlayers: 12,
    available: true,
    // Switched from the toggle on the home screen. While off it isn't offered: not on the home screen, nor in the
    // host's list of games. Someone with it off can still play it in a room whose host has picked it.
    get hidden() {
      return !isTruthOrDareEnabled()
    },
    supportsSolo: false,
    soloComponent: null,
    multiplayerComponent: MultiplayerTruthOrDare,
    getStartPayload: newTodPayload,
    startGame: (code, payload) => startTruthOrDare(code, payload as TodPayload),
    defaultMode: { ...DEFAULT_TOD_MODE },
    modePickerComponent: TruthOrDareModePicker,
  },
  {
    id: 'twenty-questions',
    name: '20 Questions',
    tagline: 'One player thinks of something. Everyone else asks yes/no questions to work out what it is.',
    minPlayers: 2,
    maxPlayers: 10,
    available: true,
    supportsSolo: false,
    soloComponent: null,
    multiplayerComponent: MultiplayerTwentyQuestions,
    getStartPayload: newTwentyQPayload,
    startGame: (code, payload) => startTwentyQuestions(code, payload as TwentyQPayload),
    defaultMode: { ...DEFAULT_TWENTYQ_MODE },
    modePickerComponent: TwentyQuestionsModePicker,
  },
  {
    id: 'emoji-pictionary',
    name: 'Emoji Pictionary',
    tagline: 'Guess movies, songs, and places from emojis.',
    minPlayers: 2,
    maxPlayers: 12,
    available: false,
    supportsSolo: false,
    soloComponent: null,
    multiplayerComponent: null,
    getStartPayload: null,
    startGame: null,
    defaultMode: {},
    modePickerComponent: null,
  },
  {
    id: 'quick-draw',
    name: 'Quick Draw',
    tagline: 'See a prompt, draw it, everyone guesses.',
    minPlayers: 2,
    maxPlayers: 10,
    available: false,
    supportsSolo: false,
    soloComponent: null,
    multiplayerComponent: null,
    getStartPayload: null,
    startGame: null,
    defaultMode: {},
    modePickerComponent: null,
  },
  {
    id: 'reaction-race',
    name: 'Reaction Race',
    tagline: 'React as quickly as possible when the signal appears.',
    minPlayers: 2,
    maxPlayers: 12,
    available: false,
    supportsSolo: false,
    soloComponent: null,
    multiplayerComponent: null,
    getStartPayload: null,
    startGame: null,
    defaultMode: {},
    modePickerComponent: null,
  },
  {
    id: 'memory-battle',
    name: 'Memory Battle',
    tagline: 'Memorize increasingly difficult sequences.',
    minPlayers: 2,
    maxPlayers: 8,
    available: false,
    supportsSolo: false,
    soloComponent: null,
    multiplayerComponent: null,
    getStartPayload: null,
    startGame: null,
    defaultMode: {},
    modePickerComponent: null,
  },
  {
    id: 'imposter',
    name: 'Imposter',
    tagline: 'Everyone gets a secret word except one player.',
    minPlayers: 4,
    maxPlayers: 12,
    available: false,
    supportsSolo: false,
    soloComponent: null,
    multiplayerComponent: null,
    getStartPayload: null,
    startGame: null,
    defaultMode: {},
    modePickerComponent: null,
  },
  {
    id: 'number-duel',
    name: 'Number Duel',
    tagline: 'Solve quick arithmetic challenges.',
    minPlayers: 2,
    maxPlayers: 8,
    available: false,
    supportsSolo: false,
    soloComponent: null,
    multiplayerComponent: null,
    getStartPayload: null,
    startGame: null,
    defaultMode: {},
    modePickerComponent: null,
  },
  {
    id: 'liars-challenge',
    name: "Liar's Challenge",
    tagline: "Players make claims; everyone decides who's lying.",
    minPlayers: 3,
    maxPlayers: 12,
    available: false,
    supportsSolo: false,
    soloComponent: null,
    multiplayerComponent: null,
    getStartPayload: null,
    startGame: null,
    defaultMode: {},
    modePickerComponent: null,
  },
]

/** Games played on a full-screen 3D stage. */
export const STAGE_GAMES = ['anomaly-watch', 'red-light-bodycam', 'phantom-witness']

/** Games where listening is part of playing, so no background music. */
export const NO_MUSIC_GAMES = ['red-light-bodycam', 'phantom-witness']

/** The games a room can play together. Whether one is hidden can change, so check that when listing them. */
export const ROOM_GAMES = GAMES.filter((g) => g.available && g.multiplayerComponent)
