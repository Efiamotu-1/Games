import { seededRandom } from '../../shared/random'

/** Finishes "Who is most likely to…". */
export const PROMPTS = [
  'be late to their own wedding?',
  'survive a zombie apocalypse?',
  'become famous?',
  'get lost with a map in their hand?',
  'cry at a movie?',
  'forget someone’s birthday?',
  'win the lottery and lose the ticket?',
  'talk their way out of a speeding ticket?',
  'fall asleep in a meeting?',
  'adopt ten pets?',
  'text the wrong person?',
  'laugh at the worst moment?',
  'eat the last slice without asking?',
  'start a business and make it work?',
  'be the first to leave a party?',
  'become a millionaire?',
  'binge a whole series in one night?',
  'say yes to a spontaneous trip abroad?',
  'break something expensive?',
  'cook a disaster?',
  'stay calm in an emergency?',
  'have the most unread messages?',
  'sing in public without being asked?',
  'win an argument they started?',
  'still be playing games at 3 a.m.?',
  'forget why they walked into a room?',
  'move to another country?',
  'give the best advice?',
  'spend all their money on snacks?',
  'become a politician?',
  'get a tattoo they regret?',
  'be late to this very game?',
  'turn into a gym person overnight?',
  'send a voice note that is five minutes long?',
  'trust a stranger too quickly?',
  'be a secret genius?',
  'ghost the group chat?',
  'win a dance battle?',
  'take a “quick” nap that lasts all day?',
  'run for class president?',
]

/** `count` different prompts, in an order everyone with this seed agrees on. */
export function promptsFor(seed: number, count: number): string[] {
  const random = seededRandom(seed)
  const pool = [...PROMPTS]
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    ;[pool[i], pool[j]] = [pool[j], pool[i]]
  }
  return pool.slice(0, count)
}
