/** A row of buttons for a mode picker. */
export default function OptionRow<T extends number | string>({
  label,
  options,
  value,
  onPick,
  disabled,
}: {
  label: string
  options: { value: T; label: string }[]
  value: T
  onPick: (value: T) => void
  disabled: boolean
}) {
  return (
    <div className="space-y-2">
      <p className="text-xs uppercase tracking-wide text-neutral-500">{label}</p>
      <div className="grid gap-2" style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}>
        {options.map((o) => (
          <button
            key={o.value}
            type="button"
            disabled={disabled}
            onClick={() => onPick(o.value)}
            className={`rounded-xl border py-2.5 text-sm font-medium transition-all disabled:cursor-not-allowed ${
              value === o.value ? 'border-violet-400 bg-violet-500/15 text-violet-200' : 'border-neutral-800 text-neutral-400 hover:border-neutral-700'
            } ${disabled ? 'opacity-60' : ''}`}
          >
            {o.label}
          </button>
        ))}
      </div>
    </div>
  )
}
