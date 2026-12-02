import { memo, useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { Cargo, Display, Vehicle } from './Actors'
import { playCue } from './audio'
import { soundCues, type Incident } from './incident'
import type { SceneSpec } from './sceneSpec'
import { Setting } from './Settings'

interface WorldProps {
  scene: SceneSpec
  incident: Incident
  /** Seconds into the incident, 0 to its length. Hold it still to freeze the feed. */
  getT: () => number
}

/** The setting, and whatever the incident does in it. Everything follows `getT`. */
export const PhantomWorld = memo(function PhantomWorld({ scene, incident, getT }: WorldProps) {
  return (
    <>
      <Setting scene={scene} />
      <Display scene={scene} incident={incident} getT={getT} />
      <Vehicle scene={scene} incident={incident} getT={getT} />
      {incident.crates.map((crate, i) => (
        <Cargo key={i} kind={scene.cargo.kind} crate={crate} getT={getT} />
      ))}
      <SoundCues scene={scene} incident={incident} getT={getT} />
    </>
  )
})

/** Plays the incident's sounds as the clock passes them. Silent while frozen, and again when the clock rewinds. */
function SoundCues({ scene, incident, getT }: WorldProps) {
  const cues = useMemo(() => soundCues(incident), [incident])
  const previous = useRef(0)
  useEffect(() => {
    previous.current = getT()
  }, [incident, getT])
  useFrame(() => {
    const t = getT()
    if (t < previous.current) previous.current = t
    for (const cue of cues) if (cue.t > previous.current && cue.t <= t) playCue(cue.kind, scene.signal.kind)
    previous.current = t
  })
  return null
}
