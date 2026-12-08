import type { ModePickerProps } from '../registry'
import { KINDS, LIVES_OPTIONS, toMemoryMode, type MemoryMode } from './rules'

export default function MemoryModePicker({ mode, onChange, disabled }: ModePickerProps) {
  const current = toMemoryMode(mode)

  function update(patch: Partial<MemoryMode>) {
    if (!disabled) onChange({ ...current, ...patch })
  }

  const button = (active: boolean) =>
    `rounded-xl border py-2.5 text-sm font-medium transition-all disabled:cursor-not-allowed ${
      active ? 'border-violet-400 bg-violet-500/15 text-violet-200' : 'border-neutral-800 text-neutral-400 hover:border-neutral-700'
    } ${disabled ? 'opacity-60' : ''}`

  return (
    <div className="space-y-5">
      <div className="space-y-2">
        <p className="text-xs uppercase tracking-wide text-neutral-500">Remember</p>
        <div className="grid grid-cols-2 gap-2">
          {KINDS.map((k) => (
            <button key={k.id} type="button" disabled={disabled} onClick={() => update({ kind: k.id })} className={button(current.kind === k.id)}>
              {k.label}
            </button>
          ))}
        </div>
        <p className="text-xs text-neutral-500">{KINDS.find((k) => k.id === current.kind)?.description}</p>
      </div>
      <div className="space-y-2">
        <p className="text-xs uppercase tracking-wide text-neutral-500">Lives</p>
        <div className="grid grid-cols-3 gap-2">
          {LIVES_OPTIONS.map((n) => (
            <button key={n} type="button" disabled={disabled} onClick={() => update({ lives: n })} className={button(current.lives === n)}>
              {n}
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}
