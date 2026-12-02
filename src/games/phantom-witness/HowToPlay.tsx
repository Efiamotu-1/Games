import type { ReactNode } from 'react'
import {
  CORRECT_POINTS,
  INCIDENT_SECONDS,
  INTERROGATION_SECONDS,
  PASS_MARK,
  QUESTIONS_PER_ROUND,
  ROUNDS,
  SPEED_POINTS,
} from './incident'

/** The full rules, shown before a game starts. `mode` decides how the game is won. */
export default function HowToPlay({ mode }: { mode: 'solo' | 'friends' }) {
  return (
    <div className="space-y-4 text-left text-sm leading-relaxed text-neutral-300">
      <p>
        You are the only witness to something that happened tonight. Your bodycam recorded it, but the feed freezes
        before you can review it. Remember what you saw, then answer the detective. There are {ROUNDS} rounds, and every
        round is a new incident in a new place, from rooftops to docks to train platforms.
      </p>

      <Section title="Each round has three steps">
        <ol className="space-y-2">
          <li>
            <b>1. Incident recording ({INCIDENT_SECONDS}s).</b> A vehicle drives past with its headlights flashing,
            things drop to the ground, a signal sounds, and a three-digit code flashes up on a display. What the
            vehicle and the things are changes with the place. Count things and note colors. It is over quickly, and
            you cannot rewind.
          </li>
          <li>
            <b>2. Interrogation ({INTERROGATION_SECONDS}s).</b> The feed freezes and glitches. You get{' '}
            {QUESTIONS_PER_ROUND} multiple-choice questions about what really happened. Press <Key>A</Key>{' '}
            <Key>B</Key> <Key>C</Key> <Key>D</Key> or <Key>1</Key>–<Key>4</Key>, or click an answer. Questions come
            from the incident you just watched, so each round asks different things.
          </li>
          <li>
            <b>3. Replay.</b> The incident plays again so you can see the truth and where you went wrong.
          </li>
        </ol>
      </Section>

      <Section title="Tips">
        <ul className="list-disc space-y-1 pl-5">
          <li>You do not need to touch anything while recording. Just keep your eyes open and look across the scene.</li>
          <li>
            The lights and the siren both come in counts. Tally them as they happen rather than guessing afterwards.
          </li>
          <li>
            Catch the display early. The code is only on screen for about a second, and which moment it appears
            changes every round.
          </li>
        </ul>
      </Section>

      <Section title="Scoring">
        <ul className="list-disc space-y-1 pl-5">
          <li>
            +{CORRECT_POINTS} for each right answer, plus up to {SPEED_POINTS} more for answering quickly. A wrong
            answer scores nothing.
          </li>
          <li>The faster you answer, the bigger the bonus, so don't waste time once you know.</li>
        </ul>
      </Section>

      <p className="rounded-lg border border-neutral-800 bg-neutral-900/70 p-3 text-neutral-300">
        {mode === 'solo' ? (
          <>
            This is a streak challenge. A round counts as passed with {PASS_MARK} of {QUESTIONS_PER_ROUND} answers
            right, and passing keeps your streak alive. Fail a round and the streak ends. Pass all {ROUNDS} to become
            a certified witness.
          </>
        ) : (
          <>
            Everyone in the room watches the exact same incident at the same moment and answers the same questions.
            The speed bonus makes it a race, so the fastest right answers win. You'll see how many questions each
            friend has answered. The highest total after {ROUNDS} rounds wins.
          </>
        )}
      </p>
      <p className="text-xs text-neutral-500">This game has flashing lights and sound effects.</p>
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
