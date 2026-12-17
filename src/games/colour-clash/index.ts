import makeTimedMatch from '../timed-run/TimedMatch'
import makeTimedSolo from '../timed-run/TimedSolo'
import ClashBoard from './ClashBoard'
import ClashModePicker from './ClashModePicker'
import { DEFAULT_CLASH_MODE, toClashMode } from './rules'

const hint = 'Tap the colour of the ink, not the word'

export const MultiplayerColourClash = makeTimedMatch({ title: 'Colour Clash', hint, unit: 'points', toMode: toClashMode, Board: ClashBoard })

export const ColourClashSolo = makeTimedSolo({
  title: 'Colour Clash',
  hint,
  unit: 'points',
  defaultMode: DEFAULT_CLASH_MODE,
  toMode: toClashMode,
  ModePicker: ClashModePicker,
  Board: ClashBoard,
  bestKey: (m) => `party-arcade-clash-best-${m.seconds}`,
})

export { ClashModePicker }
