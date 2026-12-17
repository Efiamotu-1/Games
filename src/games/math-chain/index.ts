import makeTimedMatch from '../timed-run/TimedMatch'
import makeTimedSolo from '../timed-run/TimedSolo'
import MathBoard from './MathBoard'
import MathModePicker from './MathModePicker'
import { DEFAULT_MATH_MODE, toMathMode } from './rules'

const hint = 'Run through the sums, in order'

export const MultiplayerMathChain = makeTimedMatch({ title: 'Math Chain', hint, unit: 'solved', toMode: toMathMode, Board: MathBoard })

export const MathChainSolo = makeTimedSolo({
  title: 'Math Chain',
  hint,
  unit: 'solved',
  defaultMode: DEFAULT_MATH_MODE,
  toMode: toMathMode,
  ModePicker: MathModePicker,
  Board: MathBoard,
  bestKey: (m) => `party-arcade-math-best-${m.seconds}-${m.level}`,
})

export { MathModePicker }
