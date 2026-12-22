import type { ModePickerProps } from '../registry'
import OptionRow from '../timed-run/OptionRow'
import type { VoteMode } from './VoteMatch'
import ThemeField, { cleanTheme } from './ThemeField'

export const VOTE_SECONDS = [15, 25, 40] as const
export const VOTE_ROUNDS = [5, 8, 12] as const
export const DEFAULT_VOTE_MODE: VoteMode = { seconds: 25, rounds: 8, theme: '' }
const THEME_CHIPS = ['Office', 'School', 'Family', 'Nigeria', 'Football', 'Movies', 'Food']

export function toVoteMode(mode: Record<string, unknown>): VoteMode {
  return {
    seconds: (VOTE_SECONDS as readonly number[]).includes(mode.seconds as number) ? (mode.seconds as number) : DEFAULT_VOTE_MODE.seconds,
    rounds: (VOTE_ROUNDS as readonly number[]).includes(mode.rounds as number) ? (mode.rounds as number) : DEFAULT_VOTE_MODE.rounds,
    theme: cleanTheme(mode.theme),
  }
}

/** The host's settings for a voting game: rounds, time to vote in each, and an optional theme for the prompts. */
export function makeVoteModePicker(blurb: string) {
  return function VoteModePicker({ mode, onChange, disabled }: ModePickerProps) {
    const current = toVoteMode(mode)
    return (
      <div className="space-y-5">
        <ThemeField
          value={current.theme}
          disabled={disabled}
          chips={THEME_CHIPS}
          placeholder="e.g. our office, Lagos life, football fans"
          onCommit={(theme) => onChange({ ...current, theme })}
          note={{ on: 'Fresh prompts are written for this theme when the game starts.', off: 'Leave empty for the classic prompts.' }}
        />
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
