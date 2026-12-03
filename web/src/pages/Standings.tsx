import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Empty, ErrorBox, Loading } from '../components/Feedback'
import { api } from '../lib/api'
import { zhDriverName, zhTeam } from '../lib/format'

type Tab = 'drivers' | 'constructors'

export function Standings() {
  const seasons = useQuery({ queryKey: ['seasons'], queryFn: api.seasons })
  const [tab, setTab] = useState<Tab>('drivers')
  const [selected, setSelected] = useState<number | null>(null)
  const year = selected ?? seasons.data?.[0]

  const drivers = useQuery({
    queryKey: ['driverStandings', year],
    queryFn: () => api.driverStandings(year as number),
    enabled: year !== undefined && tab === 'drivers',
  })

  const constructors = useQuery({
    queryKey: ['constructorStandings', year],
    queryFn: () => api.constructorStandings(year as number),
    enabled: year !== undefined && tab === 'constructors',
  })

  if (seasons.isLoading) return <Loading />
  if (seasons.error) return <ErrorBox error={seasons.error} onRetry={() => seasons.refetch()} />

  const rows = tab === 'drivers' ? drivers : constructors
  const maxPoints = Math.max(1, ...((rows.data ?? []).map((r) => r.points) as number[]))

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-xl font-semibold">积分榜</h1>
        <select
          className="rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-sm"
          value={year ?? ''}
          onChange={(e) => setSelected(Number(e.target.value))}
        >
          {(seasons.data ?? []).map((y) => (
            <option key={y} value={y}>
              {y} 赛季
            </option>
          ))}
        </select>
      </div>

      <div className="flex gap-1">
        {[
          { key: 'drivers' as const, label: '车手' },
          { key: 'constructors' as const, label: '车队' },
        ].map((t) => (
          <button
            key={t.key}
            onClick={() => setTab(t.key)}
            className={`rounded-lg px-4 py-1.5 text-sm ${
              tab === t.key ? 'bg-f1-dark text-white' : 'border border-zinc-300 bg-white'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {rows.isLoading && <Loading />}
      {rows.error && <ErrorBox error={rows.error} onRetry={() => rows.refetch()} />}
      {rows.data && rows.data.length === 0 && <Empty text="该赛季暂无积分数据" />}

      {rows.data && rows.data.length > 0 && (
        <div className="card overflow-x-auto p-0">
          <table className="w-full">
            <thead className="border-b border-zinc-200">
              <tr>
                <th className="th">名次</th>
                <th className="th">{tab === 'drivers' ? '车手' : '车队'}</th>
                {tab === 'drivers' && <th className="th">车队</th>}
                <th className="th">胜场</th>
                <th className="th w-40">积分</th>
              </tr>
            </thead>
            <tbody>
              {tab === 'drivers'
                ? (drivers.data ?? []).map((d) => (
                    <tr key={d.driverId} className="border-b border-zinc-100 last:border-0">
                      <td className="td">{d.position}</td>
                      <td className="td font-medium">
                        <Link to={`/drivers/${d.driverId}`} className="hover:text-f1-red">
                          {zhDriverName(d.driverId, d.name)}
                        </Link>
                      </td>
                      <td className="td text-zinc-500">{zhTeam(d.team)}</td>
                      <td className="td">{d.wins}</td>
                      <td className="td">
                        <div className="flex items-center gap-2">
                          <div className="h-2 flex-1 rounded bg-zinc-100">
                            <div
                              className="h-2 rounded bg-f1-red"
                              style={{ width: `${(d.points / maxPoints) * 100}%` }}
                            />
                          </div>
                          <span className="w-10 text-right font-medium">{d.points}</span>
                        </div>
                      </td>
                    </tr>
                  ))
                : (constructors.data ?? []).map((c) => (
                    <tr key={c.teamId} className="border-b border-zinc-100 last:border-0">
                      <td className="td">{c.position}</td>
                      <td className="td font-medium">
                        <Link to={`/teams/${c.teamId}`} className="hover:text-f1-red">
                          {zhTeam(c.name)}
                        </Link>
                      </td>
                      <td className="td">{c.wins}</td>
                      <td className="td">
                        <div className="flex items-center gap-2">
                          <div className="h-2 flex-1 rounded bg-zinc-100">
                            <div
                              className="h-2 rounded bg-f1-red"
                              style={{ width: `${(c.points / maxPoints) * 100}%` }}
                            />
                          </div>
                          <span className="w-10 text-right font-medium">{c.points}</span>
                        </div>
                      </td>
                    </tr>
                  ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
