/**
 * The optional email that ties a player's points together across browsers and devices. The address stays on the
 * player's own device; the database only ever sees a scrambled code made from it.
 */
const STORAGE_KEY = 'party-arcade-email'

/** Capitals and stray spaces don't make an email different. */
export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase()
}

export function looksLikeEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizeEmail(email))
}

/**
 * The code stored in place of the email. It includes the room code, so the same person can't be traced from one
 * room to another. Null where the browser can't scramble it (only on insecure addresses).
 */
export async function emailKey(roomCode: string, email: string): Promise<string | null> {
  if (!globalThis.crypto?.subtle) return null
  const bytes = new TextEncoder().encode(`party-arcade:${roomCode.toUpperCase()}:${normalizeEmail(email)}`)
  const digest = await crypto.subtle.digest('SHA-256', bytes)
  return `e:${[...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('')}`
}

/** The email last used in this browser, so it only has to be typed once. */
export function rememberedEmail(): string {
  try {
    return localStorage.getItem(STORAGE_KEY) ?? ''
  } catch {
    return ''
  }
}

export function rememberEmail(email: string): void {
  try {
    if (email) localStorage.setItem(STORAGE_KEY, normalizeEmail(email))
    else localStorage.removeItem(STORAGE_KEY)
  } catch {
    // Storage unavailable: it just has to be typed again next time.
  }
}
