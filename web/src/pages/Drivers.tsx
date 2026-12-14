import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Empty, ErrorBox, Loading } from '../components/Feedback'
import { Headshot } from '../components/Identity'
import { StarButton } from '../components/StarButton'
import { api } from '../lib/api'
import { useFollow } from '../lib/follow'
import { zhDriverName, zhNationality, zhTeam } from '../lib/format'

export function Drivers() {
  const seasons = useQuery({ queryKey: ['seasons'], queryFn: api.seasons })
  const [selected, setSelected] = useState<number | null>(null)
  const [onlyFollowed, setOnlyFollowed] = useState(false)
  const year = selected ?? seasons.data?.[0]
  const follow = useFollow('drivers')

  const drivers = useQuery({
    queryKey: ['drivers', year],
    queryFn: () => api.drivers(year as number),
    enabled: year !== undefined,
  })

  if (seasons.isLoading) return <Loading />
  if (seasons.error) return <ErrorBox error={seasons.error} onRetry={() => seasons.refetch()} />

  const list = drivers.data ?? []
  // 已关注置顶；Array.sort 稳定，未关注保持原顺序
  const sorted = [...list].sort(
    (a, b) => Number(follow.isFollowed(b.id)) - Number(follow.isFollowed(a.id)),
  )
  const visible = onlyFollowed ? list.filter((d) => follow.isFollowed(d.id)) : sorted

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-xl font-semibold">车手</h1>
        <div className="flex flex-wrap items-center gap-2">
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
      </div>

      {drivers.isLoading && <Loading />}
      {drivers.error && <ErrorBox error={drivers.error} onRetry={() => drivers.refetch()} />}
      {drivers.data && list.length === 0 && <Empty text="该赛季暂无车手数据" />}
      {drivers.data && list.length > 0 && visible.length === 0 && (
        <Empty text="还没有关注的车手，点击星标即可关注" />
      )}

      {visible.length > 0 && (
        <div className="card overflow-x-auto p-0">
          <table className="w-full whitespace-nowrap">
            <thead className="border-b border-line">
              <tr>
                <th className="th sticky left-0 z-20 bg-surface">名次</th>
                <th className="th">车手</th>
                <th className="th">号码</th>
                <th className="th">国籍</th>
                <th className="th">车队</th>
                <th className="th text-right">积分</th>
              </tr>
            </thead>
            <tbody>
              {visible.map((d) => (
                <tr key={d.id} className="border-b border-line last:border-0">
                  <td className="td sticky left-0 z-10 bg-surface">{d.position || '—'}</td>
                  <td className="td font-medium">
                    <div className="flex items-center gap-2">
                      <Headshot
                        id={d.id}
                        name={zhDriverName(d.id, `${d.firstName} ${d.lastName}`)}
                        size={32}
                      />
                      <StarButton
                        kind="drivers"
                        id={d.id}
                        label={zhDriverName(d.id, `${d.firstName} ${d.lastName}`)}
                      />
                      <Link to={`/drivers/${d.id}`} className="hover:text-f1-red">
                        {zhDriverName(d.id, `${d.firstName} ${d.lastName}`)}
                      </Link>
                    </div>
                  </td>
                  <td className="td">{d.number ?? '—'}</td>
                  <td className="td text-muted">{zhNationality(d.nationality)}</td>
                  <td className="td text-muted">
                    {d.teamId ? (
                      <Link to={`/teams/${d.teamId}`} className="hover:text-f1-red">
                        {zhTeam(d.team)}
                      </Link>
                    ) : (
                      zhTeam(d.team)
                    )}
                  </td>
                  <td className="td text-right">{d.points}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
