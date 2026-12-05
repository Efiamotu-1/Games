import type { ModePickerProps } from '../registry'
import type { RaceMode } from './types'
import { MAX_ROUND_SECONDS, MIN_ROUND_SECONDS, MODE_INFO, toRaceMode } from './types'
import ModeInfoButton from './ModeInfoButton'
import TextChooser from './TextChooser'

export default function TypingWarsModePicker({ mode, onChange, disabled }: ModePickerProps) {
  const current: RaceMode = toRaceMode(mode)

  function toggle(key: 'noBackspace' | 'noPeek' | 'suddenDeath' | 'eliminationRounds') {
    if (disabled) return
    onChange({ ...current, [key]: !current[key] })
  }

  function setRoundSeconds(seconds: number) {
    if (disabled) return
    const clamped = Math.min(MAX_ROUND_SECONDS, Math.max(MIN_ROUND_SECONDS, seconds))
    onChange({ ...current, roundSeconds: clamped })
  }

  const minutes = Math.floor(current.roundSeconds / 60)
  const seconds = current.roundSeconds % 60

  return (
    <div className="space-y-3">
      <TextChooser
        textType={current.textType}
        length={current.length}
        disabled={disabled}
        onChange={(patch) => {
          if (!disabled) onChange({ ...current, ...patch })
        }}
      />
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        <ModeToggle
          label={MODE_INFO.noBackspace.label}
          description={MODE_INFO.noBackspace.description}
          checked={current.noBackspace}
          disabled={disabled}
          onClick={() => toggle('noBackspace')}
        />
        <ModeToggle
          label={MODE_INFO.noPeek.label}
          description={MODE_INFO.noPeek.description}
          checked={current.noPeek}
          disabled={disabled}
          onClick={() => toggle('noPeek')}
        />
        <ModeToggle
          label={MODE_INFO.suddenDeath.label}
          description={MODE_INFO.suddenDeath.description}
          checked={current.suddenDeath}
          disabled={disabled}
          onClick={() => toggle('suddenDeath')}
        />
        <ModeToggle
          label={MODE_INFO.eliminationRounds.label}
          description={MODE_INFO.eliminationRounds.description}
          checked={current.eliminationRounds}
          disabled={disabled}
          onClick={() => toggle('eliminationRounds')}
        />
      </div>
      {current.noPeek && (
        <p className="text-xs text-neutral-500">
          No Peek: passage is hidden — hold the button to reveal it while typing.
        </p>
      )}

      {current.eliminationRounds && (
        <div className="rounded-xl border border-neutral-800 bg-neutral-900/40 p-3 space-y-2">
          <p className="text-xs text-neutral-400">
            Last place is eliminated each round until one winner remains. Set the time limit per round:
          </p>
          <div className="flex items-center gap-2">
            <label className="flex items-center gap-1.5 text-sm">
              <input
                type="number"
                min={0}
                max={Math.floor(MAX_ROUND_SECONDS / 60)}
                value={minutes}
                disabled={disabled}
                onChange={(e) => setRoundSeconds(Number(e.target.value || 0) * 60 + seconds)}
                className="w-16 rounded-lg border border-neutral-700 bg-neutral-950 px-2 py-1.5 text-center outline-none focus:border-violet-400 disabled:opacity-60"
              />
              <span className="text-neutral-500">min</span>
            </label>
            <label className="flex items-center gap-1.5 text-sm">
              <input
                type="number"
                min={0}
                max={59}
                value={seconds}
                disabled={disabled}
                onChange={(e) => setRoundSeconds(minutes * 60 + Number(e.target.value || 0))}
                className="w-16 rounded-lg border border-neutral-700 bg-neutral-950 px-2 py-1.5 text-center outline-none focus:border-violet-400 disabled:opacity-60"
              />
              <span className="text-neutral-500">sec</span>
            </label>
            <span className="text-xs text-neutral-600 ml-auto">
              {MIN_ROUND_SECONDS}s–{Math.floor(MAX_ROUND_SECONDS / 60)}min
            </span>
          </div>
        </div>
      )}
    </div>
  )
}

function ModeToggle({
  label,
  description,
  checked,
  disabled,
  onClick,
}: {
  label: string
  description: string
  checked: boolean
  disabled: boolean
  onClick: () => void
}) {
  return (
    <div
      className={`relative flex items-center gap-1.5 py-2.5 px-2 rounded-xl border text-sm font-medium transition-all ${
        checked
          ? 'border-violet-400 bg-violet-500/15 text-violet-200'
          : 'border-neutral-800 text-neutral-400 hover:border-neutral-700 hover:text-neutral-200'
      } ${disabled ? 'opacity-60' : ''}`}
    >
      <button
        type="button"
        onClick={onClick}
        disabled={disabled}
        className="flex-1 text-left disabled:cursor-not-allowed"
      >
        {label}
      </button>
      <ModeInfoButton title={label} description={description} />
    </div>
  )
}
