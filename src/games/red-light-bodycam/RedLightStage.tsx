import { useMemo, useState, type MutableRefObject, type ReactNode } from 'react'
import BodycamHud from '../../shared/three/BodycamHud'
import NightScene from '../../shared/three/NightScene'
import { NIGHT } from '../../shared/three/constants'
import type { Player } from '../../shared/types'
import { useNow } from '../../shared/useNow'
import { Lane } from './Lane'
import { RemoteRunners } from './RemoteRunners'
import { RunnerRig } from './RunnerRig'
import { SpotlightTower } from './SpotlightTower'
import { LANE_LENGTH, LIVES, ROUND_SECONDS, buildSchedule, lightAt, type LightPhase } from './rules'
import { progressOf } from './layout'
import type { Peers } from './presence'
import type { RunState } from './useRun'
import type { Track } from './track'
import { VIEW_ID } from './view'
import './alert.css'

interface StageProps {
  seed: number
  /** Seconds since the round began. Negative before it, and -Infinity if it has not been scheduled. */
  getT: () => number
  run: RunState
  /** True while the runner may move: the round is on and they have not finished or run out of lives. */
  active: boolean
  /** Changing this puts the runner back on the line for a new round. */
  roundKey: number
  /** Where along the start line this runner stands. */
  spawnX?: number
  track: MutableRefObject<Track>
  onCaught: (t: number) => void
  onFinish: (t: number) => void
  onExit: () => void
  /** Other players, shown as capsules in the lane and dots on the progress bar. Omit in solo. */
  peers?: MutableRefObject<Peers>
  others?: Player[]
  /** Panels and overlays drawn over the scene. */
  children?: ReactNode
}

const INDICATOR: Record<LightPhase, { label: string; box: string }> = {
  dark: { label: 'DARKNESS — MOVE', box: 'border-emerald-400 bg-emerald-500/15 text-emerald-300' },
  warmup: { label: 'BULB WARMING — GET READY', box: 'border-amber-300 bg-amber-500/20 text-amber-200' },
  on: { label: 'EXPOSED — FREEZE!', box: 'border-red-500 bg-red-600/40 text-red-100 animate-pulse' },
}

/** The 3D lane and everything on screen during a run. Solo and rooms both drive it. */
export default function RedLightStage({
  seed,
  getT,
  run,
  active,
  roundKey,
  spawnX,
  track,
  onCaught,
  onFinish,
  onExit,
  peers,
  others = [],
  children,
}: StageProps) {
  const [locked, setLocked] = useState(false)
  const schedule = useMemo(() => buildSchedule(seed), [seed])
  // The HUD redraws often so the indicator flips the moment the light does. The scene below does not.
  useNow(50)
  const t = getT()
  const light = lightAt(schedule, t)
  const started = t >= 0
  const timeLeft = Math.max(0, ROUND_SECONDS - t)
  const distance = progressOf(track.current.z)
  const touchOnly = useMemo(() => window.matchMedia('(hover: none) and (pointer: coarse)').matches, [])
  const running = active && started
  const indicator = INDICATOR[light.phase]

  return (
    <div className="fixed inset-0 z-50 h-screen w-screen overflow-hidden select-none" style={{ background: NIGHT }}>
      <NightScene
        viewId={VIEW_ID}
        onLockChange={setLocked}
        fogDensity={0.05}
        ground={{ width: 14, length: 84, z: -31 }}
        bays={false}
        far={95}
      >
        <Lane />
        <SpotlightTower schedule={schedule} getT={getT} />
        <RunnerRig
          schedule={schedule}
          getT={getT}
          active={active}
          roundKey={roundKey}
          spawnX={spawnX}
          track={track}
          onCaught={onCaught}
          onFinish={onFinish}
        />
        {peers && <RemoteRunners players={others} peers={peers} />}
      </NightScene>

      {/* Light-state glow at the edges of the picture: red when exposed, amber as the bulb warms. */}
      {started && light.phase !== 'dark' && (
        <div
          aria-hidden
          className={`pointer-events-none absolute inset-0 z-10 ${
            light.phase === 'on'
              ? 'shadow-[inset_0_0_140px_36px_rgb(220_38_38/0.6)]'
              : 'shadow-[inset_0_0_120px_24px_rgb(251_191_36/0.35)]'
          }`}
        />
      )}

      <div className="absolute inset-0 z-20 pointer-events-none">
        <BodycamHud
          onExit={onExit}
          battery={run.lives}
          unit="AXON BODY 3 - UNIT 404"
          status={
            <div className="space-y-0.5 text-xs tracking-[0.2em] uppercase">
              <p className="tabular-nums">
                Dist {Math.floor(distance)} / {LANE_LENGTH} m
              </p>
              <p>
                Lives {run.lives}/{LIVES}
              </p>
            </div>
          }
        >
          {/* The light indicator and the round clock */}
          {started && (
            <div className="absolute inset-x-0 top-24 flex flex-col items-center gap-2 px-4 text-center sm:top-8">
              <p
                role="status"
                className={`rounded border-2 px-5 py-2 text-sm font-bold tracking-[0.25em] sm:text-lg ${indicator.box}`}
              >
                {indicator.label}
              </p>
              <p className="text-2xl font-bold tabular-nums">{timeLeft.toFixed(1)}</p>
              <p className="text-[10px] tracking-[0.3em] text-white/60 uppercase">Seconds left</p>
            </div>
          )}

          {running && (
            <span
              aria-hidden
              className="absolute top-1/2 left-1/2 h-1.5 w-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white/80 shadow-[0_0_0_6px_rgb(255_255_255/0.12)]"
            />
          )}

          <ProgressTrack track={track} peers={peers} others={others} />

          {run.finishedAt !== null && (
            <p className="absolute inset-x-0 top-1/3 text-center text-3xl font-bold tracking-[0.3em] text-emerald-300 uppercase">
              Extracted
            </p>
          )}
          {run.out && (
            <p className="absolute inset-x-0 top-1/3 text-center text-3xl font-bold tracking-[0.3em] text-red-400 uppercase">
              Out of lives
            </p>
          )}

          {running && !locked && (
            <p className="absolute inset-x-0 bottom-36 px-4 text-center text-xs tracking-[0.2em] text-white/80 uppercase">
              {touchOnly ? 'This game needs a mouse and keyboard' : 'Click the scene to aim · WASD to run · Esc frees the mouse'}
            </p>
          )}
        </BodycamHud>
      </div>

      {run.alertId > 0 && <Alert key={run.alertId} lives={run.lives} out={run.out} />}

      {children}
    </div>
  )
}

