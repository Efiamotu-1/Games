import { useEffect, useRef } from 'react'
import type { Stroke } from './useDrawChannel'

const WIDTH = 800
const HEIGHT = 600

interface Props {
  strokes: Stroke[]
  /** Present only for the artist. */
  pen?: {
    color: string
    size: number
    onStart: (stroke: Stroke) => void
    onMove: (x: number, y: number) => void
  }
}

export default function DrawingCanvas({ strokes, pen }: Props) {
  const ref = useRef<HTMLCanvasElement>(null)
  const drawing = useRef<number | null>(null)

  useEffect(() => {
    const ctx = ref.current?.getContext('2d')
    if (!ctx) return
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, WIDTH, HEIGHT)
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    for (const s of strokes) {
      if (s.points.length < 2) continue
      ctx.strokeStyle = s.color
      ctx.lineWidth = s.size
      ctx.beginPath()
      ctx.moveTo(s.points[0], s.points[1])
      // A single tap has one point; a zero-length line draws it as a dot.
      ctx.lineTo(s.points[0], s.points[1])
      for (let i = 2; i < s.points.length; i += 2) ctx.lineTo(s.points[i], s.points[i + 1])
      ctx.stroke()
    }
  }, [strokes])

  function at(e: React.PointerEvent<HTMLCanvasElement>): [number, number] {
    const box = e.currentTarget.getBoundingClientRect()
    return [Math.round(((e.clientX - box.left) / box.width) * WIDTH), Math.round(((e.clientY - box.top) / box.height) * HEIGHT)]
  }

  return (
    <canvas
      ref={ref}
      width={WIDTH}
      height={HEIGHT}
      aria-label="Drawing"
      className={`w-full aspect-[4/3] rounded-2xl bg-white ${pen ? 'touch-none cursor-crosshair' : ''}`}
      onPointerDown={(e) => {
        if (!pen || drawing.current !== null) return
        drawing.current = e.pointerId
        e.currentTarget.setPointerCapture(e.pointerId)
        pen.onStart({ id: crypto.randomUUID(), color: pen.color, size: pen.size, points: at(e) })
      }}
      onPointerMove={(e) => {
        if (pen && drawing.current === e.pointerId) pen.onMove(...at(e))
      }}
      onPointerUp={() => (drawing.current = null)}
      onPointerCancel={() => (drawing.current = null)}
    />
  )
}
