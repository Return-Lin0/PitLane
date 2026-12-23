import { animate } from 'animejs'
import { useEffect, useRef, useState } from 'react'
import { MOTION_PRESETS, prefersReducedMotion } from '../lib/motion'

/** 数字滚动：Anime.js 650ms ease-out；reduced-motion 直接显示终值 */
export function CountUp({ value, className }: { value: number; className?: string }) {
  const [display, setDisplay] = useState(value)
  const mounted = useRef(false)
  const prev = useRef(value)

  useEffect(() => {
    const reduce = prefersReducedMotion()
    const finalValue = Number.isFinite(value) ? value : 0
    const from = mounted.current ? prev.current : 0
    mounted.current = true
    prev.current = finalValue

    if (reduce || from === finalValue) {
      setDisplay(finalValue)
      return
    }

    const state = { v: from }
    const anim = animate(state, {
      v: finalValue,
      duration: MOTION_PRESETS.linear.countDuration,
      ease: 'out(3)',
      onUpdate: () => setDisplay(Math.round(state.v)),
      onComplete: () => setDisplay(finalValue),
    })
    return () => {
      anim.revert()
    }
  }, [value])

  return <span className={className}>{display.toLocaleString('en-US')}</span>
}
