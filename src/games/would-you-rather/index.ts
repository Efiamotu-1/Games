import makeVoteMatch from '../vote-game/VoteMatch'
import { DEFAULT_VOTE_MODE, makeVoteModePicker, toVoteMode } from '../vote-game/VoteModePicker'
import { startVoteGame } from '../vote-game/themeApi'
import type { TimedPayload } from '../timed-run/runApi'
import { promptsFor, type Dilemma } from './prompts'

export const MultiplayerWouldYouRather = makeVoteMatch<Dilemma>({
  kind: 'wyr',
  title: 'Would You Rather',
  hint: 'Pick one. No fence-sitting.',
  toMode: toVoteMode,
  promptsFor,
  parsePrompts: (value) =>
    Array.isArray(value)
      ? value.filter((d): d is Dilemma => Array.isArray(d) && d.length === 2 && d.every((x) => typeof x === 'string' && x.length > 0 && x.length <= 120))
      : [],
  headline: () => ({ text: 'Would you rather…' }),
  optionsFor: (dilemma) => [
    { id: 'a', label: dilemma[0], color: '#60a5fa' },
    { id: 'b', label: dilemma[1], color: '#f472b6' },
  ],
  // A split room gives nobody the point.
  strict: true,
  leaderLabel: 'majority',
  winnerTitle: 'Most in sync',
})

export const WouldYouRatherModePicker = makeVoteModePicker(
  'Two choices, one vote each. Then see how the room split and who thinks like you. You score a point each time you were with the majority.',
)
export const DEFAULT_WYR_MODE = { ...DEFAULT_VOTE_MODE }
export const startWouldYouRather = (code: string, payload: TimedPayload) => startVoteGame(code, 'wyr', payload)
