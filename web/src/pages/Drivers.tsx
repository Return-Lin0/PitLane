import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Empty, ErrorBox, Loading } from '../components/Feedback'
import { Headshot } from '../components/Identity'
import { api } from '../lib/api'
import { zhDriverName, zhNationality, zhTeam } from '../lib/format'

export function Drivers() {
  const seasons = useQuery({ queryKey: ['seasons'], queryFn: api.seasons })
  const [selected, setSelected] = useState<number | null>(null)
  const year = selected ?? seasons.data?.[0]

  const drivers = useQuery({
    queryKey: ['drivers', year],
    queryFn: () => api.drivers(year as number),
    enabled: year !== undefined,
  })

  if (seasons.isLoading) return <Loading />
  if (seasons.error) return <ErrorBox error={seasons.error} onRetry={() => seasons.refetch()} />

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-semibold">车手</h1>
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

      {drivers.isLoading && <Loading />}
      {drivers.error && <ErrorBox error={drivers.error} onRetry={() => drivers.refetch()} />}
      {drivers.data && drivers.data.length === 0 && <Empty text="该赛季暂无车手数据" />}

      {drivers.data && drivers.data.length > 0 && (
        <div className="card overflow-x-auto p-0">
          <table className="w-full">
            <thead className="border-b border-zinc-200">
              <tr>
                <th className="th">名次</th>
                <th className="th">车手</th>
                <th className="th">号码</th>
                <th className="th">国籍</th>
                <th className="th">车队</th>
                <th className="th text-right">积分</th>
              </tr>
            </thead>
            <tbody>
              {drivers.data.map((d) => (
                <tr key={d.id} className="border-b border-zinc-100 last:border-0">
                  <td className="td">{d.position || '—'}</td>
                  <td className="td font-medium">
                    <div className="flex items-center gap-2">
                      <Headshot id={d.id} name={zhDriverName(d.id, `${d.firstName} ${d.lastName}`)} size={32} />
                      <Link to={`/drivers/${d.id}`} className="hover:text-f1-red">
                        {zhDriverName(d.id, `${d.firstName} ${d.lastName}`)}
                      </Link>
                    </div>
                  </td>
                  <td className="td">{d.number ?? '—'}</td>
                  <td className="td text-zinc-500">{zhNationality(d.nationality)}</td>
                  <td className="td text-zinc-500">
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
