import makeTimedMatch from '../timed-run/TimedMatch'
import makeTimedSolo from '../timed-run/TimedSolo'
import OddBoard from './OddBoard'
import OddModePicker from './OddModePicker'
import { DEFAULT_ODD_MODE, toOddMode } from './rules'

const hint = 'Tap the cell that is different'

export const MultiplayerOddOneOut = makeTimedMatch({ title: 'Odd One Out', hint, unit: 'found', toMode: toOddMode, Board: OddBoard })

export const OddOneOutSolo = makeTimedSolo({
  title: 'Odd One Out',
  hint,
  unit: 'found',
  defaultMode: DEFAULT_ODD_MODE,
  toMode: toOddMode,
  ModePicker: OddModePicker,
  Board: OddBoard,
  bestKey: (m) => `party-arcade-odd-best-${m.seconds}-${m.lives}`,
})

export { OddModePicker }
