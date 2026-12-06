import type { ModePickerProps } from '../registry'
import { LIMIT_OPTIONS, ROUND_OPTIONS, toTwentyQMode, type TwentyQMode } from './types'

export default function TwentyQuestionsModePicker({ mode, onChange, disabled }: ModePickerProps) {
  const current = toTwentyQMode(mode)

  function update(patch: Partial<TwentyQMode>) {
    if (!disabled) onChange({ ...current, ...patch })
  }

  return (
    <div className="space-y-5">
      <Section label="Questions allowed">
        <div className="grid grid-cols-3 gap-2">
          {LIMIT_OPTIONS.map((n) => (
            <Choice key={n} active={current.limit === n} disabled={disabled} onClick={() => update({ limit: n })}>
              {n}
            </Choice>
          ))}
        </div>
      </Section>
      <Section label="Turns as thinker, per player">
        <div className="grid grid-cols-3 gap-2">
          {ROUND_OPTIONS.map((n) => (
            <Choice key={n} active={current.rounds === n} disabled={disabled} onClick={() => update({ rounds: n })}>
              {n}
            </Choice>
          ))}
        </div>
      </Section>
      <p className="text-xs text-neutral-500">
        One player thinks of something and everyone else takes turns asking yes/no questions to find out what it is. Guess it
        early to score more. Stump the group and the thinker scores instead.
      </p>
    </div>
  )
}

function Section({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="space-y-2">
      <p className="text-xs uppercase tracking-wide text-neutral-500">{label}</p>
      {children}
    </div>
  )
}

function Choice({
  active,
  disabled,
  onClick,
  children,
}: {
  active: boolean
  disabled: boolean
  onClick: () => void
  children: React.ReactNode
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={`rounded-xl border py-2.5 text-sm font-medium transition-all disabled:cursor-not-allowed ${
        active
          ? 'border-violet-400 bg-violet-500/15 text-violet-200'
          : 'border-neutral-800 text-neutral-400 hover:border-neutral-700 hover:text-neutral-200'
      } ${disabled ? 'opacity-60' : ''}`}
    >
      {children}
    </button>
  )
}
