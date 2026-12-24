import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { CalendarExport } from '../components/CalendarExport'
import { ErrorBox, Loading } from '../components/Feedback'
import { RaceCalendar } from '../components/RaceCalendar'
import { RaceCard } from '../components/RaceCard'
import { api } from '../lib/api'
import { useStaggerEntrance } from '../lib/motion'

export function Races() {
  const seasons = useQuery({ queryKey: ['seasons'], queryFn: api.seasons })
  const [selected, setSelected] = useState<number | null>(null)
  const [view, setView] = useState<'list' | 'calendar'>('list')
  const year = selected ?? seasons.data?.[0]

  const races = useQuery({
    queryKey: ['races', year],
    queryFn: () => api.races(year as number),
    enabled: year !== undefined,
  })
  const gridRef = useStaggerEntrance<HTMLDivElement>(
    races.data && races.data.length > 0 ? 'ready' : 'empty',
    { max: 12 },
  )

  if (seasons.isLoading) return <Loading />
  if (seasons.error) return <ErrorBox error={seasons.error} onRetry={() => seasons.refetch()} />

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="kicker">SEASON · 赛季</div>
          <h1 className="page-title mt-2">赛历</h1>
          <p className="sub mt-2">
            {year ? `${year} 赛季` : '—'}
            {races.data ? ` · 共 ${races.data.length} 站` : ''}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {year !== undefined && <CalendarExport season={year} races={races.data ?? []} />}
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

      <div className="tabs mt-5" role="group" aria-label="赛历视图">
        <button
          type="button"
          className={`tab ${view === 'list' ? 'active' : ''}`}
          aria-pressed={view === 'list'}
          onClick={() => setView('list')}
        >
          列表
        </button>
        <button
          type="button"
          className={`tab ${view === 'calendar' ? 'active' : ''}`}
          aria-pressed={view === 'calendar'}
          onClick={() => setView('calendar')}
        >
          日历
        </button>
      </div>

      <div className="mt-8">
        {races.isLoading && <Loading />}
        {races.error && <ErrorBox error={races.error} onRetry={() => races.refetch()} />}

        {races.data && races.data.length === 0 && (
          <div className="empty">该赛季暂未导入赛历。</div>
        )}

        {races.data && races.data.length > 0 && (
          view === 'list' ? (
            <div ref={gridRef} className="grid gap-3 sm:grid-cols-2">
              {(races.data ?? []).map((r) => (
                <RaceCard key={r.round} race={r} />
              ))}
            </div>
          ) : (
            <RaceCalendar races={races.data} year={year ?? races.data[0].season} />
          )
        )}
      </div>
    </div>
  )
}
