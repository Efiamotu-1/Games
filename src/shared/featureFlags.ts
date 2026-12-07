import { useSyncExternalStore } from 'react'

const TRUTH_OR_DARE_KEY = 'party-arcade-truth-or-dare'

const listeners = new Set<() => void>()
let inMemory = false

/** Truth or Dare is off until someone switches it on. The choice is kept in this browser only. */
export function isTruthOrDareEnabled(): boolean {
  try {
    return localStorage.getItem(TRUTH_OR_DARE_KEY) === 'on'
  } catch {
    return inMemory
  }
}

export function setTruthOrDareEnabled(on: boolean): void {
  inMemory = on
  try {
    localStorage.setItem(TRUTH_OR_DARE_KEY, on ? 'on' : 'off')
  } catch {
    // storage unavailable; the choice lasts until the page is reloaded
  }
  listeners.forEach((notify) => notify())
}

function subscribe(notify: () => void): () => void {
  listeners.add(notify)
  // Also follows changes made in another tab.
  const onStorage = (e: StorageEvent) => {
    if (e.key === TRUTH_OR_DARE_KEY || e.key === null) notify()
  }
  window.addEventListener('storage', onStorage)
  return () => {
    listeners.delete(notify)
    window.removeEventListener('storage', onStorage)
  }
}

export function useTruthOrDareEnabled(): boolean {
  return useSyncExternalStore(subscribe, isTruthOrDareEnabled, () => false)
}
