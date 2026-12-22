import { useEffect, useState } from 'react'
import type { ModePickerProps } from '../registry'
import OptionRow from '../timed-run/OptionRow'
import type { VoteMode } from './VoteMatch'

export const VOTE_SECONDS = [15, 25, 40] as const
export const VOTE_ROUNDS = [5, 8, 12] as const
export const MAX_THEME = 60
export const DEFAULT_VOTE_MODE: VoteMode = { seconds: 25, rounds: 8, theme: '' }
const THEME_CHIPS = ['Office', 'School', 'Family', 'Nigeria', 'Football', 'Movies', 'Food']

export function toVoteMode(mode: Record<string, unknown>): VoteMode {
  return {
    seconds: (VOTE_SECONDS as readonly number[]).includes(mode.seconds as number) ? (mode.seconds as number) : DEFAULT_VOTE_MODE.seconds,
    rounds: (VOTE_ROUNDS as readonly number[]).includes(mode.rounds as number) ? (mode.rounds as number) : DEFAULT_VOTE_MODE.rounds,
    theme: typeof mode.theme === 'string' ? mode.theme.replace(/\s+/g, ' ').trim().slice(0, MAX_THEME) : '',
  }
}

/** The host's settings for a voting game: rounds, time to vote in each, and an optional theme for the prompts. */
export function makeVoteModePicker(blurb: string) {
  return function VoteModePicker({ mode, onChange, disabled }: ModePickerProps) {
    const current = toVoteMode(mode)
    // Typed locally and saved when the host is done, so the room isn't updated on every keystroke.
    const [text, setText] = useState(current.theme)
    useEffect(() => setText(current.theme), [current.theme])
    const commit = (theme: string) => {
      const next = theme.replace(/\s+/g, ' ').trim().slice(0, MAX_THEME)
      if (next !== current.theme) onChange({ ...current, theme: next })
    }

    return (
      <div className="space-y-5">
        <div className="space-y-2">
          <p className="text-xs uppercase tracking-wide text-neutral-500">Theme (optional)</p>
          <input
            value={text}
            disabled={disabled}
            maxLength={MAX_THEME}
            onChange={(e) => setText(e.target.value)}
            onBlur={() => commit(text)}
            onKeyDown={(e) => e.key === 'Enter' && commit(text)}
            placeholder="e.g. our office, Lagos life, football fans"
            className="w-full rounded-xl border border-neutral-700 bg-neutral-900 px-3 py-2.5 text-sm outline-none focus:border-violet-400 disabled:opacity-60"
          />
          <div className="flex flex-wrap gap-2">
            {THEME_CHIPS.map((chip) => (
              <button
                key={chip}
                type="button"
                disabled={disabled}
                onClick={() => {
                  const next = current.theme === chip ? '' : chip
                  setText(next)
                  commit(next)
                }}
                className={`rounded-full border px-3 py-1 text-xs transition-colors disabled:opacity-60 ${
                  current.theme === chip ? 'border-violet-400 bg-violet-500/15 text-violet-200' : 'border-neutral-800 text-neutral-400 hover:border-neutral-600'
                }`}
              >
                {chip}
              </button>
            ))}
          </div>
          <p className="text-xs text-neutral-500">{current.theme ? 'Fresh prompts are written for this theme when the game starts.' : 'Leave empty for the classic prompts.'}</p>
        </div>
        <OptionRow
          label="Rounds"
          options={VOTE_ROUNDS.map((n) => ({ value: n, label: String(n) }))}
          value={current.rounds}
          onPick={(rounds) => onChange({ ...current, rounds })}
          disabled={disabled}
        />
        <OptionRow
          label="Time to vote"
          options={VOTE_SECONDS.map((n) => ({ value: n, label: `${n}s` }))}
          value={current.seconds}
          onPick={(seconds) => onChange({ ...current, seconds })}
          disabled={disabled}
        />
        <p className="text-xs text-neutral-500">{blurb}</p>
      </div>
    )
  }
}
