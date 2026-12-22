import { EVENT, eventIsOn, eventWhen, timeLeft } from '../shared/promo'
import { useNow } from '../shared/useNow'

/** On the home screen: a live countdown to the event, then "happening now" while it runs. */
export default function EventCountdown() {
  const now = useNow(1000)
  if (!eventIsOn(now)) return null
  const left = timeLeft(now)
  const parts = left
    ? [
        ['days', left.days],
        ['hours', left.hours],
        ['min', left.minutes],
        ['sec', left.seconds],
      ]
    : []

  return (
    <div className="rounded-3xl border border-amber-400/40 bg-gradient-to-br from-amber-400/15 to-amber-400/5 p-5 text-center shadow-[0_0_40px_-12px_rgba(251,191,36,0.5)] space-y-3">
      <p className="text-xs font-semibold uppercase tracking-widest text-amber-300">⭐ {EVENT.title}</p>
      <p className="text-lg sm:text-xl font-semibold text-amber-100">{eventWhen()} · Nigerian time</p>
      {left ? (
        <div className="flex justify-center gap-2 sm:gap-3" aria-label="Time left">
          {parts.map(([label, value]) => (
            <div key={label} className="w-16 rounded-xl border border-amber-400/30 bg-neutral-950/50 py-2">
              <p className="text-2xl font-bold tabular-nums text-amber-100">{String(value).padStart(2, '0')}</p>
              <p className="text-[10px] uppercase tracking-wide text-amber-200/70">{label}</p>
            </div>
          ))}
        </div>
      ) : (
        <p className="text-2xl font-bold text-amber-100">Happening now!</p>
      )}
      <p className="text-xs text-amber-100/70">{EVENT.blurb}</p>
    </div>
  )
}
