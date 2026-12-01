import { NavLink, Outlet } from 'react-router-dom'

const nav = [
  { to: '/', label: '首页', end: true },
  { to: '/races', label: '赛历' },
  { to: '/standings', label: '积分榜' },
  { to: '/drivers', label: '车手' },
  { to: '/teams', label: '车队' },
]

export function Layout() {
  return (
    <div className="min-h-screen flex flex-col">
      <header className="bg-f1-dark text-white">
        <div className="mx-auto flex max-w-5xl items-center gap-6 px-4 py-3">
          <NavLink to="/" className="text-lg font-bold tracking-tight">
            <span className="text-f1-red">F1</span> 中文数据站
          </NavLink>
          <nav className="flex flex-wrap gap-1 text-sm">
            {nav.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  `rounded-md px-3 py-1.5 transition ${
                    isActive ? 'bg-f1-red text-white' : 'text-zinc-300 hover:bg-white/10'
                  }`
                }
              >
                {item.label}
              </NavLink>
            ))}
          </nav>
        </div>
      </header>

      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-6">
        <Outlet />
      </main>

      <footer className="border-t border-zinc-200 px-4 py-4 text-center text-xs text-zinc-500">
        数据来源：Jolpica-F1 / Ergast、OpenF1（均非官方）。本站为个人项目，不保证数据准确性与时效性。
      </footer>
    </div>
  )
}
