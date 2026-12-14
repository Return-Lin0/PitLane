import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Empty, ErrorBox, Loading } from '../components/Feedback'
import { StarButton } from '../components/StarButton'
import { api } from '../lib/api'
import { useFollow } from '../lib/follow'
import { zhDriverName, zhTeam } from '../lib/format'

type Tab = 'drivers' | 'constructors'

export function Standings() {
  const seasons = useQuery({ queryKey: ['seasons'], queryFn: api.seasons })
  const [tab, setTab] = useState<Tab>('drivers')
  const [selected, setSelected] = useState<number | null>(null)
  const [onlyFollowed, setOnlyFollowed] = useState(false)
  const year = selected ?? seasons.data?.[0]
  const driverFollow = useFollow('drivers')
  const teamFollow = useFollow('teams')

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
  const driverList = drivers.data ?? []
  const teamList = constructors.data ?? []
  const base = tab === 'drivers' ? driverList : teamList
  const maxPoints = Math.max(1, ...base.map((r) => r.points))

  // 已关注置顶（稳定排序保持原顺序）
  const driverVisible = onlyFollowed
    ? driverList.filter((d) => driverFollow.isFollowed(d.driverId))
    : [...driverList].sort(
        (a, b) =>
          Number(driverFollow.isFollowed(b.driverId)) - Number(driverFollow.isFollowed(a.driverId)),
      )
  const teamVisible = onlyFollowed
    ? teamList.filter((c) => teamFollow.isFollowed(c.teamId))
    : [...teamList].sort(
        (a, b) =>
          Number(teamFollow.isFollowed(b.teamId)) - Number(teamFollow.isFollowed(a.teamId)),
      )
  const visibleCount = tab === 'drivers' ? driverVisible.length : teamVisible.length

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-xl font-semibold">积分榜</h1>
        <select
          className="min-h-11 rounded-lg border border-line bg-surface px-3 py-1.5 text-sm text-ink"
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

      <div className="flex flex-wrap items-center gap-2">
        <div className="flex gap-1">
          {[
            { key: 'drivers' as const, label: '车手' },
            { key: 'constructors' as const, label: '车队' },
          ].map((t) => (
            <button
              key={t.key}
              onClick={() => setTab(t.key)}
              className={`min-h-11 rounded-lg px-4 py-1.5 text-sm ${
                tab === t.key ? 'bg-white/10 text-ink' : 'border border-line bg-surface'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
        <button
          type="button"
          aria-pressed={onlyFollowed}
          onClick={() => setOnlyFollowed((v) => !v)}
          className={`min-h-11 rounded-lg px-3 py-1.5 text-sm transition-colors ${
            onlyFollowed
              ? 'bg-white/10 text-ink'
              : 'border border-line bg-surface text-muted hover:text-ink'
          }`}
        >
          仅看关注
        </button>
      </div>

      {rows.isLoading && <Loading />}
      {rows.error && <ErrorBox error={rows.error} onRetry={() => rows.refetch()} />}
      {rows.data && base.length === 0 && <Empty text="该赛季暂无积分数据" />}
      {rows.data && base.length > 0 && visibleCount === 0 && (
        <Empty
          text={
            tab === 'drivers'
              ? '还没有关注的车手，点击星标即可关注'
              : '还没有关注的车队，点击星标即可关注'
          }
        />
      )}

      {visibleCount > 0 && (
        <div className="card overflow-x-auto p-0">
          <table className="w-full whitespace-nowrap">
            <thead className="border-b border-line">
              <tr>
                <th className="th sticky left-0 z-20 bg-surface">名次</th>
                <th className="th">{tab === 'drivers' ? '车手' : '车队'}</th>
                {tab === 'drivers' && <th className="th">车队</th>}
                <th className="th">胜场</th>
                <th className="th w-40">积分</th>
              </tr>
            </thead>
            <tbody>
              {tab === 'drivers'
                ? driverVisible.map((d) => (
                    <tr key={d.driverId} className="border-b border-line last:border-0">
                      <td className="td sticky left-0 z-10 bg-surface">{d.position}</td>
                      <td className="td font-medium">
                        <div className="flex items-center gap-1">
                          <StarButton
                            kind="drivers"
                            id={d.driverId}
                            label={zhDriverName(d.driverId, d.name)}
                          />
                          <Link to={`/drivers/${d.driverId}`} className="hover:text-f1-red">
                            {zhDriverName(d.driverId, d.name)}
                          </Link>
                        </div>
                      </td>
                      <td className="td text-muted">{zhTeam(d.team)}</td>
                      <td className="td">{d.wins}</td>
                      <td className="td">
                        <div className="flex items-center gap-2">
                          <div className="h-2 flex-1 rounded bg-white/10">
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
                : teamVisible.map((c) => (
                    <tr key={c.teamId} className="border-b border-line last:border-0">
                      <td className="td sticky left-0 z-10 bg-surface">{c.position}</td>
                      <td className="td font-medium">
                        <div className="flex items-center gap-1">
                          <StarButton
                            kind="teams"
                            id={c.teamId}
                            label={zhTeam(c.name)}
                          />
                          <Link to={`/teams/${c.teamId}`} className="hover:text-f1-red">
                            {zhTeam(c.name)}
                          </Link>
                        </div>
                      </td>
                      <td className="td">{c.wins}</td>
                      <td className="td">
                        <div className="flex items-center gap-2">
                          <div className="h-2 flex-1 rounded bg-white/10">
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
