import makeVoteMatch from '../vote-game/VoteMatch'
import { DEFAULT_VOTE_MODE, makeVoteModePicker, toVoteMode } from '../vote-game/VoteModePicker'
import { promptsFor } from './prompts'

export const MultiplayerMostLikelyTo = makeVoteMatch({
  title: 'Most Likely To',
  hint: 'Vote for the friend who fits',
  toMode: toVoteMode,
  promptsFor,
  headline: (text) => ({ lead: 'Who is most likely to…', text }),
  optionsFor: (_, players) => players.map((p) => ({ id: p.id, label: p.nickname, color: p.color })),
  // If players tie for the most votes, they all lead.
  strict: false,
  leaderLabel: 'most-voted friend',
  winnerTitle: 'Most in sync',
  showMostVoted: true,
})

export const MostLikelyToModePicker = makeVoteModePicker(
  'Everyone secretly votes for the friend who fits the prompt, then the votes are revealed. You score a point each time you voted with the room.',
)
export const DEFAULT_MLT_MODE = { ...DEFAULT_VOTE_MODE }
