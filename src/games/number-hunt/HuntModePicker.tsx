import type { ModePickerProps } from '../registry'
import { SECONDS_OPTIONS, toHuntMode } from './rules'

export default function HuntModePicker({ mode, onChange, disabled }: ModePickerProps) {
  const current = toHuntMode(mode)

  return (
    <div className="space-y-2">
      <p className="text-xs uppercase tracking-wide text-neutral-500">Time to find 1 to 25</p>
      <div className="grid grid-cols-3 gap-2">
        {SECONDS_OPTIONS.map((n) => (
          <button
            key={n}
            type="button"
            disabled={disabled}
            onClick={() => onChange({ seconds: n })}
            className={`rounded-xl border py-2.5 text-sm font-medium transition-all disabled:cursor-not-allowed ${
              current.seconds === n ? 'border-violet-400 bg-violet-500/15 text-violet-200' : 'border-neutral-800 text-neutral-400 hover:border-neutral-700'
            } ${disabled ? 'opacity-60' : ''}`}
          >
            {n === 0 ? 'No limit' : `${n}s`}
          </button>
        ))}
      </div>
      <p className="text-xs text-neutral-500">
        {current.seconds === 0
          ? 'Everyone races to find all 25. The quickest wins.'
          : 'Whoever finds the most numbers wins. A tie goes to whoever got there first.'}
      </p>
    </div>
  )
}
