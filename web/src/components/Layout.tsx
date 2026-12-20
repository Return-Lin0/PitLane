import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef } from 'react'
import { NavLink, Outlet, useLocation } from 'react-router-dom'
import { api } from '../lib/api'
import { relativeFromNow } from '../lib/format'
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

  return (
    <div className="flex min-h-screen flex-col">
      <header className="sticky top-0 z-50 border-b border-line bg-bg">
        <div className="flex flex-wrap items-center gap-x-4 px-4 py-1.5 sm:px-6">
          <NavLink to="/" className="inline-flex min-h-11 shrink-0 items-center gap-1.5">
            <span className="font-mono text-[13px] font-bold tracking-wide text-f1-red">F1</span>
            <span className="font-display text-sm font-bold tracking-tight">PIT LANE</span>
            <span className="hidden text-[11px] font-medium text-muted sm:inline">中文数据站</span>
          </NavLink>
          <nav className="nav-scroll order-3 -mx-1 flex w-full items-center overflow-x-auto sm:order-none sm:ml-2 sm:w-auto sm:flex-1">
            {nav.map((item) => (
              <NavLink key={item.to} to={item.to} end={item.end} className="nav-link">
                {item.label}
              </NavLink>
            ))}
          </nav>
        </div>
      </header>

      <Ticker />

      <main className="mx-auto w-full max-w-[1320px] flex-1 px-4 pb-11 pt-8 sm:px-6">
        <div key={pathname} className="page-in">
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
