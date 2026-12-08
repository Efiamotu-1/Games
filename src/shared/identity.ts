import { makePlayerId } from './room'

const KEY_PREFIX = 'party-arcade-player:'

/**
 * A player's identity within a specific room must survive back/forward
 * navigation and page refresh (so they resume as the same participant),
 * but should not leak across different rooms — scoped to sessionStorage
 * keyed by room code.
 */
export function getOrCreatePlayerId(roomCode: string): string {
  const key = `${KEY_PREFIX}${roomCode}`
  const existing = sessionStorage.getItem(key)
  if (existing) return existing
  const id = makePlayerId()
  sessionStorage.setItem(key, id)
  return id
}

export function savePlayerId(roomCode: string, playerId: string): void {
  sessionStorage.setItem(`${KEY_PREFIX}${roomCode}`, playerId)
}

export function clearPlayerId(roomCode: string): void {
  sessionStorage.removeItem(`${KEY_PREFIX}${roomCode}`)
}

export function newPlayerId(): string {
  return makePlayerId()
}

const DEVICE_KEY = 'party-arcade-device'
let fallbackDevice: string | null = null

/** An id for this browser that lasts, unlike the per-room player id. */
export function deviceId(): string {
  try {
    const existing = localStorage.getItem(DEVICE_KEY)
    if (existing) return existing
    const id = makePlayerId()
    localStorage.setItem(DEVICE_KEY, id)
    return id
  } catch {
    fallbackDevice ??= makePlayerId()
    return fallbackDevice
  }
}

const OWNER_PREFIX = 'party-arcade-owner:'

/** Remembers that this browser made the room, so its owner gets the host controls back on returning. */
export function rememberOwnRoom(roomCode: string): void {
  try {
    localStorage.setItem(`${OWNER_PREFIX}${roomCode}`, 'yes')
  } catch {
    // Storage unavailable: the owner is treated like anyone else when they return.
  }
}

export function isOwnRoom(roomCode: string): boolean {
  try {
    return localStorage.getItem(`${OWNER_PREFIX}${roomCode}`) === 'yes'
  } catch {
    return false
  }
}
