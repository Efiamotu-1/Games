import type { ReactNode } from 'react'
import { DARK_MAX, DARK_MIN, GRACE_SECONDS, LANE_LENGTH, LIVES, ON_MAX, ON_MIN, ROUND_SECONDS, WARMUP_SECONDS } from './rules'

/** The full rules, shown before a run starts. `mode` decides how the game is won. */
export default function HowToPlay({ mode }: { mode: 'solo' | 'friends' }) {
  return (
    <div className="space-y-4 text-left text-sm leading-relaxed text-neutral-300">
      <p>
        You are sneaking out through a foggy alley. Sprint {LANE_LENGTH} metres to the glowing{' '}
        <b>EXTRACTION DOOR</b> before the {ROUND_SECONDS}-second timer runs out. A security spotlight watches the
        lane, and it must never catch you moving.
      </p>

      <Section title="Watch the light indicator">
        <ul className="space-y-2">
          <li>
            <Badge className="border-emerald-400 text-emerald-300">DARKNESS — MOVE</Badge> The spotlight is off.
            Run with <Key>W</Key> <Key>A</Key> <Key>S</Key> <Key>D</Key>.
          </li>
          <li>
            <Badge className="border-amber-300 text-amber-200">BULB WARMING</Badge> The bulb buzzes and stutters for{' '}
            {WARMUP_SECONDS} seconds. This is your only warning. Start stopping now.
          </li>
          <li>
            <Badge className="border-red-500 text-red-300">EXPOSED — FREEZE!</Badge> The spotlight snaps on. Stand
            completely still until it goes dark again. That means no walking <i>and</i> no turning the camera.
          </li>
        </ul>
        <p className="mt-2 text-neutral-400">
          The light stays off for {DARK_MIN} to {DARK_MAX} seconds at a time (the warning is the end of that) and on
          for {ON_MIN} to {ON_MAX}. You get a quarter of a second ({GRACE_SECONDS}s) after it snaps on to come to a
          stop.
        </p>
      </Section>

      <Section title="If you get caught">
        <ul className="list-disc space-y-1 pl-5">
          <li>A red alert hits your bodycam and you are sent back to the start line.</li>
          <li>
            You lose 1 of your {LIVES} lives. With none left you are out. Your lives show as the battery in the top
            right.
          </li>
          <li>You can't act for a moment after being caught, and the light may still be on when you can.</li>
        </ul>
      </Section>

      <Section title="Controls">
        <ul className="list-disc space-y-1 pl-5">
          <li>Click the picture once to capture your mouse, then move the mouse to look around.</li>
          <li>
            <Key>W</Key> runs forward. <Key>A</Key> and <Key>D</Key> sidestep. <Key>S</Key> backs up slowly.{' '}
            <Key>Esc</Key> frees your mouse.
          </li>
          <li>Keep your mouse still while the light is on. Even a small flick counts as movement.</li>
        </ul>
        <p className="mt-2 text-neutral-400">
          Tip: let go of the keys the moment the bulb starts to stutter, rather than waiting for the light. You can
          always keep your eyes on the door, so look around while it is dark.
        </p>
      </Section>

      <p className="rounded-lg border border-neutral-800 bg-neutral-900/70 p-3 text-neutral-300">
        {mode === 'solo' ? (
          <>
            Reach the door before the timer ends and you win. Your best time is saved on this device. Run out of
            lives or time and the run is over.
          </>
        ) : (
          <>
            Everyone runs the same lane under the same light, so the spotlight snaps on for all of you together. You
            will see your friends as glowing visors in the fog, and see them get caught. The fastest to the door
            wins. If nobody makes it, whoever got furthest wins.
          </>
        )}
      </p>
      <p className="text-xs text-neutral-500">This game has flashing lights and loud sound effects.</p>
    </div>
  )
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h2 className="mb-1.5 text-[11px] font-semibold tracking-[0.2em] text-neutral-500 uppercase">{title}</h2>
      {children}
    </section>
  )
}

function Badge({ className, children }: { className: string; children: ReactNode }) {
  return (
    <span className={`mr-1 inline-block rounded border px-1.5 py-0.5 font-mono text-[11px] font-bold tracking-wider ${className}`}>
      {children}
    </span>
  )
}

function Key({ children }: { children: ReactNode }) {
  return (
    <kbd className="rounded border border-neutral-600 bg-neutral-800 px-1.5 py-0.5 font-mono text-xs text-neutral-100">
      {children}
    </kbd>
  )
}
