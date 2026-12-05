import { TEXT_LENGTHS, TEXT_TYPES, type TextLength, type TextType } from './types'

interface TextChooserProps {
  textType: TextType
  length: TextLength
  onChange: (patch: { textType?: TextType; length?: TextLength }) => void
  disabled?: boolean
}

export default function TextChooser({ textType, length, onChange, disabled = false }: TextChooserProps) {
  return (
    <div className="space-y-3">
      <ChipRow label="What to type">
        {TEXT_TYPES.map((t) => (
          <Chip key={t.id} active={textType === t.id} disabled={disabled} onClick={() => onChange({ textType: t.id })}>
            {t.label}
          </Chip>
        ))}
      </ChipRow>
      <ChipRow label="Length">
        {TEXT_LENGTHS.map((l) => (
          <Chip key={l.id} active={length === l.id} disabled={disabled} onClick={() => onChange({ length: l.id })}>
            {l.label}
          </Chip>
        ))}
      </ChipRow>
    </div>
  )
}

export function ChipRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="space-y-2">
      <p className="text-xs text-neutral-500">{label}</p>
      <div className="flex flex-wrap gap-2">{children}</div>
    </div>
  )
}

export function Chip({
  active,
  disabled,
  onClick,
  children,
}: {
  active: boolean
  disabled?: boolean
  onClick: () => void
  children: React.ReactNode
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={`rounded-full border px-3 py-1.5 text-xs font-medium transition-all disabled:cursor-not-allowed ${
        active
          ? 'border-violet-400 bg-violet-500/15 text-violet-200'
          : 'border-neutral-800 text-neutral-500 hover:border-neutral-700 hover:text-neutral-200'
      } ${disabled ? 'opacity-60' : ''}`}
    >
      {children}
    </button>
  )
}
