import { useEffect, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { NavLink, Outlet, useLocation } from 'react-router-dom'
import { api } from '../lib/api'
import { relativeFromNow } from '../lib/format'

const nav = [
  { to: '/', label: '首页', end: true },
  { to: '/races', label: '赛历' },
  { to: '/circuits', label: '赛道' },
  { to: '/results', label: '赛果' },
  { to: '/standings', label: '积分榜' },
  { to: '/drivers', label: '车手' },
  { to: '/teams', label: '车队' },
]

/** 数据超过该时长视为可能过期 */
const STALE_MS = 24 * 60 * 60 * 1000

export function Layout() {
  const { pathname } = useLocation()
  const isHome = pathname === '/'
  const [scrolled, setScrolled] = useState(false)

  useEffect(() => {
    if (!isHome) return
    const onScroll = () => setScrolled(window.scrollY > 80)
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [isHome])

  const meta = useQuery({
    queryKey: ['meta'],
    queryFn: api.meta,
    staleTime: 5 * 60_000,
  })
  const updatedAt = meta.data?.updatedAt
  const stale = updatedAt ? Date.now() - new Date(updatedAt).getTime() > STALE_MS : false

  return (
    <div className="flex min-h-screen flex-col">
      <header
        className={
          isHome
            ? `fixed inset-x-0 top-0 z-40 border-b transition-colors duration-300 ${
                scrolled ? 'border-line bg-bg/90 backdrop-blur' : 'border-transparent bg-transparent'
              }`
            : 'border-b border-line bg-bg'
        }
      >
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center gap-x-6 gap-y-1 px-5 py-3 sm:px-10">
          <NavLink to="/" className="inline-flex min-h-11 items-center text-lg font-semibold tracking-tight">
            <span className="text-f1-red">F1</span> 中文数据站
          </NavLink>
          <nav className="flex flex-wrap gap-x-5 gap-y-1 text-sm">
            {nav.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  `relative inline-flex min-h-11 items-center transition ${isActive ? 'text-ink' : 'text-muted hover:text-ink'}`
                }
              >
                {({ isActive }) => (
                  <>
                    {item.label}
                    {isActive && <span className="absolute inset-x-0 bottom-0 h-0.5 bg-f1-red" />}
                  </>
                )}
              </NavLink>
            ))}
          </nav>
        </div>
      </header>

      <main className={isHome ? '' : 'mx-auto w-full max-w-6xl flex-1 px-5 py-6 sm:px-10'}>
        <Outlet />
      </main>

      <footer className="border-t border-line px-5 py-4 text-center text-xs text-muted sm:px-10">
        <div>
          数据来源：Jolpica-F1 / Ergast、OpenF1（均非官方）。本站为个人项目，不保证数据准确性与时效性。
        </div>
        {updatedAt && (
          <div className={`mt-1 ${stale ? 'font-medium text-amber-400' : 'text-muted'}`}>
            {stale ? '⚠ 数据可能过期：' : '数据更新于 '}
            {relativeFromNow(updatedAt)}
          </div>
        )}
      </footer>
    </div>
  )
}
