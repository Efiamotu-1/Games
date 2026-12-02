import type { ReactNode } from 'react'
import {
  BATTERY_BARS,
  CLEAR_POINTS,
  MAX_STRIKES,
  PERFECT_BONUS,
  PHASE_SECONDS,
  SHIFTS,
  SPEED_POINTS_PER_SECOND,
  STRIKE_PENALTY,
  TAG_POINTS,
} from './rules'

/** The full rules, shown before a game starts. `mode` decides how the game is won or lost. */
export default function HowToPlay({ mode }: { mode: 'solo' | 'friends' }) {
  return (
    <div className="space-y-4 text-left text-sm leading-relaxed text-neutral-300">
      <p>
        You are on night watch in a parking lot. Learn how it looks, then spot what is different after the camera
        glitches. There are {SHIFTS} shifts, and they get harder.
      </p>

      <Section title="Each shift has three steps">
        <ol className="space-y-2">
          <li>
            <b>1. Patrol ({PHASE_SECONDS.patrol}s).</b> Walk around and memorise the lot: the vending machine, the
            traffic cones, the dumpster, the wooden pallet, the concrete wheel stops, the colour of the streetlamp,
            and the clock in the corner of your screen.
          </li>
          <li>
            <b>2. Signal interference ({PHASE_SECONDS.glitch}s).</b> Static covers the screen while the lot is
            changed behind it.
          </li>
          <li>
            <b>3. Report ({PHASE_SECONDS.report}s).</b> Find what changed. Early shifts change one thing, later ones
            up to three, and some shifts change nothing at all.
          </li>
        </ol>
      </Section>

      <Section title="Controls">
        <ul className="list-disc space-y-1 pl-5">
          <li>Click the picture once to capture your mouse. Move the mouse to look around.</li>
          <li>
            <Key>W</Key> <Key>A</Key> <Key>S</Key> <Key>D</Key> walk. <Key>Esc</Key> frees your mouse.
          </li>
          <li>Click to tag whatever is under the white dot in the middle of the screen.</li>
        </ul>
      </Section>

      <Section title="How to report">
        <ul className="list-disc space-y-1 pl-5">
          <li>Aim the dot at the thing that changed and click.</li>
          <li>If something disappeared, click the empty spot where it used to be.</li>
          <li>
            If the camera clock in the corner is running backwards, press <Key>T</Key>. You cannot aim at it.
          </li>
          <li>
            If nothing changed, press <Key>C</Key> for ALL CLEAR. Only use it if you have tagged nothing. Calling it
            when something did change counts as a false report.
          </li>
        </ul>
        <p className="mt-2 text-neutral-400">
          Changes can be a colour, something added, missing, moved, tipped or floating, a figure standing in the fog,
          or a different sign or shelf. Subtle changes show up in later shifts.
        </p>
      </Section>

      <Section title="Scoring">
        <ul className="list-disc space-y-1 pl-5">
          <li>
            +{TAG_POINTS} for each anomaly, plus up to {PHASE_SECONDS.report * SPEED_POINTS_PER_SECOND} for being
            quick.
          </li>
          <li>+{CLEAR_POINTS} for a correct ALL CLEAR, plus the speed bonus.</li>
          <li>+{PERFECT_BONUS} for a perfect shift with no false reports.</li>
          <li>
            -{STRIKE_PENALTY} for each false report. After {MAX_STRIKES} in one shift you cannot report until the
            next.
          </li>
        </ul>
      </Section>

      <p className="rounded-lg border border-neutral-800 bg-neutral-900/70 p-3 text-neutral-300">
        {mode === 'solo' ? (
          <>
            A shift fails if you miss something or make {MAX_STRIKES} false reports. Every failed shift drains one of
            your {BATTERY_BARS} battery bars, and the patrol ends when the battery is dead. Survive all {SHIFTS}{' '}
            shifts.
          </>
        ) : (
          <>
            Everyone in the room plays the same {SHIFTS} shifts at the same moment, so the scene changes for all of
            you together. The highest total score wins. There is no battery in a match.
          </>
        )}
      </p>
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

function Key({ children }: { children: ReactNode }) {
  return (
    <kbd className="rounded border border-neutral-600 bg-neutral-800 px-1.5 py-0.5 font-mono text-xs text-neutral-100">
      {children}
    </kbd>
  )
}
