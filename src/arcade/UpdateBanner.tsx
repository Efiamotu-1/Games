import { useEffect, useState } from 'react'
import { reloadKeepingSeat } from '../shared/roomApi'

const CHECK_EVERY_MS = 60_000
const BUNDLE = /\/assets\/index-[\w-]+\.js/

/** The app file this page was loaded with. Absent in development, where there is nothing to check. */
const running = document.querySelector('script[type="module"][src]')?.getAttribute('src')?.match(BUNDLE)?.[0]

// Remembered across screens, so the banner doesn't wait for another check each time it appears.
let outdated = false

async function checkForUpdate(): Promise<boolean> {
  if (!running || outdated) return outdated
  try {
    const response = await fetch('/index.html', { cache: 'no-store' })
    if (!response.ok) return false
    const latest = (await response.text()).match(BUNDLE)?.[0]
    outdated = !!latest && latest !== running
  } catch {
    // Offline or a hiccup: try again next time.
  }
  return outdated
}

/** Offers a reload once a newer version of the app has been deployed. */
export default function UpdateBanner() {
  const [show, setShow] = useState(outdated)

  useEffect(() => {
    let cancelled = false
    const check = () => {
      checkForUpdate().then((found) => {
        if (!cancelled && found) setShow(true)
      })
    }
    check()
    const interval = window.setInterval(check, CHECK_EVERY_MS)
    // Coming back to the tab is the likeliest moment for it to be out of date.
    document.addEventListener('visibilitychange', check)
    return () => {
      cancelled = true
      window.clearInterval(interval)
      document.removeEventListener('visibilitychange', check)
    }
  }, [])

  if (!show) return null
  return (
    <div className="fixed inset-x-0 top-2 z-[70] flex justify-center px-3">
      <button
        onClick={reloadKeepingSeat}
        className="rounded-full bg-amber-400 px-4 py-2.5 text-sm font-semibold text-neutral-950 shadow-lg hover:bg-amber-300"
      >
        New version available · Tap to refresh
      </button>
    </div>
  )
}
