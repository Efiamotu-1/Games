/** True on phones and tablets whose main input is touch: no mouse to aim with and no keyboard to run with. */
export function isTouchOnly(): boolean {
  return typeof window !== 'undefined' && window.matchMedia('(hover: none) and (pointer: coarse)').matches
}
