import { useEffect, useState } from 'react'

export const MAX_THEME = 60

export const cleanTheme = (value: unknown): string => (typeof value === 'string' ? value.replace(/\s+/g, ' ').trim().slice(0, MAX_THEME) : '')

/** A theme the host can type or pick from chips. Saved when they finish typing, not on every keystroke. */
export default function ThemeField({
  value,
  onCommit,
  disabled,
  chips,
  placeholder,
  note,
}: {
  value: string
  onCommit: (theme: string) => void
  disabled: boolean
  chips: string[]
  placeholder: string
  /** Shown under the chips, for when a theme is and is not set. */
  note: { on: string; off: string }
}) {
  const [text, setText] = useState(value)
  useEffect(() => setText(value), [value])
  const commit = (theme: string) => {
    const next = cleanTheme(theme)
    if (next !== value) onCommit(next)
  }
  return (
    <div className="space-y-2">
      <p className="text-xs uppercase tracking-wide text-neutral-500">Theme (optional)</p>
      <input
        value={text}
        disabled={disabled}
        maxLength={MAX_THEME}
        onChange={(e) => setText(e.target.value)}
        onBlur={() => commit(text)}
        onKeyDown={(e) => e.key === 'Enter' && commit(text)}
        placeholder={placeholder}
        className="w-full rounded-xl border border-neutral-700 bg-neutral-900 px-3 py-2.5 text-sm outline-none focus:border-violet-400 disabled:opacity-60"
      />
      <div className="flex flex-wrap gap-2">
        {chips.map((chip) => (
          <button
            key={chip}
            type="button"
            disabled={disabled}
            onClick={() => {
              const next = value === chip ? '' : chip
              setText(next)
              commit(next)
            }}
            className={`rounded-full border px-3 py-1 text-xs transition-colors disabled:opacity-60 ${
              value === chip ? 'border-violet-400 bg-violet-500/15 text-violet-200' : 'border-neutral-800 text-neutral-400 hover:border-neutral-600'
            }`}
          >
            {chip}
          </button>
        ))}
      </div>
      <p className="text-xs text-neutral-500">{value ? note.on : note.off}</p>
    </div>
  )
}
