import type { ModePickerProps } from '../registry'
import { DEFAULT_SECONDS, SECONDS_OPTIONS, SIZE_OPTIONS, toHuntMode } from './rules'

export default function HuntModePicker({ mode, onChange, disabled }: ModePickerProps) {
  const current = toHuntMode(mode)

  const button = (active: boolean) =>
    `rounded-xl border py-2.5 text-sm font-medium transition-all disabled:cursor-not-allowed ${
      active ? 'border-violet-400 bg-violet-500/15 text-violet-200' : 'border-neutral-800 text-neutral-400 hover:border-neutral-700'
    } ${disabled ? 'opacity-60' : ''}`

  return (
    <div className="space-y-5">
      <div className="space-y-2">
        <p className="text-xs uppercase tracking-wide text-neutral-500">Numbers to find</p>
        <div className="grid grid-cols-5 gap-2">
          {SIZE_OPTIONS.map((n) => (
            <button
              key={n}
              type="button"
              disabled={disabled}
              // A bigger board needs more time, so the time follows the size until the host picks one.
              onClick={() => onChange({ size: n, seconds: current.seconds === 0 ? 0 : DEFAULT_SECONDS[n] })}
              className={button(current.size === n)}
            >
              1–{n}
            </button>
          ))}
        </div>
      </div>
      <div className="space-y-2">
        <p className="text-xs uppercase tracking-wide text-neutral-500">Time</p>
        <div className="grid grid-cols-4 gap-2">
          {SECONDS_OPTIONS.map((n) => (
            <button key={n} type="button" disabled={disabled} onClick={() => onChange({ size: current.size, seconds: n })} className={button(current.seconds === n)}>
              {n === 0 ? 'No limit' : `${n}s`}
            </button>
          ))}
        </div>
        <p className="text-xs text-neutral-500">
          {current.seconds === 0
            ? `Everyone races to find all ${current.size}. The quickest wins.`
            : 'Whoever finds the most numbers wins. A tie goes to whoever got there first.'}
        </p>
      </div>
    </div>
  )
}
