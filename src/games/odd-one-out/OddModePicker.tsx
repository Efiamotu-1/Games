import type { ModePickerProps } from '../registry'
import OptionRow from '../timed-run/OptionRow'
import { LIVES_OPTIONS, SECONDS_OPTIONS, toOddMode } from './rules'

export default function OddModePicker({ mode, onChange, disabled }: ModePickerProps) {
  const current = toOddMode(mode)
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
        label="Wrong taps allowed"
        options={LIVES_OPTIONS.map((n) => ({ value: n, label: n === 1 ? 'Sudden death' : `${n} lives` }))}
        value={current.lives}
        onPick={(lives) => onChange({ ...current, lives })}
        disabled={disabled}
      />
      <p className="text-xs text-neutral-500">Find the cell that is different. Each one is harder than the last. Most found wins; a tie goes to whoever got there first.</p>
    </div>
  )
}
