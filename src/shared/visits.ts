import { supabase } from './supabase'
import { deviceId } from './identity'

const LOGGED_KEY = 'party-arcade-visit-logged'

function source(): string {
  try {
    const params = new URLSearchParams(window.location.search)
    const tag = params.get('ref') ?? params.get('utm_source')
    if (tag) return tag.toLowerCase().slice(0, 40)
    if (document.referrer) {
      const host = new URL(document.referrer).hostname.replace(/^www\./, '')
      if (host && host !== window.location.hostname) return host.slice(0, 60)
    }
  } catch {
    // Fall through to direct.
  }
  return 'direct'
}

/** Link-preview fetchers, scanners and automated browsers: they open the page but are not people playing. */
function looksAutomated(): boolean {
  const ua = navigator.userAgent
  return (
    navigator.webdriver === true ||
    /bot|crawl|spider|slurp|preview|headless|lighthouse|pagespeed|facebookexternalhit|whatsapp|telegram|vercel|uptime|monitor|curl|wget|python|node-fetch/i.test(ua)
  )
}

/**
 * Notes that someone opened the app, once per browser session: which country and city (from Vercel, via /api/geo),
 * what kind of page, where they came from and whether they are on a phone. It never records an IP address, and it
 * never gets in the way: any failure is ignored.
 */
export function trackVisit(kind: 'home' | 'room' | 'solo'): void {
  const host = window.location.hostname
  if (host === 'localhost' || host === '127.0.0.1') return
  if (looksAutomated()) return
  try {
    if (sessionStorage.getItem(LOGGED_KEY)) return
    sessionStorage.setItem(LOGGED_KEY, '1')
  } catch {
    // No session storage: count this one anyway.
  }

  void (async () => {
    try {
      let geo = { country: '', region: '', city: '' }
      try {
        const response = await fetch('/api/geo', { cache: 'no-store' })
        if (response.ok && response.headers.get('content-type')?.includes('json')) geo = await response.json()
      } catch {
        // No location: still count the visit.
      }
      await supabase.from('visits').insert({
        device_id: deviceId(),
        country: geo.country || null,
        region: geo.region || null,
        city: geo.city || null,
        kind,
        source: source(),
        device: window.matchMedia('(pointer: coarse)').matches ? 'mobile' : 'desktop',
      })
    } catch {
      // Never let counting a visit break the app.
    }
  })()
}
