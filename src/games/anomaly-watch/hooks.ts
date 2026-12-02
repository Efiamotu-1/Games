import { useCallback, useEffect, useRef, useState } from 'react'
import { EMPTY_RECORD, applyReport, planShift, type Outcome, type Records, type Report } from './rules'

/** The shift currently accepting reports, and when its window closes. */
export interface ReportWindow {
  shift: number
  endsAt: number
}

/** The player's records for a game, updated only while a report window is open. */
export function useReports(
  seed: number,
  open: ReportWindow | null,
  initial: Records = {},
  onChange?: (records: Records) => void,
) {
  const [records, setRecords] = useState<Records>(initial)
  const [feedback, setFeedback] = useState<{ outcome: Outcome; id: number } | null>(null)
  // Refs keep `report` stable, so the 3D scene is not re-rendered by it.
  const latest = useRef({ records, open, onChange })
  useEffect(() => {
    latest.current = { records, open, onChange }
  })

  const report = useCallback(
    (action: Report) => {
      const { records: current, open: active, onChange: notify } = latest.current
      if (!active || Date.now() >= active.endsAt) return
      const result = applyReport(
        current[active.shift] ?? EMPTY_RECORD,
        planShift(seed, active.shift),
        action,
        (active.endsAt - Date.now()) / 1000,
      )
      if (result.outcome === 'ignored') return
      const next = { ...current, [active.shift]: result.record }
      latest.current.records = next
      setRecords(next)
      setFeedback((previous) => ({ outcome: result.outcome, id: (previous?.id ?? 0) + 1 }))
      notify?.(next)
    },
    [seed],
  )

  const reset = useCallback(() => {
    latest.current.records = {}
    setRecords({})
    setFeedback(null)
  }, [])

  return { records, report, feedback, reset }
}
