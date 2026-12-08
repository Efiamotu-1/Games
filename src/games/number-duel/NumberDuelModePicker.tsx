import type { ModePickerProps } from '../registry'
import { ROUND_OPTIONS, toNumberDuelMode } from './rules'

export default function NumberDuelModePicker({ mode, onChange, disabled }: ModePickerProps) {
  const { totalRounds } = toNumberDuelMode(mode)
  return (
    <div className="space-y-3">
      <p className="text-xs uppercase tracking-wide text-neutral-500">Questions</p>
      <div className="grid grid-cols-4 gap-2">
        {ROUND_OPTIONS.map((n) => (
          <button
            key={n}
            type="button"
            disabled={disabled}
            onClick={() => onChange({ totalRounds: n })}
            className={`rounded-xl border py-2.5 text-sm font-medium transition-all disabled:cursor-not-allowed disabled:opacity-60 ${
              totalRounds === n ? 'border-violet-400 bg-violet-500/15 text-violet-200' : 'border-neutral-800 text-neutral-400 hover:border-neutral-700'
            }`}
          >
            {n}
          </button>
        ))}
      </div>
      <p className="text-xs text-neutral-500">
        Everyone gets the same sum. The first right answer scores 100, then 75, 50 and 25. The sums get harder as you go.
      </p>
    </div>
  )
}
