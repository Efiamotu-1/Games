import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import BodycamHud from '../../shared/three/BodycamHud'
import NightScene from '../../shared/three/NightScene'
import { NIGHT } from '../../shared/three/constants'
import AnomalyWorld, { type Marker } from './AnomalyWorld'
import {
  ANOMALIES,
  EMPTY_RECORD,
  MAX_STRIKES,
  PHASE_SECONDS,
  SHIFTS,
  isLocked,
  isPassed,
  planShift,
  shiftScore,
  type Outcome,
  type Phase,
  type Report,
  type ShiftRecord,
} from './rules'
import { VIEW_ID } from './view'
import { buildWorld } from './world'
import './glitch.css'

interface AnomalyStageProps {
  seed: number
  shift: number
  /** 'waiting' shows the untouched lot before play starts or after it ends. */
  phase: Phase | 'waiting'
  secondsLeft: number
  record: ShiftRecord | undefined
  score: number
  battery?: number
  feedback: { outcome: Outcome; id: number } | null
  onReport: (report: Report) => void
  onExit: () => void
  /** Extra content for the debrief card, such as standings. */
  debriefExtra?: ReactNode
  /** A panel over the scene (briefing, countdown, results). */
  children?: ReactNode
}

const PHASE_TITLES: Record<Phase, string> = {
  patrol: 'Baseline patrol',
  glitch: 'Signal interference',
  report: 'Report anomalies',
  debrief: 'Shift debrief',
}

/** The 3D lot, the bodycam HUD and everything shown during a shift. Solo and multiplayer both drive it. */
export default function AnomalyStage({
  seed,
  shift,
  phase,
  secondsLeft,
  record = EMPTY_RECORD,
  score,
  battery,
  feedback,
  onReport,
  onExit,
  debriefExtra,
  children,
}: AnomalyStageProps) {
  const [locked, setLocked] = useState(false)
  const plan = useMemo(() => planShift(seed, shift), [seed, shift])
  const changed = phase === 'glitch' || phase === 'report' || phase === 'debrief'
  const world = useMemo(() => buildWorld(changed ? plan : []), [changed, plan])
  const reporting = phase === 'report'
  const lockedOut = isLocked(record, plan)

  // In the debrief, outline every anomaly: green if found, red if missed.
  const foundKey = record.found.join(',')
  const markers = useMemo<Marker[]>(() => {
    if (phase !== 'debrief') return []
    const found = foundKey.split(',')
    return world.targets.flatMap((t) =>
      t.index === null ? [] : [{ box: t.boxes[0], found: found.includes(String(t.index)) }],
    )
  }, [phase, world, foundKey])

  const handleTag = useCallback((index: number | null) => onReport({ kind: 'tag', index }), [onReport])

  useEffect(() => {
    function handleKey(e: KeyboardEvent) {
      if (e.repeat || e.metaKey || e.ctrlKey || e.altKey) return
      if (e.code === 'KeyC') onReport({ kind: 'clear' })
      if (e.code === 'KeyT') onReport({ kind: 'clock' })
    }
    window.addEventListener('keydown', handleKey)
    return () => window.removeEventListener('keydown', handleKey)
  }, [onReport])

  useEffect(
    () => () => {
      if (document.pointerLockElement) document.exitPointerLock()
    },
    [],
  )

  const touchOnly = useMemo(() => window.matchMedia('(hover: none) and (pointer: coarse)').matches, [])
  const strikesLeft = MAX_STRIKES - record.strikes

  return (
    <div className="fixed inset-0 z-50 h-screen w-screen overflow-hidden select-none" style={{ background: NIGHT }}>
      <NightScene viewId={VIEW_ID} onLockChange={setLocked}>
        <AnomalyWorld world={world} markers={markers} shift={shift} onTag={handleTag} />
      </NightScene>

      {phase === 'glitch' && (
        <div role="status" className="aw-static pointer-events-none absolute inset-0 z-10 overflow-hidden">
          <p className="aw-glitch-text absolute inset-0 z-10 flex items-center justify-center px-4 text-center font-mono text-3xl font-bold tracking-[0.3em] text-white sm:text-5xl">
            SIGNAL INTERFERENCE
          </p>
        </div>
      )}

      <div className="absolute inset-0 z-20 pointer-events-none">
        <BodycamHud
          onExit={onExit}
          battery={battery}
          clockReversed={world.clockReversed}
          status={
            <div className="space-y-0.5 text-xs tracking-[0.2em] uppercase">
              <p>
                Shift {shift}/{SHIFTS}
              </p>
              <p className="tabular-nums">Score {score}</p>
            </div>
          }
        >
          {phase !== 'waiting' && phase !== 'glitch' && (
            <div className="absolute inset-x-0 top-24 flex flex-col items-center gap-1 px-4 text-center sm:top-8">
              <p
                className={`text-sm font-bold tracking-[0.3em] uppercase ${reporting ? 'text-amber-300' : 'text-white'}`}
              >
                {PHASE_TITLES[phase]}
              </p>
              <p className="text-2xl font-bold tabular-nums">{Math.ceil(secondsLeft)}</p>
              <div className="h-1 w-48 overflow-hidden rounded-full bg-white/15">
                <div
                  className={`h-full ${reporting ? 'bg-amber-300' : 'bg-white/70'}`}
                  style={{ width: `${(secondsLeft / PHASE_SECONDS[phase]) * 100}%` }}
                />
              </div>
              {phase === 'patrol' && (
                <p className="max-w-sm text-xs text-white/80">
                  Walk around and memorise everything: the props, the lamp colour and the clock in the corner.
                </p>
              )}
              {reporting && (
                <p className="max-w-sm text-xs text-amber-100/90">
                  Aim the dot at what changed and click. If something vanished, click where it used to be.
                </p>
              )}
            </div>
          )}

          {(phase === 'patrol' || reporting) && (
            <span
              aria-hidden
              className="absolute top-1/2 left-1/2 h-1.5 w-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white shadow-[0_0_0_6px_rgb(255_255_255/0.15)]"
            />
          )}

          {feedback && reporting && <Feedback key={feedback.id} outcome={feedback.outcome} />}

          {reporting && (
            <div className="absolute inset-x-0 bottom-24 flex flex-col items-center gap-2 px-4 text-center">
              <p className="text-xs tracking-widest uppercase">
                {lockedOut
                  ? record.strikes >= MAX_STRIKES
                    ? 'Too many false reports. Reporting locked.'
                    : 'All clear filed.'
                  : `Tagged ${record.found.length} · ${strikesLeft} false report${strikesLeft === 1 ? '' : 's'} until lockout`}
              </p>
              <div className="flex flex-wrap justify-center gap-2">
                <HudButton disabled={lockedOut} onClick={() => onReport({ kind: 'clock' })}>
                  [T] Report clock
                </HudButton>
                <HudButton
                  disabled={lockedOut || record.clearCalled || record.found.length > 0}
                  onClick={() => onReport({ kind: 'clear' })}
                >
                  [C] All clear
                </HudButton>
              </div>
            </div>
          )}

          {(phase === 'patrol' || reporting) && !locked && (
            <p className="absolute inset-x-0 bottom-44 px-4 text-center text-xs tracking-[0.2em] text-white/80 uppercase">
              {touchOnly
                ? 'This game needs a mouse and keyboard'
                : 'Click the scene to aim · WASD to walk · Click to tag · Esc frees the mouse'}
            </p>
          )}

          {phase === 'debrief' && (
            <div className="absolute inset-x-0 bottom-24 flex justify-center px-4">
              <div className="w-full max-w-md rounded-lg border border-white/20 bg-black/75 p-4 text-sm">
                <p
                  className={`font-bold tracking-widest uppercase ${isPassed(record, plan) ? 'text-emerald-400' : 'text-red-400'}`}
                >
                  {isPassed(record, plan) ? 'Shift passed' : 'Shift failed'} · +{shiftScore(record, plan)}
                </p>
                {plan.length === 0 ? (
                  <p className="mt-2">
                    {record.clearCalled ? '✓' : '✗'} Nothing had changed. The right call was ALL CLEAR.
                  </p>
                ) : (
                  <ul className="mt-2 space-y-1">
                    {plan.map((anomaly, i) => (
                      <li key={anomaly.id}>
                        {record.found.includes(i) ? '✓' : '✗'} {ANOMALIES[anomaly.id].label}
                      </li>
                    ))}
                  </ul>
                )}
                {record.strikes > 0 && (
                  <p className="mt-2 text-white/60">False reports: {record.strikes}</p>
                )}
                {debriefExtra}
              </div>
            </div>
          )}
        </BodycamHud>
      </div>

      {children}
    </div>
  )
}

