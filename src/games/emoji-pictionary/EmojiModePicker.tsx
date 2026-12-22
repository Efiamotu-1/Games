import type { ModePickerProps } from '../registry'
import ThemeField from '../vote-game/ThemeField'
import { ROUND_OPTIONS, toEmojiMode } from './rules'

const THEME_CHIPS = ['Nollywood', 'Afrobeats', 'Football', 'Food', 'Animals', 'Cartoons', 'School']

export default function EmojiModePicker({ mode, onChange, disabled }: ModePickerProps) {
  const current = toEmojiMode(mode)
  return (
    <div className="space-y-5">
      <ThemeField
        value={current.theme}
        disabled={disabled}
        chips={THEME_CHIPS}
        placeholder="e.g. Nollywood films, Premier League, street food"
        onCommit={(theme) => onChange({ ...current, theme })}
        note={{ on: 'New emoji puzzles are written for this theme when the game starts.', off: 'Leave empty for the built-in puzzles.' }}
      />
      <div className="space-y-3">
        <p className="text-xs uppercase tracking-wide text-neutral-500">Puzzles</p>
        <div className="grid grid-cols-4 gap-2">
          {ROUND_OPTIONS.map((n) => (
            <button
              key={n}
              type="button"
              disabled={disabled}
              onClick={() => onChange({ ...current, totalRounds: n })}
              className={`rounded-xl border py-2.5 text-sm font-medium transition-all disabled:cursor-not-allowed disabled:opacity-60 ${
                current.totalRounds === n ? 'border-violet-400 bg-violet-500/15 text-violet-200' : 'border-neutral-800 text-neutral-400 hover:border-neutral-700'
              }`}
            >
              {n}
            </button>
          ))}
        </div>
      </div>
      <p className="text-xs text-neutral-500">
        Everyone sees the same emojis and races to type what they mean. Guess as often as you like. The faster you get it,
        the more you score.
      </p>
    </div>
  )
}
