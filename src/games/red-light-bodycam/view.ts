export const VIEW_ID = 'red-light-view'

/** Captures the mouse for looking around. Must be called from a click handler. */
export function captureMouse() {
  document.getElementById(VIEW_ID)?.click()
}
