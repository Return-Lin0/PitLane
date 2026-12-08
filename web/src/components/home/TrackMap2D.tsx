import { useEffect, useRef, useState } from 'react'
import { DRS_BY_CIRCUIT } from '../../lib/trackLayouts'

export type TrackMode = 'clean' | 'sector' | 'drs'

const SECTOR_COLORS = ['#ff3b30', '#2f7bff', '#ffd60a']
const SECTOR_CUTS = [0, 0.33, 0.66, 1]

interface Vec {
  x: number
  y: number
}

interface DtlLine {
  points: string
  tick: Vec & { angle: number }
}

interface Props {
  path: string
  startAt?: number
  mode: TrackMode
  circuitId?: string
  className?: string
}

function pointsAttr(points: Vec[]): string {
  return points.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ')
}

function sampleRange(el: SVGPathElement, from: number, to: number, steps: number): Vec[] {
  const out: Vec[] = []
  for (let i = 0; i <= steps; i++) {
    const p = el.getPointAtLength(from + ((to - from) * i) / steps)
    out.push({ x: p.x, y: p.y })
  }
  return out
}

function tangentDeg(el: SVGPathElement, at: number): number {
  const total = el.getTotalLength()
  const a = el.getPointAtLength(at)
  const b = el.getPointAtLength(at + total * 0.01 > total ? at - total * 0.01 : at + total * 0.01)
  return (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI
}

export function hasDrs(circuitId: string): boolean {
  return Boolean(DRS_BY_CIRCUIT[circuitId]?.length)
}

export function TrackMap2D({ path, startAt = 0, mode, circuitId, className }: Props) {
  const pathRef = useRef<SVGPathElement>(null)
  const [sectorLines, setSectorLines] = useState<string[]>([])
  const [drsLines, setDrsLines] = useState<DtlLine[]>([])
  const [startMark, setStartMark] = useState<(Vec & { angle: number }) | null>(null)
  const [arrows, setArrows] = useState<(Vec & { angle: number })[]>([])
  const [length, setLength] = useState(0)
  const [dash, setDash] = useState(0)
  const [reduced, setReduced] = useState(false)

  useEffect(() => {
    const el = pathRef.current
    if (!el) return
    const total = el.getTotalLength()
    if (!total) {
      setSectorLines([])
      setDrsLines([])
      setStartMark(null)
      setArrows([])
      setLength(0)
      return
    }
    setLength(total)
    setSectorLines(
      SECTOR_CUTS.slice(0, 3).map((cut, i) =>
        pointsAttr(sampleRange(el, cut * total, SECTOR_CUTS[i + 1] * total, 60)),
      ),
    )
    const zones = DRS_BY_CIRCUIT[circuitId ?? ''] ?? []
    setDrsLines(
      zones.map(([from, to]) => {
        const p = el.getPointAtLength(from * total)
        return {
          points: pointsAttr(sampleRange(el, from * total, to * total, 40)),
          tick: { x: p.x, y: p.y, angle: tangentDeg(el, from * total) },
        }
      }),
    )
    const at = (((startAt % 1) + 1) % 1) * total
    const p = el.getPointAtLength(at)
    setStartMark({ x: p.x, y: p.y, angle: tangentDeg(el, at) })
    setArrows(
      [0.15, 0.33, 0.51, 0.69, 0.87].map((t) => {
        const tAt = t * total
        const point = el.getPointAtLength(tAt)
        return { x: point.x, y: point.y, angle: tangentDeg(el, tAt) }
      }),
    )
    const media = window.matchMedia('(prefers-reduced-motion: reduce)')
    setReduced(media.matches)
    if (!media.matches) {
      setDash(total)
      const raf = requestAnimationFrame(() => setDash(0))
      return () => cancelAnimationFrame(raf)
    }
    setDash(0)
    return undefined
  }, [path, startAt, circuitId])

  return (
    <svg
      viewBox="0 0 1000 1000"
      preserveAspectRatio="xMidYMid meet"
      className={className}
      role="img"
      aria-label="赛道平面图"
    >
      <path
        d={path}
        fill="none"
        stroke="rgba(255,255,255,0.06)"
        strokeWidth={20}
        strokeLinejoin="round"
        strokeLinecap="round"
      />
      <path
        ref={pathRef}
        d={path}
        fill="none"
        stroke="rgba(236,236,238,0.72)"
        strokeWidth={5}
        strokeLinejoin="round"
        strokeLinecap="round"
        strokeDasharray={reduced ? undefined : length || undefined}
        strokeDashoffset={reduced ? undefined : dash}
        style={reduced ? undefined : { transition: 'stroke-dashoffset 900ms ease-out' }}
      />

      {sectorLines.map((points, i) => (
        <polyline
          key={`sector-${i}`}
          points={points}
          fill="none"
          stroke={SECTOR_COLORS[i]}
          strokeWidth={5}
          strokeLinecap="round"
          strokeLinejoin="round"
          opacity={mode === 'sector' ? 0.92 : 0}
          style={{ transition: 'opacity 250ms ease-out' }}
        />
      ))}

      {drsLines.map((line, i) => (
        <g key={`drs-${i}`} opacity={mode === 'drs' ? 1 : 0} style={{ transition: 'opacity 250ms ease-out' }}>
          <polyline
            points={line.points}
            fill="none"
            stroke="#22c55e"
            strokeWidth={9}
            strokeLinecap="round"
            strokeLinejoin="round"
            opacity={0.85}
          />
          <line
            x1={line.tick.x - 6}
            y1={line.tick.y}
            x2={line.tick.x + 6}
            y2={line.tick.y}
            stroke="#ffffff"
            strokeWidth={2}
            transform={`rotate(${line.tick.angle + 90} ${line.tick.x} ${line.tick.y})`}
          />
        </g>
      ))}

      {arrows.map((arrow, i) => (
        <g
          key={`arrow-${i}`}
          transform={`translate(${arrow.x.toFixed(1)} ${arrow.y.toFixed(1)}) rotate(${arrow.angle.toFixed(1)})`}
          opacity={mode === 'clean' ? 0.9 : 0.75}
        >
          <path d="M 9 0 L -4 -6 L -1.5 0 L -4 6 Z" fill="rgba(255,255,255,0.78)" />
        </g>
      ))}

      {startMark ? (
        <line
          x1={startMark.x - 14}
          y1={startMark.y}
          x2={startMark.x + 14}
          y2={startMark.y}
          stroke="#ffffff"
          strokeWidth={4}
          transform={`rotate(${startMark.angle + 90} ${startMark.x} ${startMark.y})`}
        />
      ) : null}
    </svg>
  )
}