/**
 * A centred panel over the scene. It sits below the HUD's exit button. Long content scrolls, while `action`
 * (the button that moves the game on) stays pinned at the bottom so it is never off screen.
 */
export function StagePanel({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="pointer-events-none absolute inset-0 z-30 flex items-center justify-center px-4 py-24">
      <div className="pointer-events-auto flex max-h-full w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-neutral-800 bg-neutral-950/90 text-center">
        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-6">{children}</div>
        {action && <div className="space-y-2 border-t border-neutral-800 p-4">{action}</div>}
      </div>
    </div>
  )
}

const FEEDBACK_TEXT: Record<Outcome, string> = {
  found: 'Anomaly tagged',
  clear: 'All clear confirmed',
  false: 'False report',
  ignored: '',
}

function Feedback({ outcome }: { outcome: Outcome }) {
  const [visible, setVisible] = useState(true)
  useEffect(() => {
    const id = window.setTimeout(() => setVisible(false), 1200)
    return () => window.clearTimeout(id)
  }, [])
  if (!visible) return null
  return (
    <p
      role="status"
      className={`absolute inset-x-0 top-[56%] text-center text-lg font-bold tracking-[0.25em] uppercase ${
        outcome === 'false' ? 'text-red-400' : 'text-emerald-400'
      }`}
    >
      {FEEDBACK_TEXT[outcome]}
    </p>
  )
}

function HudButton({ disabled, onClick, children }: { disabled: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={(e) => {
        e.currentTarget.blur()
        onClick()
      }}
      className="pointer-events-auto rounded border border-white/40 bg-black/60 px-4 py-2 text-xs font-semibold tracking-[0.2em] uppercase transition-colors hover:border-white hover:bg-white/15 disabled:opacity-35"
    >
      {children}
    </button>
  )
}
