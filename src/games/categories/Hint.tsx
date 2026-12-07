/** When the hint appears, and when it has filled in all but one letter. */
export const HINT_START_SECONDS = 8
const HINT_FULL_SECONDS = 26

/** One valid answer, revealed a letter at a time. Shared by room and solo play. */
export default function Hint({ word, elapsed }: { word: string; elapsed: number }) {
  const length = word.replace(/\s/g, '').length
  const progress = Math.min(1, (elapsed - HINT_START_SECONDS) / (HINT_FULL_SECONDS - HINT_START_SECONDS))
  const revealed = Math.min(length - 1, 1 + Math.floor(progress * Math.max(0, length - 2)))
  let position = 0
  const words = word.split(' ').map((part) =>
    [...part].map((char) => {
      const index = position++
      if (index >= revealed) return '_'
      return index === 0 ? char.toUpperCase() : char
    }),
  )
  return (
    <div className="space-y-1 text-center animate-pop-in">
      <p className="text-xs text-neutral-500">Stuck? One valid answer ({length} letters):</p>
      {/* Each word stays on one line; only whole words wrap */}
      <p className="flex flex-wrap justify-center gap-x-5 gap-y-1 font-mono-test text-lg font-semibold text-amber-200">
        {words.map((letters, i) => (
          <span key={i} className="whitespace-nowrap">
            {letters.join(' ')}
          </span>
        ))}
      </p>
    </div>
  )
}
