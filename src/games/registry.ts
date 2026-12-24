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
import MultiplayerEmoji from './emoji-pictionary/MultiplayerEmoji'
import EmojiSolo from './emoji-pictionary/EmojiSolo'
import EmojiModePicker from './emoji-pictionary/EmojiModePicker'
import { DEFAULT_EMOJI_MODE, newEmojiPayload, type EmojiPayload } from './emoji-pictionary/rules'
import { startEmojiGame } from './emoji-pictionary/themeApi'
import MultiplayerQuickDraw from './quick-draw/MultiplayerQuickDraw'
import QuickDrawModePicker from './quick-draw/QuickDrawModePicker'
import { startQuickDraw } from './quick-draw/quickDrawApi'
import { DEFAULT_QUICKDRAW_MODE, newQuickDrawPayload, type QuickDrawPayload } from './quick-draw/rules'
import MultiplayerNumberDuel from './number-duel/MultiplayerNumberDuel'
import NumberDuelSolo from './number-duel/NumberDuelSolo'
import NumberDuelModePicker from './number-duel/NumberDuelModePicker'
import { DEFAULT_NUMBERDUEL_MODE, newNumberDuelPayload } from './number-duel/rules'
import MemoryBattleSolo from './memory-battle/MemoryBattleSolo'
import MultiplayerMemory from './memory-battle/MultiplayerMemory'
import MemoryModePicker from './memory-battle/MemoryModePicker'
import { newMemoryPayload, startMemoryBattle, type MemoryPayload } from './memory-battle/memoryApi'
import { DEFAULT_MEMORY_MODE } from './memory-battle/rules'
import NumberHuntSolo from './number-hunt/NumberHuntSolo'
import MultiplayerNumberHunt from './number-hunt/MultiplayerNumberHunt'
import HuntModePicker from './number-hunt/HuntModePicker'
import { newHuntPayload, startNumberHunt, type HuntPayload } from './number-hunt/huntApi'
import { DEFAULT_HUNT_MODE } from './number-hunt/rules'
import { MultiplayerOddOneOut, OddOneOutSolo, OddModePicker } from './odd-one-out'
import { DEFAULT_ODD_MODE } from './odd-one-out/rules'
import { MultiplayerColourClash, ColourClashSolo, ClashModePicker } from './colour-clash'
import { DEFAULT_CLASH_MODE } from './colour-clash/rules'
import { newTimedPayload, startTimedRun, type TimedPayload } from './timed-run/runApi'
import { MultiplayerMathChain, MathChainSolo, MathModePicker } from './math-chain'
import { DEFAULT_MATH_MODE } from './math-chain/rules'
import { MultiplayerFlagRush, FlagRushSolo, FlagModePicker } from './flag-rush'
import { DEFAULT_FLAG_MODE } from './flag-rush/rules'
import { MultiplayerMostLikelyTo, MostLikelyToModePicker, DEFAULT_MLT_MODE, startMostLikelyTo } from './most-likely-to'
import { MultiplayerWouldYouRather, WouldYouRatherModePicker, DEFAULT_WYR_MODE, startWouldYouRather } from './would-you-rather'
import MultiplayerLiars from './liars-challenge/MultiplayerLiars'
import LiarsModePicker from './liars-challenge/LiarsModePicker'
import { startLiars } from './liars-challenge/liarsApi'
import { DEFAULT_LIARS_MODE, newLiarsPayload, type LiarsPayload } from './liars-challenge/rules'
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
    tagline: 'Guess movies, songs, places, food and sayings from emojis, solo or against your friends.',
    minPlayers: 2,
    available: true,
    supportsSolo: true,
    soloComponent: EmojiSolo,
    multiplayerComponent: MultiplayerEmoji,
    getStartPayload: newEmojiPayload,
    startGame: (code, payload) => startEmojiGame(code, payload as EmojiPayload),
    defaultMode: { ...DEFAULT_EMOJI_MODE },
    modePickerComponent: EmojiModePicker,
  },
  {
    id: 'quick-draw',
    name: 'Quick Draw',
    tagline: 'See a prompt, draw it, everyone guesses.',
    minPlayers: 2,
    available: true,
    supportsSolo: false,
    soloComponent: null,
    multiplayerComponent: MultiplayerQuickDraw,
    getStartPayload: newQuickDrawPayload,
    startGame: (code, payload) => startQuickDraw(code, payload as QuickDrawPayload),
    defaultMode: { ...DEFAULT_QUICKDRAW_MODE },
    modePickerComponent: QuickDrawModePicker,
  },
  {
    id: 'reaction-race',
    name: 'Reaction Race',
    tagline: 'React as quickly as possible when the signal appears.',
    minPlayers: 2,
    available: false,
    hidden: true,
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
    available: true,
    supportsSolo: true,
    soloComponent: MemoryBattleSolo,
    multiplayerComponent: MultiplayerMemory,
    getStartPayload: newMemoryPayload,
    startGame: (code, payload) => startMemoryBattle(code, payload as MemoryPayload),
    defaultMode: { ...DEFAULT_MEMORY_MODE },
    modePickerComponent: MemoryModePicker,
  },
  {
    id: 'number-hunt',
    name: 'Number Hunt',
    tagline: 'Tap 1 to 25 in order on a board of scrambled colours. A test of speed and eyes: the furthest, then the fastest, wins.',
    minPlayers: 2,
    available: true,
    supportsSolo: true,
    soloComponent: NumberHuntSolo,
    multiplayerComponent: MultiplayerNumberHunt,
    getStartPayload: newHuntPayload,
    startGame: (code, payload) => startNumberHunt(code, payload as HuntPayload),
    defaultMode: { ...DEFAULT_HUNT_MODE },
    modePickerComponent: HuntModePicker,
  },
  {
    id: 'odd-one-out',
    name: 'Odd One Out',
    tagline: 'Spot the cell that is different in a grid of near-identical ones. Every puzzle is harder than the last.',
    minPlayers: 2,
    available: true,
    supportsSolo: true,
    soloComponent: OddOneOutSolo,
    multiplayerComponent: MultiplayerOddOneOut,
    getStartPayload: newTimedPayload,
    startGame: (code, payload) => startTimedRun(code, payload as TimedPayload),
    defaultMode: { ...DEFAULT_ODD_MODE },
    modePickerComponent: OddModePicker,
  },
  {
    id: 'colour-clash',
    name: 'Colour Clash',
    tagline: 'A colour name written in the wrong colour. Tap the ink, not the word, and let your brain fight you.',
    minPlayers: 2,
    available: true,
    supportsSolo: true,
    soloComponent: ColourClashSolo,
    multiplayerComponent: MultiplayerColourClash,
    getStartPayload: newTimedPayload,
    startGame: (code, payload) => startTimedRun(code, payload as TimedPayload),
    defaultMode: { ...DEFAULT_CLASH_MODE },
    modePickerComponent: ClashModePicker,
  },
  {
    id: 'math-chain',
    name: 'Math Chain',
    tagline: 'Start from a number and run through a chain of sums in your head. Type the answer before the clock runs out.',
    minPlayers: 2,
    available: true,
    supportsSolo: true,
    soloComponent: MathChainSolo,
    multiplayerComponent: MultiplayerMathChain,
    getStartPayload: newTimedPayload,
    startGame: (code, payload) => startTimedRun(code, payload as TimedPayload),
    defaultMode: { ...DEFAULT_MATH_MODE },
    modePickerComponent: MathModePicker,
  },
  {
    id: 'flag-rush',
    name: 'Flag Rush',
    tagline: 'Name the flag or the capital from four choices, as fast as you can.',
    minPlayers: 2,
    available: true,
    supportsSolo: true,
    soloComponent: FlagRushSolo,
    multiplayerComponent: MultiplayerFlagRush,
    getStartPayload: newTimedPayload,
    startGame: (code, payload) => startTimedRun(code, payload as TimedPayload),
    defaultMode: { ...DEFAULT_FLAG_MODE },
    modePickerComponent: FlagModePicker,
  },
  {
    id: 'imposter',
    name: 'Imposter',
    tagline: 'Everyone gets a secret word except one player.',
    minPlayers: 4,
    available: false,
    hidden: true,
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
    tagline: 'Race to solve quick sums that get harder as you go, solo or against your friends.',
    minPlayers: 2,
    available: true,
    supportsSolo: true,
    soloComponent: NumberDuelSolo,
    multiplayerComponent: MultiplayerNumberDuel,
    getStartPayload: newNumberDuelPayload,
    startGame: (code, payload) => startCategoriesRound(code, payload as object),
    defaultMode: { ...DEFAULT_NUMBERDUEL_MODE },
    modePickerComponent: NumberDuelModePicker,
  },
  {
    id: 'liars-challenge',
    name: "Liar's Challenge",
    tagline: 'Make a claim, true or made up. Everyone else decides whether you are lying.',
    minPlayers: 2,
    available: true,
    supportsSolo: false,
    soloComponent: null,
    multiplayerComponent: MultiplayerLiars,
    getStartPayload: newLiarsPayload,
    startGame: (code, payload) => startLiars(code, payload as LiarsPayload),
    defaultMode: { ...DEFAULT_LIARS_MODE },
    modePickerComponent: LiarsModePicker,
  },
  {
    id: 'never-have-i-ever',
    name: 'Never Have I Ever',
    tagline: 'A wild "never have I ever…" statement appears. Tap if you have, then explain yourself out loud. See who has done the most.',
    minPlayers: 3,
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
    id: 'most-likely-to',
    name: 'Most Likely To',
    tagline: 'A prompt like "Who is most likely to be late to their own wedding?" Everyone secretly votes for a friend, then the votes are revealed.',
    minPlayers: 3,
    available: true,
    supportsSolo: false,
    soloComponent: null,
    multiplayerComponent: MultiplayerMostLikelyTo,
    getStartPayload: newTimedPayload,
    startGame: (code, payload) => startMostLikelyTo(code, payload as TimedPayload),
    defaultMode: { ...DEFAULT_MLT_MODE },
    modePickerComponent: MostLikelyToModePicker,
  },
  {
    id: 'would-you-rather',
    name: 'Would You Rather',
    tagline: 'Two impossible choices, one vote each. Find out who thinks like you, and defend your answer to the group.',
    minPlayers: 2,
    available: true,
    supportsSolo: false,
    soloComponent: null,
    multiplayerComponent: MultiplayerWouldYouRather,
    getStartPayload: newTimedPayload,
    startGame: (code, payload) => startWouldYouRather(code, payload as TimedPayload),
    defaultMode: { ...DEFAULT_WYR_MODE },
    modePickerComponent: WouldYouRatherModePicker,
  },
  {
    id: 'who-knows-me-best',
    name: 'Who Knows Me Best',
    tagline: 'One player answers questions about themselves in secret. Everyone else guesses what they said. Closest friend scores the most.',
    minPlayers: 3,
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
    id: 'taboo',
    name: 'Taboo',
    tagline: 'Get your team to say a word without using it or any of its banned words. Talk fast before the timer runs out.',
    minPlayers: 4,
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
    id: 'story-chain',
    name: 'Story Chain',
    tagline: 'Build a ridiculous story one sentence at a time, then vote for the funniest twist.',
    minPlayers: 3,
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
    id: 'daily-word',
    name: 'Daily Word',
    tagline: 'One secret five-letter word a day, six guesses, the same word for everyone. Keep your streak going, or race your friends to crack a word first.',
    minPlayers: 1,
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
    id: 'bomb-party',
    name: 'Bomb Party',
    tagline: 'A bomb passes around the room with a few letters on it. Type a real word containing them before it blows up in your hands. Last one standing wins.',
    minPlayers: 2,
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
    id: 'higher-or-lower',
    name: 'Higher or Lower',
    tagline: 'Which is bigger: a country\'s population, a footballer\'s goals, a song\'s streams? Build the longest streak you can, or go head to head.',
    minPlayers: 1,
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
    id: 'mafia',
    name: 'Mafia',
    tagline: 'Secret roles, night and day. The mafia picks off players while the town argues about who to trust. Spot the killers before it is too late.',
    minPlayers: 5,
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
    id: 'flag-frenzy',
    name: 'Flag Frenzy',
    tagline: 'Name the country from its flag, or the flag from its country, as fast as you can. Streaks and bonuses for speed.',
    minPlayers: 1,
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
