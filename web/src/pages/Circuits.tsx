import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { ErrorBox, Loading } from '../components/Feedback'
import { TrackMap2D } from '../components/home/TrackMap2D'
import { api } from '../lib/api'
import { formatLocalDay, zhCircuit, zhCountry } from '../lib/format'
import { FALLBACK_PATH, LAPS_BY_CIRCUIT, LENGTH_KM_BY_CIRCUIT, trackLayout } from '../lib/trackLayouts'
import { useStaggerEntrance } from '../lib/motion'

const STATUS_LABEL: Record<string, string> = {
  finished: '已结束',
  live: '进行中',
  upcoming: '待开赛',
}

export function Circuits() {
  const seasons = useQuery({ queryKey: ['seasons'], queryFn: api.seasons })
  const year = seasons.data?.[0]

  const races = useQuery({
    queryKey: ['races', year],
    queryFn: () => api.races(year as number),
    enabled: typeof year === 'number',
  })

  /** 按赛道去重，保留该站第一场 */
  const circuits = useMemo(() => {
    const seen = new Set<string>()
    return (races.data ?? []).filter((r) => {
      if (seen.has(r.circuit.id)) return false
      seen.add(r.circuit.id)
      return true
    })
  }, [races.data])
  const gridRef = useStaggerEntrance<HTMLDivElement>(circuits.length > 0 ? 'ready' : 'empty', {
    max: 12,
  })

  if (seasons.isLoading) return <Loading />
  if (seasons.error) return <ErrorBox error={seasons.error} onRetry={() => seasons.refetch()} />

  return (
    <div>
      <div className="kicker">CIRCUITS · 赛道</div>
      <div className="mt-2 flex flex-wrap items-baseline justify-between gap-3">
        <h1 className="page-title">赛道</h1>
        <p className="sub">
          {year ?? '—'} 赛季 · {circuits.length} 条赛道
        </p>
      </div>
      <p className="sub mt-3 max-w-2xl">
        中文车迷的赛道档案：轮廓、长度、圈数与分站入口。
      </p>

      <div className="mt-6 space-y-4">
        {races.isLoading && <Loading />}
        {races.error && <ErrorBox error={races.error} onRetry={() => races.refetch()} />}
        {races.data && circuits.length === 0 && (
          <p className="border-t border-line pt-6 text-sm text-muted">该赛季暂未导入赛历。</p>
        )}

        <div ref={gridRef} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {circuits.map((race) => {
            const id = race.circuit.id
            const layout = trackLayout(id)
            const length = LENGTH_KM_BY_CIRCUIT[id]
            const laps = LAPS_BY_CIRCUIT[id]
            return (
              <Link
                key={id}
                to={`/circuits/${id}`}
                className="panel group block p-5 transition-colors hover:border-white/25"
              >
                <div className="flex items-baseline justify-between gap-3">
                  <span className="kicker">
                    ROUND {race.round} · {formatLocalDay(race.date)}
                  </span>
                  <span
                    className={`text-[10px] tracking-[0.14em] ${
                      race.status === 'live'
                        ? 'text-emerald-400'
                        : race.status === 'finished'
                          ? 'text-f1-red'
                          : 'text-muted'
                    }`}
                  >
                    {STATUS_LABEL[race.status] ?? race.status}
                  </span>
                </div>

                <h2 className="mt-2 text-lg font-semibold tracking-tight group-hover:text-white">
                  {zhCircuit(race.circuit.name)}
                </h2>
                <p className="mt-1 text-xs text-muted">
                  {race.circuit.locality} · {zhCountry(race.circuit.country)}
                </p>

                <div className="mt-4 aspect-[16/10] w-full">
                  <TrackMap2D
                    path={layout?.path ?? FALLBACK_PATH}
                    startAt={layout?.startAt}
                    mode="clean"
                    circuitId={id}
                    className="h-full w-full"
                  />
                </div>

                <div className="mt-3 flex flex-wrap gap-x-6 gap-y-1 text-[11px] uppercase tracking-[0.16em] text-muted">
                  <span>
                    长度 <b className="font-mono font-medium text-ink">{length ? `${length} KM` : '—'}</b>
                  </span>
                  <span>
                    圈数 <b className="font-mono font-medium text-ink">{laps ?? '—'}</b>
                  </span>
                  <span className="ml-auto text-ink/70 transition group-hover:text-ink">详情 →</span>
                </div>
              </Link>
            )
          })}
        </div>
      </div>
    </div>
  )
}

export default Circuits
