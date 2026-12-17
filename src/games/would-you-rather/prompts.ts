import { seededRandom } from '../../shared/random'

export type Dilemma = [string, string]

export const DILEMMAS: Dilemma[] = [
  ['Be able to fly', 'Be invisible'],
  ['Never use social media again', 'Never watch another movie or show'],
  ['Have unlimited money but no friends', 'Be broke but surrounded by great friends'],
  ['Always be 10 minutes late', 'Always be 20 minutes early'],
  ['Read minds', 'See the future'],
  ['Live without music', 'Live without TV'],
  ['Only eat your favourite food forever', 'Never eat it again'],
  ['Be famous for something embarrassing', 'Be unknown but very happy'],
  ['Have no phone for a year', 'Have no internet for a year'],
  ['Speak every language', 'Play every instrument'],
  ['Live in the past', 'Live in the future'],
  ['Be the funniest person in the room', 'Be the smartest person in the room'],
  ['Have a rewind button for your life', 'Have a pause button for your life'],
  ['Always say what you think', 'Never speak again'],
  ['Win a big prize today', 'Win a bigger one in five years'],
  ['Fight one horse-sized duck', 'Fight a hundred duck-sized horses'],
  ['Never feel cold again', 'Never feel hot again'],
  ['Wake up at 4 a.m. every day', 'Go to bed at 8 p.m. every day'],
  ['Be a great cook', 'Be a great driver'],
  ['Have a personal chef', 'Have a personal driver'],
  ['Know how you will die', 'Know when you will die'],
  ['Teleport anywhere', 'Travel through time'],
  ['Give up sweets forever', 'Give up salty food forever'],
  ['Have a pet dragon', 'Have a pet robot'],
  ['Be stuck in a lift with a stranger for an hour', 'Be stuck in a queue for three hours'],
  ['Redo your last year', 'Skip ahead one year'],
  ['Always lose at games but have fun', 'Always win but be bored'],
  ['Only whisper', 'Only shout'],
  ['Be the main character in a comedy', 'Be the main character in an action film'],
  ['Have super strength', 'Have super speed'],
  ['Never have to sleep', 'Never have to eat'],
  ['Be rich and bored', 'Be average and thrilled'],
  ['Eat the same meal every day', 'Never eat the same meal twice'],
  ['Lose all your photos', 'Lose all your contacts'],
  ['Have a 4-day work week with less pay', 'Have a 6-day work week with more pay'],
  ['Live by the sea', 'Live in the mountains'],
  ['Be able to talk to animals', 'Be able to speak any language'],
  ['Get a surprise party', 'Plan your own perfect party'],
  ['Have no taste buds', 'Have no sense of smell'],
  ['Be the first person on Mars', 'Be the first to explore the deepest ocean'],
]

/** `count` different dilemmas, in an order everyone with this seed agrees on. */
export function promptsFor(seed: number, count: number): Dilemma[] {
  const random = seededRandom(seed)
  const pool = [...DILEMMAS]
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    ;[pool[i], pool[j]] = [pool[j], pool[i]]
  }
  return pool.slice(0, count)
}
