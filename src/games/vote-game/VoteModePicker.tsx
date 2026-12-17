import type { ModePickerProps } from '../registry'
import OptionRow from '../timed-run/OptionRow'
import type { VoteMode } from './VoteMatch'

export const VOTE_SECONDS = [15, 25, 40] as const
export const VOTE_ROUNDS = [5, 8, 12] as const
export const DEFAULT_VOTE_MODE: VoteMode = { seconds: 25, rounds: 8 }

export function toVoteMode(mode: Record<string, unknown>): VoteMode {
  return {
    seconds: (VOTE_SECONDS as readonly number[]).includes(mode.seconds as number) ? (mode.seconds as number) : DEFAULT_VOTE_MODE.seconds,
    rounds: (VOTE_ROUNDS as readonly number[]).includes(mode.rounds as number) ? (mode.rounds as number) : DEFAULT_VOTE_MODE.rounds,
  }
}

/** The host's settings for a voting game: rounds, and time to vote in each. */
export function makeVoteModePicker(blurb: string) {
  return function VoteModePicker({ mode, onChange, disabled }: ModePickerProps) {
    const current = toVoteMode(mode)
    return (
      <div className="space-y-5">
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
