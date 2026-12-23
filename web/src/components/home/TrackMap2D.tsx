import { animate, createScope, svg as animeSvg } from 'animejs'
import { useEffect, useRef, useState } from 'react'
import { MOTION_PRESETS, useReducedMotion } from '../../lib/motion'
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
  const sectorRef = useRef<SVGGElement>(null)
  const drsRef = useRef<SVGGElement>(null)
  const [sectorLines, setSectorLines] = useState<string[]>([])
  const [drsLines, setDrsLines] = useState<DtlLine[]>([])
  const [startMark, setStartMark] = useState<(Vec & { angle: number }) | null>(null)
  const reduced = useReducedMotion()

  useEffect(() => {
    const el = pathRef.current
    if (!el) return
    const total = el.getTotalLength()
    if (!total) {
      setSectorLines([])
      setDrsLines([])
      setStartMark(null)
      return
    }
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
  }, [path, startAt, circuitId])

  // 描线：进入视口后播一次（列表赛道）；Hero 立即可见则立即触发。
  useEffect(() => {
    const el = pathRef.current
    if (!el) return
    if (reduced) return
    let started = false
    let scope: ReturnType<typeof createScope> | null = null

    const startDraw = () => {
      if (started) return
      started = true
      const [drawable] = animeSvg.createDrawable(el, 0, 0)
      if (!drawable) return
      scope = createScope({ root: el })
      scope.execute(() =>
        animate(drawable, {
          draw: '0 1',
          duration: MOTION_PRESETS.linear.drawDuration,
          ease: 'inOut(2)',
        }),
      )
    }

    if (typeof IntersectionObserver === 'undefined') {
      startDraw()
      return () => scope?.revert()
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          startDraw()
          observer.disconnect()
        }
      },
      { threshold: 0.2 },
    )
    observer.observe(el)
    return () => {
      observer.disconnect()
      scope?.revert()
    }
  }, [path, reduced])

  // 分段 / DRS 淡入淡出（350ms），进入视口后按 mode 混合。
  useEffect(() => {
    const sector = sectorRef.current
    const drs = drsRef.current
    if (!sector || !drs) return
    const sectorTarget = mode === 'sector' ? 1 : 0
    const drsTarget = mode === 'drs' ? 1 : 0
    if (reduced) {
      sector.style.opacity = String(sectorTarget)
      drs.style.opacity = String(drsTarget)
      return
    }
    const anims = [
      animate(sector, {
        opacity: [Number(sector.style.opacity || 0), sectorTarget],
        duration: MOTION_PRESETS.linear.trackFadeDuration,
        ease: 'out(2)',
      }),
      animate(drs, {
        opacity: [Number(drs.style.opacity || 0), drsTarget],
        duration: MOTION_PRESETS.linear.trackFadeDuration,
        ease: 'out(2)',
      }),
    ]
    return () => {
      for (const a of anims) a.revert()
    }
  }, [mode, path, reduced])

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
        stroke="#ffffff"
        strokeOpacity={0.05}
        strokeWidth={14}
        strokeLinejoin="round"
        strokeLinecap="round"
      />
      <path
        key={`main-${path}`}
        ref={pathRef}
        className="track-main"
        d={path}
        fill="none"
        stroke="#d7dde6"
        strokeOpacity={0.95}
        strokeWidth={2.8}
        strokeLinejoin="round"
        strokeLinecap="round"
      />

      <g
        key={`sector-${path}`}
        ref={sectorRef}
        className={mode === 'sector' ? 'track-fade-sector' : undefined}
        opacity={mode === 'sector' ? 1 : 0}
      >
        {sectorLines.map((points, i) => (
          <polyline
            key={`sector-${i}`}
            points={points}
            fill="none"
            stroke={SECTOR_COLORS[i]}
            strokeWidth={3.6}
            strokeLinecap="round"
            strokeLinejoin="round"
            opacity={0.94}
          />
        ))}
      </g>

      <g
        key={`drs-${path}`}
        ref={drsRef}
        className={mode === 'drs' ? 'track-fade-drs' : undefined}
        opacity={mode === 'drs' ? 1 : 0}
      >
        {drsLines.map((line, i) => (
          <g key={`drs-${i}`}>
            <polyline
              points={line.points}
              fill="none"
              stroke="#22c55e"
              strokeWidth={8}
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
      </g>

      {startMark ? (
        <line
          x1={startMark.x - 14}
          y1={startMark.y}
          x2={startMark.x + 14}
          y2={startMark.y}
          stroke="#ffffff"
          strokeWidth={3.5}
          transform={`rotate(${startMark.angle + 90} ${startMark.x} ${startMark.y})`}
        />
      ) : null}
    </svg>
  )
}