/** The red glitch that covers the screen when the runner is caught. It replays on every catch. */
function Alert({ lives, out }: { lives: number; out: boolean }) {
  return (
    <div role="alert" className="rl-alert pointer-events-none absolute inset-0 z-30 flex items-center justify-center overflow-hidden px-4">
      <div className="relative z-10 text-center font-mono font-bold text-white uppercase">
        <p className="rl-alert-text text-3xl tracking-[0.3em] sm:text-5xl">Spotted</p>
        <p className="mt-2 text-sm tracking-[0.3em] sm:text-lg">Signal lost</p>
        <p className="mt-4 text-sm tracking-[0.25em] sm:text-base">
          {out ? 'No lives left' : `Back to the start line · ${lives} ${lives === 1 ? 'life' : 'lives'} left`}
        </p>
      </div>
    </div>
  )
}

/** A strip along the bottom: the whole lane, you on it, and every other player. */
function ProgressTrack({
  track,
  peers,
  others,
}: {
  track: MutableRefObject<Track>
  peers?: MutableRefObject<Peers>
  others: Player[]
}) {
  const own = (progressOf(track.current.z) / LANE_LENGTH) * 100
  return (
    <div className="absolute inset-x-0 bottom-8 flex justify-center px-4 pl-56 sm:pl-4">
      <div className="relative h-7 w-full max-w-xl">
        <div className="absolute inset-x-0 top-3 h-0.5 rounded-full bg-white/25" />
        <span className="absolute top-0.5 left-0 text-[9px] tracking-widest text-white/60 uppercase">Start</span>
        <span className="absolute top-0.5 right-0 text-[9px] tracking-widest text-emerald-300 uppercase">Door</span>
        {others.map((player) => {
          const peer = peers?.current.get(player.id)
          if (!peer) return null
          return (
            <span
              key={player.id}
              title={player.nickname}
              className="absolute top-2 h-2.5 w-2.5 -translate-x-1/2 rounded-full ring-1 ring-black/60"
              style={{ left: `${(progressOf(peer.z) / LANE_LENGTH) * 100}%`, backgroundColor: peer.state === 'out' ? '#555a63' : player.color }}
            />
          )
        })}
        <span className="absolute top-1.5 h-4 w-4 -translate-x-1/2 rounded-full bg-white ring-2 ring-black/60" style={{ left: `${own}%` }} />
      </div>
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
