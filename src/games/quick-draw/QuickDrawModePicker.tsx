import type { ModePickerProps } from '../registry'
import { ROUND_OPTIONS, SECONDS_OPTIONS, toQuickDrawMode, type QuickDrawMode } from './rules'

export default function QuickDrawModePicker({ mode, onChange, disabled }: ModePickerProps) {
  const current = toQuickDrawMode(mode)

  function update(patch: Partial<QuickDrawMode>) {
    if (!disabled) onChange({ ...current, ...patch })
  }

  return (
    <div className="space-y-5">
      <Choices
        label="Time to draw"
        options={SECONDS_OPTIONS}
        value={current.seconds}
        format={(n) => `${n}s`}
        disabled={disabled}
        onPick={(seconds) => update({ seconds })}
      />
      <Choices
        label="Turns drawing, per player"
        options={ROUND_OPTIONS}
        value={current.rounds}
        format={String}
        disabled={disabled}
        onPick={(rounds) => update({ rounds })}
      />
      <p className="text-xs text-neutral-500">
        One player draws a secret word while everyone else types guesses. Quicker guesses score more, and the artist
        scores for each player who gets it.
      </p>
    </div>
  )
}

function Choices({
  label,
  options,
  value,
  format,
  disabled,
  onPick,
}: {
  label: string
  options: readonly number[]
  value: number
  format: (n: number) => string
  disabled: boolean
  onPick: (n: number) => void
}) {
  return (
    <div className="space-y-2">
      <p className="text-xs uppercase tracking-wide text-neutral-500">{label}</p>
      <div className="grid grid-cols-3 gap-2">
        {options.map((n) => (
          <button
            key={n}
            type="button"
            onClick={() => onPick(n)}
            disabled={disabled}
            className={`rounded-xl border py-2.5 text-sm font-medium transition-all disabled:cursor-not-allowed ${
              value === n
                ? 'border-violet-400 bg-violet-500/15 text-violet-200'
                : 'border-neutral-800 text-neutral-400 hover:border-neutral-700 hover:text-neutral-200'
            } ${disabled ? 'opacity-60' : ''}`}
          >
            {format(n)}
          </button>
        ))}
      </div>
    </div>
  )
}
