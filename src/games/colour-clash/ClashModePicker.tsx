import type { ModePickerProps } from '../registry'
import OptionRow from '../timed-run/OptionRow'
import { SECONDS_OPTIONS, toClashMode } from './rules'

export default function ClashModePicker({ mode, onChange, disabled }: ModePickerProps) {
  const current = toClashMode(mode)
  return (
    <div className="space-y-5">
      <OptionRow
        label="Time"
        options={SECONDS_OPTIONS.map((n) => ({ value: n, label: `${n}s` }))}
        value={current.seconds}
        onPick={(seconds) => onChange({ seconds })}
        disabled={disabled}
      />
      <p className="text-xs text-neutral-500">
        A colour name appears written in a different colour. Tap the colour of the ink. A right answer is +1, a wrong one is −1. Highest score wins.
      </p>
    </div>
  )
}
