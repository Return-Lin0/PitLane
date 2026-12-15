import { useEffect, useRef, useState } from 'react'

/** 数字滚动：挂载/变化时 650ms ease-out-cubic；reduced-motion 直接显示终值 */
export function CountUp({ value, className }: { value: number; className?: string }) {
  const [display, setDisplay] = useState(value)
  const mounted = useRef(false)
  const prev = useRef(value)

  useEffect(() => {
    const reduce =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const finalValue = Number.isFinite(value) ? value : 0
    const from = mounted.current ? prev.current : 0
    mounted.current = true
    prev.current = finalValue

    if (reduce || typeof requestAnimationFrame === 'undefined' || from === finalValue) {
      setDisplay(finalValue)
      return
    }

    let raf = 0
    let start = 0
    const duration = 650
    const tick = (t: number) => {
      if (!start) start = t
      let progress = (t - start) / duration
      if (progress < 0) progress = 0
      if (progress > 1) progress = 1
      const eased = 1 - Math.pow(1 - progress, 3)
      setDisplay(Math.round(from + (finalValue - from) * eased))
      if (progress < 1) raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [value])

  return <span className={className}>{display.toLocaleString('en-US')}</span>
}
