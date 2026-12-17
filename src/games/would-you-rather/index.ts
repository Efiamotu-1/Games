import makeVoteMatch from '../vote-game/VoteMatch'
import { DEFAULT_VOTE_MODE, makeVoteModePicker, toVoteMode } from '../vote-game/VoteModePicker'
import { promptsFor } from './prompts'

export const MultiplayerWouldYouRather = makeVoteMatch({
  title: 'Would You Rather',
  hint: 'Pick one. No fence-sitting.',
  toMode: toVoteMode,
  promptsFor,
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
