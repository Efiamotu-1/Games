/** "Seconds left", the big number and its bar, with the player's score beside it. */
export default function TimerHeader({ left, totalMs, score, scoreLabel }: { left: number; totalMs: number; score: number; scoreLabel: string }) {
  const seconds = Math.ceil(left / 1000)
  return (
    <div className="text-center space-y-2">
      <p className="text-xs font-semibold uppercase tracking-widest text-amber-300/90">Seconds left</p>
      <p className={`text-6xl font-bold tabular-nums ${seconds <= 5 ? 'text-rose-300' : ''}`}>{seconds}</p>
      <div className="mx-auto h-1.5 w-full max-w-xs overflow-hidden rounded-full bg-neutral-800">
        <div className="h-full rounded-full bg-amber-400 transition-[width] duration-100 ease-linear" style={{ width: `${(left / totalMs) * 100}%` }} />
      </div>
      <p className="text-xs uppercase tracking-widest text-neutral-500">
        {scoreLabel} <span className="text-neutral-200 tabular-nums">{score}</span>
      </p>
    </div>
  )
}
