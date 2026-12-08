import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Empty, ErrorBox, Loading } from '../components/Feedback'
import { TeamBadge } from '../components/Identity'
import { api } from '../lib/api'
import { zhNationality, zhTeam } from '../lib/format'

export function Teams() {
  const seasons = useQuery({ queryKey: ['seasons'], queryFn: api.seasons })
  const [selected, setSelected] = useState<number | null>(null)
  const year = selected ?? seasons.data?.[0]

  const teams = useQuery({
    queryKey: ['constructors', year],
    queryFn: () => api.constructors(year as number),
    enabled: year !== undefined,
  })

  if (seasons.isLoading) return <Loading />
  if (seasons.error) return <ErrorBox error={seasons.error} onRetry={() => seasons.refetch()} />

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-semibold">车队</h1>
        <select
          className="rounded-lg border border-line bg-surface px-3 py-1.5 text-sm text-ink"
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

      {teams.isLoading && <Loading />}
      {teams.error && <ErrorBox error={teams.error} onRetry={() => teams.refetch()} />}
      {teams.data && teams.data.length === 0 && <Empty text="该赛季暂无车队数据" />}

      <div className="grid gap-3 sm:grid-cols-2">
        {(teams.data ?? []).map((t) => (
          <Link
            key={t.id}
            to={`/teams/${t.id}`}
            className="card flex items-center justify-between transition hover:border-f1-red/60"
          >
            <div className="flex items-center gap-3">
              <TeamBadge id={t.id} name={zhTeam(t.name)} size={40} />
              <div>
                <div className="font-medium">{zhTeam(t.name)}</div>
                <div className="text-sm text-muted">{zhNationality(t.nationality)}</div>
              </div>
            </div>
            <div className="text-right text-sm">
              <div className="font-medium">{t.points} 分</div>
              {t.position > 0 && <div className="text-muted">第 {t.position} 名</div>}
            </div>
          </Link>
        ))}
      </div>
    </div>
  )
}
