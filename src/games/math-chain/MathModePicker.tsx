import type { ModePickerProps } from '../registry'
import OptionRow from '../timed-run/OptionRow'
import { LEVELS, LEVEL_LABELS, SECONDS_OPTIONS, toMathMode } from './rules'

export default function MathModePicker({ mode, onChange, disabled }: ModePickerProps) {
  const current = toMathMode(mode)
  return (
    <div className="space-y-5">
      <OptionRow
        label="Time"
        options={SECONDS_OPTIONS.map((n) => ({ value: n, label: `${n}s` }))}
        value={current.seconds}
        onPick={(seconds) => onChange({ ...current, seconds })}
        disabled={disabled}
      />
      <OptionRow
        label="Difficulty"
        options={LEVELS.map((n) => ({ value: n, label: LEVEL_LABELS[n] }))}
        value={current.level}
        onPick={(level) => onChange({ ...current, level })}
        disabled={disabled}
      />
      <p className="text-xs text-neutral-500">
        Start with a number, run through the sums in order, type the answer. It is checked as soon as you have typed enough digits. Most solved wins; a tie goes to whoever got there first.
      </p>
    </div>
  )
}
