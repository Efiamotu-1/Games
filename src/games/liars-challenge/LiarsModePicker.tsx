import type { ModePickerProps } from '../registry'
import { TURN_OPTIONS, toLiarsMode } from './rules'

export default function LiarsModePicker({ mode, onChange, disabled }: ModePickerProps) {
  const { rounds } = toLiarsMode(mode)
  return (
    <div className="space-y-3">
      <p className="text-xs uppercase tracking-wide text-neutral-500">Claims per player</p>
      <div className="grid grid-cols-3 gap-2">
        {TURN_OPTIONS.map((n) => (
          <button
            key={n}
            type="button"
            disabled={disabled}
            onClick={() => onChange({ rounds: n })}
            className={`rounded-xl border py-2.5 text-sm font-medium transition-all disabled:cursor-not-allowed disabled:opacity-60 ${
              rounds === n ? 'border-violet-400 bg-violet-500/15 text-violet-200' : 'border-neutral-800 text-neutral-400 hover:border-neutral-700'
            }`}
          >
            {n}
          </button>
        ))}
      </div>
      <p className="text-xs text-neutral-500">
        On your turn you are secretly told to tell the truth or lie. Question each other, then vote. Voters score for
        being right; the speaker scores for everyone they fool.
      </p>
    </div>
  )
}
