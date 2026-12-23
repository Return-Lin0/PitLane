import { animate, type JSAnimation } from 'animejs'
import { useEffect, useRef } from 'react'
import { useFollow, type FollowKind } from '../lib/follow'
import { MOTION_PRESETS, useReducedMotion } from '../lib/motion'

const STAR_PATH =
  'M12 2.6l2.9 5.88 6.49.94-4.7 4.58 1.11 6.46L12 17.4l-5.8 3.06 1.11-6.46-4.7-4.58 6.49-.94L12 2.6z'

export function StarButton({
  kind,
  id,
  label,
}: {
  kind: FollowKind
  id: string
  label: string
}) {
  const { isFollowed, toggle } = useFollow(kind)
  const followed = isFollowed(id)
  const svgRef = useRef<SVGSVGElement>(null)
  const animRef = useRef<JSAnimation | null>(null)
  const reduced = useReducedMotion()

  useEffect(() => {
    return () => {
      animRef.current?.revert()
      animRef.current = null
    }
  }, [])

  return (
    <button
      type="button"
      aria-pressed={followed}
      aria-label={`${followed ? '取消关注' : '关注'} ${label}`}
      title={followed ? '取消关注' : '关注'}
      onClick={(e) => {
        e.preventDefault()
        e.stopPropagation()
        toggle(id)
        if (!reduced && svgRef.current) {
          animRef.current?.revert()
          animRef.current = animate(svgRef.current, {
            scale: [1, 1.18, 1],
            duration: MOTION_PRESETS.linear.starDuration,
            ease: MOTION_PRESETS.linear.microSpring(MOTION_PRESETS.linear.starDuration),
            onComplete: () => {
              if (svgRef.current) {
                svgRef.current.style.transform = ''
                svgRef.current.style.scale = ''
              }
            },
          })
        }
      }}
      className={`inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-[2px] transition-colors ${
        followed ? 'text-f1-red' : 'text-muted hover:text-f1-red'
      }`}
    >
      <svg
        ref={svgRef}
        width="18"
        height="18"
        viewBox="0 0 24 24"
        fill={followed ? 'currentColor' : 'none'}
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d={STAR_PATH} />
      </svg>
    </button>
  )
}
