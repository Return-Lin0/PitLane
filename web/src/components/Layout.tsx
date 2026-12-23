import { useQuery, useQueryClient } from '@tanstack/react-query'
import { animate, type JSAnimation } from 'animejs'
import { useCallback, useEffect, useRef } from 'react'
import { NavLink, Outlet, useLocation } from 'react-router-dom'
import { api } from '../lib/api'
import { relativeFromNow } from '../lib/format'
import { MOTION_PRESETS, useReducedMotion } from '../lib/motion'
import { useNow } from '../lib/useNow'
import { Ticker } from './Ticker'

const nav = [
  { to: '/', label: '首页', end: true },
  { to: '/races', label: '赛历' },
  { to: '/circuits', label: '赛道' },
  { to: '/results', label: '赛果' },
  { to: '/standings', label: '积分榜' },
  { to: '/drivers', label: '车手' },
  { to: '/teams', label: '车队' },
  { to: '/compare', label: '对比' },
]

/** 数据超过该时长视为可能过期 */
const STALE_MS = 24 * 60 * 60 * 1000

export function Layout() {
  const { pathname } = useLocation()
  const queryClient = useQueryClient()
  const now = useNow(30_000)
  const reduced = useReducedMotion()

  const navRef = useRef<HTMLElement>(null)
  const activeBarRef = useRef<HTMLSpanElement>(null)
  const hoverPillRef = useRef<HTMLSpanElement>(null)
  const activePosRef = useRef<{ x: number; w: number } | null>(null)
  const hoverPosRef = useRef<{ x: number; w: number } | null>(null)
  const pageRef = useRef<HTMLDivElement>(null)
  const pageAnimRef = useRef<JSAnimation | null>(null)
  const activeAnimRef = useRef<JSAnimation | null>(null)
  const hoverAnimRef = useRef<JSAnimation | null>(null)

  const meta = useQuery({
    queryKey: ['meta'],
    queryFn: api.meta,
    staleTime: 60_000,
    refetchInterval: 60_000,
    refetchOnWindowFocus: true,
  })
  const updatedAt = meta.data?.updatedAt
  const stale = updatedAt ? now - new Date(updatedAt).getTime() > STALE_MS : false

  // 后端同步完成后 updatedAt 会变化：自动刷新其余页面的查询数据。
  const lastUpdatedRef = useRef<string | undefined>(undefined)
  useEffect(() => {
    if (!updatedAt) return
    const prev = lastUpdatedRef.current
    if (prev !== undefined && prev !== updatedAt) {
      void queryClient.invalidateQueries({ predicate: (q) => q.queryKey[0] !== 'meta' })
    }
    lastUpdatedRef.current = updatedAt
  }, [updatedAt, queryClient])

  // 导航下划线：共享指示器在旧项与新项之间滑动（FLIP）。
  useEffect(() => {
    const navEl = navRef.current
    const bar = activeBarRef.current
    if (!navEl || !bar) return
    const focusActive = (instant = false) => {
      const active = navEl.querySelector<HTMLElement>('a[aria-current="page"]')
      if (!active) return
      const next = { x: active.offsetLeft, w: active.offsetWidth }
      const prev = activePosRef.current
      activePosRef.current = next
      activeAnimRef.current?.revert()
      activeAnimRef.current = null
      if (reduced || !prev || instant) {
        bar.style.width = `${next.w}px`
        bar.style.transform = `translateX(${next.x}px)`
        return
      }
      bar.style.width = `${next.w}px`
      activeAnimRef.current = animate(bar, {
        translateX: [prev.x, next.x],
        scaleX: [prev.w / Math.max(1, next.w), 1],
        duration: MOTION_PRESETS.linear.navDuration,
        ease: MOTION_PRESETS.linear.spring(MOTION_PRESETS.linear.navDuration),
      })
    }
    focusActive()
    const onResize = () => focusActive(true)
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [pathname, reduced])

  useEffect(() => {
    return () => {
      pageAnimRef.current?.revert()
      activeAnimRef.current?.revert()
      hoverAnimRef.current?.revert()
    }
  }, [])

  // 页面切换：标题与内容轻微上移动画（300ms），不做整页横移。
  useEffect(() => {
    const el = pageRef.current
    if (!el) return
    if (reduced) {
      el.style.opacity = '1'
      el.style.transform = 'none'
      return
    }
    const anim = animate(el, {
      opacity: [0, 1],
      translateY: [6, 0],
      duration: MOTION_PRESETS.linear.pageDuration,
      ease: MOTION_PRESETS.linear.spring(MOTION_PRESETS.linear.pageDuration),
    })
    pageAnimRef.current = anim
    return () => {
      anim.revert()
      if (pageAnimRef.current === anim) pageAnimRef.current = null
    }
  }, [pathname, reduced])

  const moveHoverPill = useCallback(
    (el: HTMLElement) => {
      const pill = hoverPillRef.current
      if (!pill) return
      if (
        typeof window !== 'undefined' &&
        window.matchMedia &&
        !window.matchMedia('(hover: hover) and (pointer: fine)').matches
      ) {
        return
      }
      const next = { x: el.offsetLeft, w: el.offsetWidth }
      const prev = hoverPosRef.current
      hoverPosRef.current = next
      hoverAnimRef.current?.revert()
      hoverAnimRef.current = null
      if (reduced || !prev) {
        pill.style.width = `${next.w}px`
        pill.style.transform = `translateX(${next.x}px)`
        pill.style.opacity = '1'
        return
      }
      pill.style.width = `${next.w}px`
      hoverAnimRef.current = animate(pill, {
        translateX: [prev?.x ?? next.x, next.x],
        scaleX: [prev.w / Math.max(1, next.w), 1],
        opacity: 1,
        duration: 260,
        ease: MOTION_PRESETS.linear.spring(260),
      })
    },
    [reduced],
  )

  const hideHoverPill = useCallback(() => {
    const pill = hoverPillRef.current
    if (!pill) return
    hoverAnimRef.current?.revert()
    hoverAnimRef.current = null
    if (reduced) {
      pill.style.opacity = '0'
      return
    }
    hoverAnimRef.current = animate(pill, { opacity: 0, duration: 180, ease: 'out(2)' })
  }, [reduced])

  return (
    <div className="flex min-h-screen flex-col">
      <header className="sticky top-0 z-50 border-b border-line bg-bg">
        <div className="flex flex-wrap items-center gap-x-4 px-4 py-1.5 sm:px-6">
          <NavLink to="/" className="inline-flex min-h-11 shrink-0 items-center gap-1.5">
            <span className="font-mono text-[13px] font-bold tracking-wide text-f1-red">F1</span>
            <span className="font-display text-sm font-bold tracking-tight">PIT LANE</span>
            <span className="hidden text-[11px] font-medium text-muted sm:inline">中文数据站</span>
          </NavLink>
          <nav
            ref={navRef}
            className="nav-scroll order-3 -mx-1 flex w-full items-center overflow-x-auto sm:order-none sm:ml-2 sm:w-auto sm:flex-1"
            onMouseLeave={hideHoverPill}
            onBlur={(e) => {
              if (!e.currentTarget.contains(e.relatedTarget as Node | null)) hideHoverPill()
            }}
          >
            <div className="nav-inner">
              {nav.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  className="nav-link"
                  onMouseEnter={(e) => moveHoverPill(e.currentTarget)}
                  onFocus={(e) => moveHoverPill(e.currentTarget)}
                >
                  {item.label}
                </NavLink>
              ))}
              <span ref={hoverPillRef} className="nav-hover-pill" aria-hidden="true" />
              <span ref={activeBarRef} className="nav-active-bar" aria-hidden="true" />
            </div>
          </nav>
        </div>
      </header>

      <Ticker />

      <main className="mx-auto w-full max-w-[1320px] flex-1 px-4 pb-11 pt-8 sm:px-6">
        <div ref={pageRef} key={pathname}>
          <Outlet />
        </div>
      </main>

      <footer className="mx-auto flex w-full max-w-[1320px] flex-wrap items-start justify-between gap-x-6 gap-y-2 border-t border-line px-4 py-5 text-[11.5px] text-muted sm:px-6">
        <span className="max-w-2xl">
          数据来源：Jolpica-F1 / Ergast、OpenF1（均非官方）。本站为个人项目，不保证数据准确性与时效性。
        </span>
        {updatedAt && (
          <span className={stale ? 'font-medium text-amber-400' : 'text-muted'}>
            {stale ? '⚠ 数据可能过期：' : '数据更新于 '}
            {relativeFromNow(updatedAt, now)}
          </span>
        )}
      </footer>
    </div>
  )
}
