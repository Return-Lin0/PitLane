import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { ErrorBox, Loading } from '../components/Feedback'
import { RaceCard } from '../components/RaceCard'
import { api } from '../lib/api'

export function Races() {
  const seasons = useQuery({ queryKey: ['seasons'], queryFn: api.seasons })
  const [selected, setSelected] = useState<number | null>(null)
  const year = selected ?? seasons.data?.[0]

  const races = useQuery({
    queryKey: ['races', year],
    queryFn: () => api.races(year as number),
    enabled: year !== undefined,
  })

  if (seasons.isLoading) return <Loading />
  if (seasons.error) return <ErrorBox error={seasons.error} onRetry={() => seasons.refetch()} />

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-semibold">赛历</h1>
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

      {races.isLoading && <Loading />}
      {races.error && <ErrorBox error={races.error} onRetry={() => races.refetch()} />}

      {races.data && races.data.length === 0 && (
        <div className="card text-sm text-muted">该赛季暂未导入赛历。</div>
      )}

      <div className="grid gap-3 sm:grid-cols-2">
        {(races.data ?? []).map((r) => (
          <RaceCard key={r.round} race={r} />
        ))}
      </div>
    </div>
  )
}
