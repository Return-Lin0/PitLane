import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Empty, ErrorBox, Loading } from '../components/Feedback'
import { Headshot } from '../components/Identity'
import { StarButton } from '../components/StarButton'
import { api } from '../lib/api'
import { useFollow } from '../lib/follow'
import { zhDriverName, zhNationality, zhTeam } from '../lib/format'
import { useFlipList } from '../lib/motion'

export function Drivers() {
  const seasons = useQuery({ queryKey: ['seasons'], queryFn: api.seasons })
  const [selected, setSelected] = useState<number | null>(null)
  const [onlyFollowed, setOnlyFollowed] = useState(false)
  const year = selected ?? seasons.data?.[0]
  const follow = useFollow('drivers')
  const orderKey = `${year ?? 'none'}:${onlyFollowed}:${[...follow.ids].join(',')}`
  const tableRef = useFlipList<HTMLTableElement>(orderKey)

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
    <div>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="kicker">DRIVERS · 车手</div>
          <h1 className="page-title mt-2">车手</h1>
          <p className="sub mt-2">{year ? `${year} 赛季 · ${list.length} 位车手` : '—'}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            aria-pressed={onlyFollowed}
            onClick={() => setOnlyFollowed((v) => !v)}
            className={`chip ${onlyFollowed ? 'on' : ''}`}
          >
            仅看关注
          </button>
          <select
            className="select"
            aria-label="选择赛季"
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

      <div className="mt-5 space-y-4">
        {drivers.isLoading && <Loading />}
        {drivers.error && <ErrorBox error={drivers.error} onRetry={() => drivers.refetch()} />}
        {drivers.data && list.length === 0 && <Empty text="该赛季暂无车手数据" />}
        {drivers.data && list.length > 0 && visible.length === 0 && (
          <Empty text="还没有关注的车手，点击星标即可关注" />
        )}

        {visible.length > 0 && (
          <div className="table-wrap">
            <table ref={tableRef} className="tbl min-w-[560px]">
              <thead>
                <tr>
                  <th className="th sticky left-0 z-20 bg-surface">名次</th>
                  <th className="th">车手</th>
                  <th className="th text-right">号码</th>
                  <th className="th">国籍</th>
                  <th className="th">车队</th>
                  <th className="th text-right">积分</th>
                </tr>
              </thead>
              <tbody>
                {visible.map((d) => (
                  <tr key={d.id} data-flip-id={d.id}>
                    <td className="td sticky left-0 z-10 bg-surface font-mono text-muted">
                      {d.position || '—'}
                    </td>
                    <td className="td font-medium">
                      <div className="flex items-center gap-2">
                        <Headshot
                          id={d.id}
                          name={zhDriverName(d.id, `${d.firstName} ${d.lastName}`)}
                          size={28}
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
                    <td className="td text-right font-mono">{d.number ?? '—'}</td>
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
                    <td className="td text-right font-mono font-medium">{d.points}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  )
}
