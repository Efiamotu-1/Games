import { useEffect, useState } from 'react'
import { play } from '../shared/effects'
import { setMusicQuiet, startMusic, stopMusic } from '../shared/music'
import { armAudio, isSoundOn, setSound } from '../shared/sound'
import { useVoice } from '../shared/voice'

/**
 * The speaker button at the top of the screen. It turns both the effects and the background music on and off.
 * `stage` is for the full-screen 3D games, whose camera readouts already fill the corners. `inline` puts it where it
 * is written, for a header that has a place for it.
 */
export default function SoundButton({ music, stage = false, inline = false }: { music: boolean; stage?: boolean; inline?: boolean }) {
  const [on, setOn] = useState(isSoundOn)
  const inCall = useVoice().status === 'on'

  useEffect(() => {
    // With sound already on from an earlier visit, the browser still wants a click or key press before it will play.
    const arm = () => {
      if (isSoundOn()) armAudio()
    }
    window.addEventListener('pointerdown', arm, true)
    window.addEventListener('keydown', arm, true)
    return () => {
      window.removeEventListener('pointerdown', arm, true)
      window.removeEventListener('keydown', arm, true)
    }
  }, [])

  useEffect(() => setMusicQuiet(inCall), [inCall])

  // Narrow screens have no free corner, so pages leave room for the button (see index.css).
  useEffect(() => {
    if (stage || inline) return
    document.body.classList.add('with-sound')
    return () => document.body.classList.remove('with-sound')
  }, [stage, inline])

  useEffect(() => {
    if (!on || !music) return
    startMusic()
    return stopMusic
  }, [on, music])

  function toggle() {
    setSound(!on)
    setOn(!on)
    // A short sound to show it worked, once the audio has had a moment to start.
    if (!on) window.setTimeout(() => play('right'), 60)
  }

  const label = on ? 'Mute sound' : 'Unmute sound'
  return (
    <button
      type="button"
      onClick={toggle}
      // Keeps the cursor (and a phone's keyboard) in the game.
      onPointerDown={(e) => e.preventDefault()}
      onMouseDown={(e) => e.preventDefault()}
      aria-label={label}
      title={label}
      // It scrolls away with the top of the page, and an open chat window covers it.
      className={`flex h-10 w-10 items-center justify-center rounded-full border bg-neutral-950/90 transition-colors ${
        inline ? 'shrink-0' : stage ? 'absolute top-10 left-1/2 -translate-x-1/2 z-[55] sm:top-[5.5rem] sm:left-auto sm:right-8 sm:translate-x-0' : 'absolute top-3 right-3 z-30 sm:top-5 sm:right-5'
      } ${on ? 'border-violet-400/60 text-violet-200' : 'border-neutral-700 text-neutral-400 hover:border-neutral-500'}`}
    >
      <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" />
        {on ? <path d="M15.5 9a4.5 4.5 0 0 1 0 6M18 6.5a8 8 0 0 1 0 11" /> : <path d="M16 9.5l5 5M21 9.5l-5 5" />}
      </svg>
    </button>
  )
}
