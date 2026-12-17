import type { ModePickerProps } from '../registry'
import OptionRow from '../timed-run/OptionRow'
import { KINDS, SECONDS_OPTIONS, toFlagMode } from './rules'

export default function FlagModePicker({ mode, onChange, disabled }: ModePickerProps) {
  const current = toFlagMode(mode)
  return (
    <div className="space-y-5">
      <OptionRow
        label="Questions"
        options={KINDS.map((k) => ({ value: k.id, label: k.label }))}
        value={current.kind}
        onPick={(kind) => onChange({ ...current, kind })}
        disabled={disabled}
      />
      <OptionRow
        label="Time"
        options={SECONDS_OPTIONS.map((n) => ({ value: n, label: `${n}s` }))}
        value={current.seconds}
        onPick={(seconds) => onChange({ ...current, seconds })}
        disabled={disabled}
      />
      <p className="text-xs text-neutral-500">Name the flag, or the capital, from four choices. Most correct wins; a tie goes to whoever got there first.</p>
    </div>
  )
}
