import { useEffect, useRef, useState, type ReactNode, type RefObject } from 'react'

/**
 * Fixed bodycam overlay. It ignores the pointer except for its buttons. Pass game-specific readouts as
 * children, and give any interactive child `pointer-events-auto`.
 */
export default function BodycamHud({
  onExit,
  unit = 'AXON BODY 3 - UNIT 404',
  battery = 3,
  clockReversed = false,
  status,
  children,
}: {
  onExit: () => void
  unit?: string
  /** Remaining battery bars, 0 to 3. */
  battery?: number
  clockReversed?: boolean
  /** Extra lines under the REC dot. */
  status?: ReactNode
  children?: ReactNode
}) {
  return (
    <div className="pointer-events-none absolute inset-0 font-mono text-white/90 [text-shadow:0_1px_3px_rgb(0_0_0/0.9)]">
      <CornerBracket className="top-4 left-4 border-t-2 border-l-2" />
      <CornerBracket className="top-4 right-4 border-t-2 border-r-2" />
      <CornerBracket className="bottom-4 left-4 border-b-2 border-l-2" />
      <CornerBracket className="right-4 bottom-4 border-r-2 border-b-2" />

      <div className="absolute top-8 left-8 space-y-2">
        <div className="flex items-center gap-2 text-sm font-bold tracking-[0.25em]">
          <RecDot />
          REC
        </div>
        {status}
      </div>

      <div className="absolute top-8 right-8 flex flex-col items-end gap-1 text-[11px] tracking-wider sm:text-sm">
        <Timestamp reversed={clockReversed} />
        <div className="flex items-center gap-2">
          <span>{unit}</span>
          <BatteryIcon bars={battery} />
        </div>
      </div>

      {children}

      <button
        type="button"
        onClick={(e) => {
          e.currentTarget.blur()
          if (document.pointerLockElement) document.exitPointerLock()
          onExit()
        }}
        className="pointer-events-auto absolute bottom-8 left-8 z-30 cursor-pointer rounded border border-white/40 bg-black/60 px-4 py-2 text-xs font-semibold tracking-[0.2em] uppercase transition-colors hover:border-white hover:bg-white/15 focus-visible:outline-2 focus-visible:outline-white"
      >
        ← Exit to Arcade
      </button>
    </div>
  )
}

function CornerBracket({ className }: { className: string }) {
  return <span aria-hidden className={`absolute h-10 w-10 border-white/70 ${className}`} />
}

function RecDot() {
  const dot = useRef<HTMLSpanElement>(null)
  useBlink(dot)
  return <span ref={dot} aria-hidden className="h-3 w-3 rounded-full bg-red-600 shadow-[0_0_10px_2px_rgb(220_38_38/0.8)]" />
}

/** Hard on/off blink, once per second, like a recording tally light. */
function useBlink(ref: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const animation = ref.current?.animate(
      [{ opacity: 1 }, { opacity: 0.15, offset: 0.5 }, { opacity: 0.15 }],
      { duration: 1000, iterations: Infinity, easing: 'step-end' },
    )
    return () => animation?.cancel()
  }, [ref])
}

function formatTimestamp(date: Date) {
  const pad = (n: number) => String(n).padStart(2, '0')
  const offset = -date.getTimezoneOffset()
  const sign = offset < 0 ? '-' : '+'
  const zone = `${sign}${pad(Math.floor(Math.abs(offset) / 60))}${pad(Math.abs(offset) % 60)}`
  const day = `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
  const time = `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`
  return `${day} ${time} ${zone}`
}

// Owns its own state so the once-a-second tick re-renders nothing else.
function Timestamp({ reversed }: { reversed: boolean }) {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const turnedAt = Date.now()
    // Reversed time counts back from the moment the reversal began.
    const read = () => new Date(reversed ? 2 * turnedAt - Date.now() : Date.now())
    setNow(read())
    // Polls faster than 1 Hz so a displayed second is never skipped.
    const id = window.setInterval(() => setNow(read()), 250)
    return () => window.clearInterval(id)
  }, [reversed])
  return <time dateTime={now.toISOString()}>{formatTimestamp(now)}</time>
}

function BatteryIcon({ bars }: { bars: number }) {
  return (
    <svg
      role="img"
      aria-label={`Battery ${bars} of 3 bars`}
      width="28"
      height="13"
      viewBox="0 0 28 13"
      fill="none"
      className={bars <= 1 ? 'text-red-500' : undefined}
    >
      <rect x="0.75" y="0.75" width="23.5" height="11.5" rx="2" stroke="currentColor" strokeWidth="1.5" />
      <rect x="25.5" y="4" width="2.5" height="5" rx="0.5" fill="currentColor" />
      {[3, 8, 13].slice(0, bars).map((x) => (
        <rect key={x} x={x} y="3" width="4" height="7" fill="currentColor" />
      ))}
    </svg>
  )
}
