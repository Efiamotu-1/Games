import type { ReactNode } from 'react'
import { BUILT_BY, CONTACT, LEGAL_UPDATED } from '../shared/legal'

export type LegalKind = 'terms' | 'privacy'

const P = ({ children }: { children: ReactNode }) => <p className="text-sm leading-relaxed text-neutral-300">{children}</p>
const H = ({ children }: { children: ReactNode }) => <h2 className="pt-2 text-base font-semibold text-white">{children}</h2>

function Terms() {
  return (
    <>
      <P>Party Arcade is free to play. You don't pay to make a room, join one, or take part in a Special Edition.</P>

      <H>Playing</H>
      <P>
        Use a nickname that's fine for everyone in the room to read. Don't send hateful or threatening messages. Play it straight: no scripts,
        no fake players, nothing to get a better ranking or an extra reward. A host can remove someone from their room, and I can block
        anyone who keeps spoiling it for others.
      </P>

      <H>Prizes and rewards</H>
      <P>
        Some Special Editions have a cash prize. The winner is whoever tops the ranking, so it's skill, not luck. The games and the scoring are
        shown on the edition itself. If there's a tie, the edition says how it is settled.
      </P>
      <P>
        People who take part can also claim free airtime or data. It's one reward per player and one per phone number for each edition, and the
        number has to be on the network you pick. Please double-check the number. Airtime sent to a wrong number can't be taken back.
      </P>
      <P>
        If a prize or reward looks like it was won by cheating, or there was a mistake in the ranking, I may hold it back until it's sorted out,
        and my decision is final. Rewards also depend on the airtime and payment services working, so I can't promise a time.
      </P>

      <H>The app</H>
      <P>
        I try to keep it running, but games can pause or end early and scores can get lost. The name, the look and the code belong to whoever
        built it. Sharing links and screenshots of your own games is fine. I may change the games or these terms, and the date at the bottom
        shows the latest version.
      </P>
    </>
  )
}

function Privacy() {
  return (
    <>
      <P>I keep what's needed to run the games and send rewards. I don't sell it, and there are no ads.</P>

      <H>What the app keeps</H>
      <P>
        Your nickname, your room, your scores and the messages you send in a room chat. A random id stored in your browser so your points
        stay yours if you leave and come back. If you add an email in a room, only a scrambled version of it is saved.
      </P>
      <P>
        When you open the app it also notes the country and city your connection seems to be in, whether you're on a phone or a computer, and
        which link or site sent you. Your IP address isn't saved.
      </P>
      <P>
        If you claim airtime or data, it keeps your phone number and network, only to send you the reward. If you win a cash prize, it keeps
        your bank details, only to pay you.
      </P>

      <H>Other services</H>
      <P>
        The app runs on a hosting and database service, airtime and data are sent through a reseller, cash prizes are paid through a payment
        service, and voice chat in a room goes through a voice-call service. Each gets only what it needs for its part.
      </P>

      <H>Your choices</H>
      <P>
        You can play without adding an email, and you never have to claim a reward, so nobody has to give a number. You can ask what I hold
        about you or ask me to delete it, including a phone number from a reward claim. The one exception is a record of a prize that was
        already paid. In Nigeria you also have rights under the Nigeria Data Protection Act, and you can complain to the Nigeria Data
        Protection Commission.
      </P>
    </>
  )
}

export default function LegalPage({ kind, onExit }: { kind: LegalKind; onExit: () => void }) {
  return (
    <div className="min-h-screen px-4 py-8">
      <div className="mx-auto max-w-2xl space-y-4">
        <button onClick={onExit} className="text-sm text-neutral-400 hover:text-white">
          ← Back to the games
        </button>
        <h1 className="text-2xl font-bold text-white">{kind === 'terms' ? 'Terms of use' : 'Privacy'}</h1>
        {kind === 'terms' ? <Terms /> : <Privacy />}
        {CONTACT && (
          <>
            <H>Questions, or if the app stops working</H>
            <P>
              Write to{' '}
              <a href={`mailto:${CONTACT}`} className="underline">
                {CONTACT}
              </a>
              .
            </P>
          </>
        )}
        <p className="border-t border-neutral-800 pt-4 text-xs text-neutral-500">
          © {new Date().getFullYear()} Party Arcade{BUILT_BY ? ` · ${BUILT_BY}` : ''} · Updated {LEGAL_UPDATED}
        </p>
      </div>
    </div>
  )
}
