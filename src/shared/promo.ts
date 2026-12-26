import { useEffect, useSyncExternalStore } from 'react'

/** The event being advertised. Change these when there is a new one. */
export const EVENT = {
  title: 'Special Edition',
  /** Boxing Day, 7:00 PM Nigerian time (UTC+1). */
  startsAt: Date.parse('2026-12-26T19:00:00+01:00'),
  /** How long after it starts the adverts carry on, for people arriving late. */
  runsForMs: 3 * 3_600_000,
  blurb: 'Play in a room with your friends and win the cash prize.',
  /**
   * The room everyone joins for it, made ahead of time so there is one link for all. It has a 1 in it, which the
   * random room codes never do, so no ordinary room can ever take this code.
   */
  roomCode: 'BOX1',
}

const ZONE = 'Africa/Lagos'
/** The hours of the day (Nigerian time) when every player is shown the advert, once each. */
const SHOW_HOURS = [9, 12, 15, 18, 20]
/** In a room with at least two people: the first advert after this long, then another this often. That is at least twice an hour. */
const ROOM_FIRST_MS = 3 * 60_000
const ROOM_EVERY_MS = 25 * 60_000
/** How long the advert stays up if nobody closes it. */
const VISIBLE_MS = 20_000

export const eventIsOn = (now = Date.now()) => now < EVENT.startsAt + EVENT.runsForMs

/** The timer has run out: time to join the room. */
export const eventHasStarted = (now = Date.now()) => now >= EVENT.startsAt

// ---- What it says ----

const dateKey = (ms: number) => new Intl.DateTimeFormat('en-CA', { timeZone: ZONE }).format(ms)
const hourIn = (ms: number) => Number(new Intl.DateTimeFormat('en-GB', { timeZone: ZONE, hour: 'numeric', hour12: false }).format(ms)) % 24

/** "Saturday 26 December, 7:00 PM". */
export const eventWhen = () =>
  `${new Intl.DateTimeFormat('en-GB', { timeZone: ZONE, weekday: 'long', day: 'numeric', month: 'long' }).format(EVENT.startsAt)}, 7:00 PM`

/** How soon it is, in words. */
export function eventSoon(now = Date.now()): string {
  if (now >= EVENT.startsAt) return 'Happening now'
  const days = Math.round((Date.parse(dateKey(EVENT.startsAt)) - Date.parse(dateKey(now))) / 86_400_000)
  if (days >= 2) return `In ${days} days`
  if (days === 1) return 'Tomorrow'
  return EVENT.startsAt - now < 3_600_000 ? 'Starting soon' : 'Tonight'
}

/** The time left, split up for a countdown. */
export function timeLeft(now = Date.now()): { days: number; hours: number; minutes: number; seconds: number } | null {
  const ms = EVENT.startsAt - now
  if (ms <= 0) return null
  const total = Math.floor(ms / 1000)
  return { days: Math.floor(total / 86400), hours: Math.floor((total % 86400) / 3600), minutes: Math.floor((total % 3600) / 60), seconds: total % 60 }
}

// ---- Showing it ----

let visible = false
let hideTimer: number | undefined
const listeners = new Set<() => void>()
const subscribe = (l: () => void) => {
  listeners.add(l)
  return () => {
    listeners.delete(l)
  }
}
const emit = () => listeners.forEach((l) => l())

export function hidePromo() {
  window.clearTimeout(hideTimer)
  if (visible) {
    visible = false
    emit()
  }
}

export function showPromo() {
  if (!eventIsOn()) return
  window.clearTimeout(hideTimer)
  hideTimer = window.setTimeout(hidePromo, VISIBLE_MS)
  if (!visible) {
    visible = true
    emit()
  }
}

export const usePromoVisible = () => useSyncExternalStore(subscribe, () => visible, () => false)

const STAMP_KEY = 'party-arcade-promo-hour'

/** Everywhere on the site: shows the advert once in each of the set hours of the day, wherever the player is. */
export function useHourlyPromo(): void {
  useEffect(() => {
    function check() {
      const now = Date.now()
      if (!eventIsOn(now) || !SHOW_HOURS.includes(hourIn(now))) return
      const stamp = `${dateKey(now)}:${hourIn(now)}`
      try {
        if (localStorage.getItem(STAMP_KEY) === stamp) return
        localStorage.setItem(STAMP_KEY, stamp)
      } catch {
        // Storage unavailable: it shows once per visit instead, which is fine.
      }
      showPromo()
    }
    check()
    const timer = window.setInterval(check, 30_000)
    return () => window.clearInterval(timer)
  }, [])
}

/** In a room: while at least two people are in it, shows the advert a few minutes in and then every 25 minutes. */
export function useRoomPromo(playerCount: number): void {
  const active = playerCount >= 2
  useEffect(() => {
    if (!active || !eventIsOn()) return
    const step = 10_000
    let activeMs = 0
    let next = ROOM_FIRST_MS
    const timer = window.setInterval(() => {
      activeMs += step
      if (activeMs < next) return
      next += ROOM_EVERY_MS
      showPromo()
    }, step)
    return () => window.clearInterval(timer)
  }, [active])
}
