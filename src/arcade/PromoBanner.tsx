import { EVENT, eventSoon, eventWhen, hidePromo, usePromoVisible } from '../shared/promo'

/** A small notice at the top of the screen, over whatever the player is doing. It never takes focus from a game. */
export default function PromoBanner() {
  if (!usePromoVisible()) return null
  return (
    <div className="pointer-events-none fixed left-1/2 top-10 z-50 w-[min(26rem,calc(100vw-1.5rem))] -translate-x-1/2 animate-pop-in">
      <div
        role="status"
        className="pointer-events-auto flex items-start gap-3 rounded-2xl border border-amber-400/50 bg-neutral-950/95 px-4 py-3 shadow-[0_8px_40px_-8px_rgba(251,191,36,0.5)] backdrop-blur"
      >
        <span className="text-xl leading-none">⭐</span>
        <div className="min-w-0 flex-1 text-left">
          <p className="text-sm font-semibold text-amber-200">
            {EVENT.title} · {eventSoon()}
          </p>
          <p className="text-xs text-neutral-200">{eventWhen()} (Nigerian time)</p>
          <p className="mt-0.5 text-xs text-neutral-400">{EVENT.blurb}</p>
        </div>
        <button onClick={hidePromo} onPointerDown={(e) => e.preventDefault()} aria-label="Close" className="text-neutral-500 hover:text-neutral-200">
          ✕
        </button>
      </div>
    </div>
  )
}
