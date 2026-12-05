import { useEffect, useRef } from 'react'

interface PassageTextProps {
  target: string
  typed: string
  /** Character position of the rival being raced, if any. */
  ghostIndex?: number
}

/** The passage with typed characters marked right or wrong, the player's cursor and an optional rival cursor. */
export default function PassageText({ target, typed, ghostIndex }: PassageTextProps) {
  const cursor = useRef<HTMLSpanElement>(null)

  // Keeps the cursor in view on long passages. Only on typing, so scrolling away to look around isn't undone.
  useEffect(() => {
    if (typed.length > 0) cursor.current?.scrollIntoView({ block: 'nearest' })
  }, [typed.length])

  return (
    <>
      {target.split('').map((char, i) => {
        let cls = 'text-neutral-500'
        if (i < typed.length) {
          cls = typed[i] === char ? 'text-emerald-400' : 'text-rose-400 bg-rose-500/15 rounded'
        } else if (i === typed.length) {
          cls = 'text-neutral-200 border-b-2 border-violet-400 caret'
        }
        return (
          <span
            key={i}
            ref={i === typed.length ? cursor : undefined}
            className={i === ghostIndex ? `${cls} bg-amber-400/40 rounded` : cls}
          >
            {char}
          </span>
        )
      })}
    </>
  )
}
