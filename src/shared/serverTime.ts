/**
 * Players' device clocks disagree, sometimes by many seconds. Anything that has to happen at the same moment for
 * everyone (a countdown, a hint, who answered first) is timed against the server's clock instead.
 *
 * The server tells us the time in the `Date` header of every response, but only to the whole second. Asking several
 * times at different moments within a second narrows it down to a few tens of milliseconds.
 */
let offsetMs = 0
let syncedAt = 0
let inFlight: Promise<void> | null = null

const SAMPLES = 8
/** Enough samples to start with; the rest keep refining it in the background. */
const ENOUGH = 3
const MAX_AGE_MS = 10 * 60 * 1000
const GIVE_UP_MS = 4000

/** The server's current time, as a timestamp comparable with `Date.now()`. */
export function serverNow(): number {
  return Date.now() + offsetMs
}

/** Whether the clock has been measured at least once. */
export function isServerTimeSynced(): boolean {
  return syncedAt > 0
}

interface Sample {
  low: number
  high: number
}

async function sample(): Promise<Sample | null> {
  const sentAt = Date.now()
  try {
    const res = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/rest/v1/rooms?select=code&limit=1`, {
      method: 'HEAD',
      cache: 'no-store',
      headers: { apikey: import.meta.env.VITE_SUPABASE_ANON_KEY },
    })
    const receivedAt = Date.now()
    const header = res.headers.get('date')
    if (!header) return null
    const seconds = Date.parse(header)
    if (Number.isNaN(seconds)) return null
    // The server stamped the response somewhere between our send and receive, and its true time was within the
    // second that the header rounded down to. A slow round trip makes both bounds looser.
    const middle = (sentAt + receivedAt) / 2
    const slack = (receivedAt - sentAt) / 2
    return { low: seconds - middle - slack, high: seconds + 1000 - middle + slack }
  } catch {
    return null
  }
}

/** Combines the samples: the true offset must fit inside every one of them. */
export function combineSamples(samples: Sample[]): number {
  const low = Math.max(...samples.map((s) => s.low))
  const high = Math.min(...samples.map((s) => s.high))
  if (low <= high) return (low + high) / 2
  // Network jitter made them disagree a little: use the average middle.
  return samples.reduce((sum, s) => sum + (s.low + s.high) / 2, 0) / samples.length
}

async function measure(onEnough: () => void): Promise<void> {
  const samples: Sample[] = []
  for (let i = 0; i < SAMPLES; i++) {
    const s = await sample()
    if (s) {
      samples.push(s)
      // Use what we have so far, so a slow connection still gets a good estimate.
      offsetMs = combineSamples(samples)
      syncedAt = Date.now()
      if (samples.length === ENOUGH) onEnough()
    }
    // A varied pause, so the samples land at different moments within a second.
    await new Promise((r) => setTimeout(r, 40 + Math.random() * 230))
  }
  onEnough()
}

/** Measures the clock difference if it hasn't been measured lately. Never rejects and never waits long. */
export function syncServerTime(): Promise<void> {
  if (syncedAt > 0 && Date.now() - syncedAt < MAX_AGE_MS) return Promise.resolve()
  if (!inFlight) {
    inFlight = new Promise<void>((resolve) => {
      const done = () => resolve()
      setTimeout(done, GIVE_UP_MS)
      measure(done).finally(() => {
        inFlight = null
        done()
      })
    })
  }
  return inFlight
}
