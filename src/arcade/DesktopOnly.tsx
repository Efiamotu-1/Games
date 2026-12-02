/** Shown instead of a game that needs a keyboard and mouse, on a phone or tablet. */
export default function DesktopOnly({ name, onExit }: { name: string; onExit: () => void }) {
  return (
    <div className="min-h-screen flex flex-col items-center px-4 py-6 sm:py-10">
      <header className="w-full max-w-3xl flex items-center mb-6 sm:mb-10">
        <button onClick={onExit} className="flex items-center gap-2 text-base sm:text-lg font-semibold tracking-tight">
          <span className="inline-block w-2 h-2 sm:w-2.5 sm:h-2.5 rounded-full bg-violet-400 shadow-[0_0_12px_2px_rgba(167,139,250,0.7)]" />
          Party Arcade
        </button>
      </header>
      <main className="w-full max-w-md flex-1 flex flex-col items-center justify-center space-y-5 text-center animate-pop-in">
        <p className="text-5xl" aria-hidden>
          ⌨️
        </p>
        <h1 className="text-2xl font-semibold tracking-tight">{name} needs a computer</h1>
        <p className="text-sm leading-relaxed text-neutral-400">
          You play it with a mouse to look and aim and the keyboard to move, which a phone or tablet doesn&apos;t have.
          Open Party Arcade on a laptop or desktop to play it. Phantom Witness is built for touch, so that one is worth
          trying on your phone.
        </p>
        <button
          onClick={onExit}
          className="w-full rounded-xl bg-violet-500 py-3 font-semibold text-white transition-colors hover:bg-violet-400"
        >
          Back to arcade
        </button>
      </main>
    </div>
  )
}
