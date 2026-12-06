import { useEffect } from 'react'
import type { ModePickerProps } from '../registry'
import { loadDictionary } from './dictionary'
import { ROUND_COUNT_OPTIONS, ROUND_SECOND_OPTIONS, toBlitzMode } from './types'

export default function WordBlitzModePicker({ mode, onChange, disabled }: ModePickerProps) {
  const current = toBlitzMode(mode)

  // Start fetching the word list now, so it is ready when the game starts.
  useEffect(() => {
    loadDictionary().catch(() => {})
  }, [])

  function Row({ label, values, selected, suffix, pick }: { label: string; values: readonly number[]; selected: number; suffix: string; pick: (n: number) => void }) {
    return (
      <div className="space-y-2">
        <p className="text-xs text-neutral-500">{label}</p>
        <div className="grid grid-cols-3 gap-2">
          {values.map((n) => (
            <button
              key={n}
              type="button"
              disabled={disabled}
              onClick={() => pick(n)}
              className={`py-2.5 rounded-xl border text-sm font-medium transition-all disabled:cursor-not-allowed ${
                selected === n
                  ? 'border-violet-400 bg-violet-500/15 text-violet-200'
                  : 'border-neutral-800 text-neutral-400 hover:border-neutral-700 hover:text-neutral-200'
              } ${disabled ? 'opacity-60' : ''}`}
            >
              {n}
              {suffix}
            </button>
          ))}
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <div className="space-y-2 text-xs text-neutral-400 leading-relaxed">
        <p>Everyone gets the same nine letters. Make as many words as you can before time runs out.</p>
        <ul className="list-disc space-y-1 pl-4">
          <li>Every letter is a point: a 3 letter word is 3 points, an 8 letter word is 8.</li>
          <li>A word that nobody else in the room found earns +2 bonus points.</li>
          <li>You see everyone's live score, but not their words until the round ends.</li>
          <li>Scores add up across rounds, and the next round starts by itself.</li>
        </ul>
      </div>
      <Row label="Rounds" values={ROUND_COUNT_OPTIONS} selected={current.totalRounds} suffix="" pick={(n) => onChange({ ...current, totalRounds: n })} />
      <Row label="Time per round" values={ROUND_SECOND_OPTIONS} selected={current.roundSeconds} suffix="s" pick={(n) => onChange({ ...current, roundSeconds: n })} />
    </div>
  )
}
