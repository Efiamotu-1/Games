import { COLOURS, ERASER, SIZES } from './pen'

export default function PenTools({
  colour,
  size,
  onColour,
  onSize,
  onUndo,
  onClear,
}: {
  colour: string
  size: number
  onColour: (colour: string) => void
  onSize: (size: number) => void
  onUndo: () => void
  onClear: () => void
}) {
  return (
    <div className="flex flex-wrap items-center justify-center gap-2">
      {COLOURS.map((c) => (
        <button
          key={c}
          onClick={() => onColour(c)}
          aria-label={`Colour ${c}`}
          aria-pressed={colour === c}
          className={`h-8 w-8 rounded-full border-2 ${colour === c ? 'border-violet-400 scale-110' : 'border-neutral-700'}`}
          style={{ backgroundColor: c }}
        />
      ))}
      <div className="flex gap-2">
        {SIZES.map((s) => (
          <button
            key={s}
            onClick={() => onSize(s)}
            aria-label={`Pen size ${s}`}
            aria-pressed={size === s}
            className={`flex h-8 w-8 items-center justify-center rounded-lg border ${size === s ? 'border-violet-400' : 'border-neutral-700'}`}
          >
            <span className="rounded-full bg-neutral-200" style={{ width: s / 1.5 + 2, height: s / 1.5 + 2 }} />
          </button>
        ))}
      </div>
      <ToolButton active={colour === ERASER} onClick={() => onColour(ERASER)}>Eraser</ToolButton>
      <ToolButton onClick={onUndo}>Undo</ToolButton>
      <ToolButton onClick={onClear}>Clear</ToolButton>
    </div>
  )
}

function ToolButton({ active, onClick, children }: { active?: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      onClick={onClick}
      aria-pressed={active}
      className={`h-8 rounded-lg border px-3 text-xs ${active ? 'border-violet-400 text-violet-200' : 'border-neutral-700 text-neutral-300'} hover:border-neutral-500`}
    >
      {children}
    </button>
  )
}
