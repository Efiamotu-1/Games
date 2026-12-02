import type { ReactNode } from 'react'
import BodycamHud from '../../shared/three/BodycamHud'
import NightScene from '../../shared/three/NightScene'
import { PhantomWorld } from './PhantomWorld'
import { PHASE_SECONDS, ROUNDS, type Incident, type Phase } from './incident'
import type { SceneSpec } from './sceneSpec'
import { VIEW_ID } from './view'
import './feed.css'

interface StageProps {
  scene: SceneSpec
  incident: Incident
  /** Seconds into the incident. Hold it still to freeze the feed. */
  getT: () => number
  /** 'waiting' shows the quiet scene before a game starts or after it ends. */
  phase: Phase | 'waiting'
  /** Seconds left in the current phase. */
  secondsLeft: number
  /** 1-based. */
  round: number
  score: number
  /** Consecutive rounds passed, shown in solo. */
  streak?: number
  onExit: () => void
  /** Panels and overlays drawn over the scene. */
  children?: ReactNode
}

const TITLES: Record<Phase, string> = {
  incident: 'Incident recording',
  interrogation: 'Interrogation',
  debrief: 'Incident replay',
}

const noop = () => {}

/** The 3D scene and bodycam HUD. Solo and rooms both drive it. */
export default function PhantomStage({ scene, incident, getT, phase, secondsLeft, round, score, streak, onExit, children }: StageProps) {
  const frozen = phase === 'interrogation'
  const total = phase === 'waiting' ? 1 : PHASE_SECONDS[phase]

  return (
    <div className="fixed inset-0 z-50 h-screen w-screen overflow-hidden select-none" style={{ background: scene.palette.sky }}>
      <div className={`absolute inset-0 ${frozen ? 'pw-frozen' : ''}`}>
        <NightScene
          viewId={VIEW_ID}
          onLockChange={noop}
          fogDensity={scene.palette.haze}
          sky={scene.palette.sky}
          ambient={scene.palette.ambient}
          showGround={false}
        >
          <PhantomWorld scene={scene} incident={incident} getT={getT} />
        </NightScene>
      </div>

      {frozen && (
        <div aria-hidden className="pw-feed pointer-events-none absolute inset-0 z-10 overflow-hidden">
          <p className="pw-jitter absolute inset-x-0 bottom-9 hidden text-center font-mono text-xs font-bold tracking-[0.4em] text-white/70 uppercase sm:block">
            Feed frozen
          </p>
        </div>
      )}

      <div className="absolute inset-0 z-20 pointer-events-none">
        <BodycamHud
          onExit={onExit}
          status={
            // The question card shows the score itself, and this would sit faintly behind it.
            frozen ? undefined : (
              <div className="space-y-0.5 text-xs tracking-[0.2em] uppercase">
                <p>
                  Round {round}/{ROUNDS}
                </p>
                <p className="tabular-nums">Score {score}</p>
                {streak !== undefined && <p>Streak {streak}</p>}
              </div>
            )
          }
        >
          {phase !== 'waiting' && phase !== 'interrogation' && (
            <div className="absolute inset-x-0 top-24 flex flex-col items-center gap-1 px-4 text-center sm:top-8">
              <p
                className={`text-sm font-bold tracking-[0.3em] uppercase ${
                  phase === 'incident' ? 'text-red-400' : 'text-cyan-300'
                }`}
              >
                {TITLES[phase]}
              </p>
              <p className="text-2xl font-bold tabular-nums">{Math.ceil(secondsLeft)}</p>
              <div className="h-1 w-48 overflow-hidden rounded-full bg-white/15">
                <div
                  className={`h-full ${phase === 'incident' ? 'bg-red-400' : 'bg-cyan-300'}`}
                  style={{ width: `${Math.max(0, Math.min(1, secondsLeft / total)) * 100}%` }}
                />
              </div>
              {phase === 'incident' && <p className="max-w-sm text-xs text-white/80">Watch closely. You will be questioned about it.</p>}
            </div>
          )}
          {/* Where we are and what is going on, for the first few seconds of each incident */}
          {phase === 'incident' && secondsLeft > 2 && (
            <div className="absolute inset-x-0 bottom-28 flex justify-center px-4">
              <div className="max-w-xl rounded border border-white/20 bg-black/65 px-4 py-2 text-center">
                <p className="font-mono text-xs font-bold tracking-[0.25em] text-white uppercase">{scene.title}</p>
                <p className="mt-1 text-xs leading-relaxed text-white/80">{scene.blurb}</p>
              </div>
            </div>
          )}
        </BodycamHud>
      </div>

      {children}
    </div>
  )
}

/** A centred panel over the scene, below the HUD's exit button. `action` stays pinned at the bottom. */
export function StagePanel({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="pointer-events-none absolute inset-0 z-40 flex items-center justify-center px-4 py-24">
      <div className="pointer-events-auto flex max-h-full w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-neutral-800 bg-neutral-950/90 text-center">
        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-6">{children}</div>
        {action && <div className="space-y-2 border-t border-neutral-800 p-4">{action}</div>}
      </div>
    </div>
  )
}
