import makeTimedMatch from '../timed-run/TimedMatch'
import makeTimedSolo from '../timed-run/TimedSolo'
import FlagBoard from './FlagBoard'
import FlagModePicker from './FlagModePicker'
import { DEFAULT_FLAG_MODE, toFlagMode } from './rules'

const hint = 'Name the flag or the capital'

export const MultiplayerFlagRush = makeTimedMatch({ title: 'Flag Rush', hint, unit: 'correct', toMode: toFlagMode, Board: FlagBoard })

export const FlagRushSolo = makeTimedSolo({
  title: 'Flag Rush',
  hint,
  unit: 'correct',
  defaultMode: DEFAULT_FLAG_MODE,
  toMode: toFlagMode,
  ModePicker: FlagModePicker,
  Board: FlagBoard,
  bestKey: (m) => `party-arcade-flag-best-${m.kind}-${m.seconds}`,
})

export { FlagModePicker }
