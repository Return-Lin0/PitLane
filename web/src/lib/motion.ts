import { animate, createScope, spring, stagger, type EasingParam, type JSAnimation, type Scope } from 'animejs'
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'

/**
 * Anime.js v4 的 spring 缓动会用自己的 settlingDuration 覆盖动画 duration；
 * 这里保留 Apple 预设的刚度/阻尼/质量，同时把时长压到指定毫秒，
 * 保证 Hero 600ms 内完成、弹层关闭不超过 250ms。
 */
function cappedSpring(
  params: { stiffness: number; damping: number; mass: number },
  duration: number,
): EasingParam {
  const easing = spring(params)
  easing.settlingDuration = duration
  return easing
}

/** y-motion "apple" 预设：沉稳、干净、几乎零回弹（stage15；2026-12-29 整体放慢一档，更舒缓） */
export const MOTION_PRESETS = {
  apple: {
    spring: (duration = 540) => cappedSpring({ stiffness: 210, damping: 26, mass: 1 }, duration),
    microSpring: (duration = 320) => cappedSpring({ stiffness: 300, damping: 26, mass: 0.9 }, duration),
    staggerMs: 40,
    travelY: 22,
    charStaggerMs: 36,
    entranceDuration: 540,
    pageDuration: 380,
    countDuration: 1200,
    modalDuration: 280,
    modalExitDuration: 220,
    starDuration: 520,
    navDuration: 400,
    drawDuration: 1100,
    trackFadeDuration: 450,
    barDuration: 760,
    progressDuration: 760,
  },
} as const

/** 同步读取 prefers-reduced-motion（SSR/老浏览器安全） */
export function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return true
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

/** 响应式读取 prefers-reduced-motion */
export function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(prefersReducedMotion)
  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)')
    const onChange = () => setReduced(mq.matches)
    onChange()
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [])
  return reduced
}

/**
 * Anime.js v4 createScope 的 React 封装：
 * - 在根元素挂载后按需创建 scope
 * - scope.execute 内的动画统一在卸载时 revert
 */
export function useMotionScope<T extends HTMLElement>() {
  const ref = useRef<T | null>(null)
  const scopeRef = useRef<Scope | null>(null)
  const reduced = useReducedMotion()

  const run = useCallback(<R,>(fn: () => R): R | undefined => {
    if (!ref.current) return fn()
    if (!scopeRef.current) scopeRef.current = createScope({ root: ref.current as HTMLElement })
    return scopeRef.current.execute(fn)
  }, [])

  useEffect(() => {
    return () => {
      scopeRef.current?.revert()
      scopeRef.current = null
    }
  }, [])

  return { ref, run, reduced }
}

/**
 * 列表/卡片入场 stagger：每季只播一次（key 由调用方提供），
 * 仅播放前 max 个子项；reduced-motion 跳过。
 */
export function useStaggerEntrance<T extends HTMLElement>(
  key: unknown,
  options: { selector?: string; max?: number } = {},
) {
  const ref = useRef<T | null>(null)
  const reduced = useReducedMotion()
  const played = useRef<unknown>(undefined)
  const optsRef = useRef(options)
  optsRef.current = options

  useEffect(() => {
    if (reduced || key === undefined || key === null) return
    if (played.current === key) return
    const root = ref.current
    if (!root) return
    const selector = optsRef.current.selector ?? ':scope > *'
    const nodes = Array.from(root.querySelectorAll<HTMLElement>(selector)).slice(
      0,
      optsRef.current.max ?? 12,
    )
    if (nodes.length === 0) return
    played.current = key
    const scope = createScope({ root })
    const anim = scope.execute(() =>
      animate(nodes, {
        opacity: [0, 1],
        translateY: [`${MOTION_PRESETS.apple.travelY}px`, '0px'],
        duration: MOTION_PRESETS.apple.entranceDuration,
        delay: stagger(MOTION_PRESETS.apple.staggerMs),
        ease: MOTION_PRESETS.apple.spring(MOTION_PRESETS.apple.entranceDuration),
      }),
    )
    return () => {
      if (anim && typeof anim === 'object' && 'revert' in anim) (anim as JSAnimation).revert()
      scope.revert()
      played.current = undefined
    }
  }, [key, reduced])

  return ref
}

/**
 * FLIP 列表重排：元素带 data-flip-id，容器内节点顺序变化时从旧位置平滑过渡到新位置。
 */
export function useFlipList<T extends HTMLElement>(orderKey: string, duration = 360) {
  const ref = useRef<T | null>(null)
  const positions = useRef(new Map<string, { left: number; top: number }>())
  const lastOrderKey = useRef<string | null>(null)
  const scopeRef = useRef<Scope | null>(null)
  const latestAnim = useRef(new WeakMap<HTMLElement, JSAnimation>())
  const reduced = useReducedMotion()

  const measure = (root: T | null): Map<string, { left: number; top: number }> => {
    const next = new Map<string, { left: number; top: number }>()
    if (!root) return next
    for (const el of Array.from(root.querySelectorAll<HTMLElement>('[data-flip-id]'))) {
      const id = el.dataset.flipId
      if (!id) continue
      const r = el.getBoundingClientRect()
      next.set(id, { left: r.left, top: r.top })
    }
    return next
  }

  // 每次提交后记录位置；仅当 orderKey 真正变化时触发 FLIP 动画。
  // 这样数据首次到达渲染出表格时也会先记录初始位置。
  useLayoutEffect(() => {
    const root = ref.current
    const next = measure(root)
    const prevOrder = lastOrderKey.current
    const orderChanged = prevOrder !== null && prevOrder !== orderKey
    lastOrderKey.current = orderKey
    if (root && !reduced && orderChanged && positions.current.size > 0) {
      if (!scopeRef.current) scopeRef.current = createScope({ root })
      const scope = scopeRef.current
      for (const el of Array.from(root.querySelectorAll<HTMLElement>('[data-flip-id]'))) {
        const id = el.dataset.flipId
        if (!id) continue
        const prev = positions.current.get(id)
        const now = next.get(id)
        if (!prev || !now) continue
        const dx = prev.left - now.left
        const dy = prev.top - now.top
        if (Math.abs(dx) > 0.5 || Math.abs(dy) > 0.5) {
          let anim: JSAnimation | null = null
          scope.execute(() => {
            anim = animate(el, {
              translateX: [dx, 0],
              translateY: [dy, 0],
              duration,
              ease: MOTION_PRESETS.apple.spring(duration),
              onComplete: () => {
                if (anim && latestAnim.current.get(el) === anim) {
                  el.style.transform = ''
                  el.style.translate = ''
                  el.style.scale = ''
                  latestAnim.current.delete(el)
                }
              },
            })
            return anim
          })
          if (anim) latestAnim.current.set(el, anim)
        }
      }
    }
    positions.current = next
  })

  useEffect(() => {
    const onResize = () => {
      positions.current.clear()
      lastOrderKey.current = null
    }
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [])

  useEffect(() => {
    return () => {
      scopeRef.current?.revert()
      scopeRef.current = null
    }
  }, [])

  return ref
}
