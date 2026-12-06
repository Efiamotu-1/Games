import type { ModePickerProps } from '../registry'
import { ROUND_COUNT_OPTIONS, toCategoriesMode } from './types'
import { CATEGORIES } from './wordBank'

export default function CategoriesModePicker({ mode, onChange, disabled }: ModePickerProps) {
  const current = toCategoriesMode(mode)

  function setTotalRounds(totalRounds: number) {
    if (disabled) return
    onChange({ ...current, totalRounds })
  }

  return (
    <div className="space-y-4">
      <div className="space-y-2 text-xs text-neutral-400 leading-relaxed">
        <p>
          Each round shows a category and a letter. Everyone has 30 seconds to type something in that category starting
          with that letter.
        </p>
        <ul className="list-disc space-y-1 pl-4">
          <li>A valid answer scores 1 point, plus 1 more for the fastest valid answer.</li>
          <li>Everyone sees the same hint word at the same moment. It appears after 8 seconds and fills in until only one letter is missing.</li>
          <li>The next round starts by itself.</li>
        </ul>
        <p>Categories: {CATEGORIES.join(', ')}.</p>
      </div>
      <p className="text-xs text-neutral-500">Rounds</p>
      <div className="grid grid-cols-4 gap-2">
        {ROUND_COUNT_OPTIONS.map((count) => (
          <button
            key={count}
            type="button"
            onClick={() => setTotalRounds(count)}
            disabled={disabled}
            className={`py-2.5 rounded-xl border text-sm font-medium transition-all disabled:cursor-not-allowed ${
              current.totalRounds === count
                ? 'border-violet-400 bg-violet-500/15 text-violet-200'
                : 'border-neutral-800 text-neutral-400 hover:border-neutral-700 hover:text-neutral-200'
            } ${disabled ? 'opacity-60' : ''}`}
          >
            {count}
          </button>
        ))}
      </div>
    </div>
  )
}
