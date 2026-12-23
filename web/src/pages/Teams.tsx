import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Empty, ErrorBox, Loading } from '../components/Feedback'
import { TeamBadge } from '../components/Identity'
import { StarButton } from '../components/StarButton'
import { api } from '../lib/api'
import { useFollow } from '../lib/follow'
import { zhNationality, zhTeam } from '../lib/format'
import { useFlipList, useStaggerEntrance } from '../lib/motion'

export function Teams() {
  const seasons = useQuery({ queryKey: ['seasons'], queryFn: api.seasons })
  const [selected, setSelected] = useState<number | null>(null)
  const [onlyFollowed, setOnlyFollowed] = useState(false)
  const year = selected ?? seasons.data?.[0]
  const follow = useFollow('teams')
  const orderKey = `${year ?? 'none'}:${onlyFollowed}:${[...follow.ids].join(',')}`
  const flipRef = useFlipList<HTMLDivElement>(orderKey)

  const teams = useQuery({
    queryKey: ['constructors', year],
    queryFn: () => api.constructors(year as number),
    enabled: year !== undefined,
  })
  const gridRef = useStaggerEntrance<HTMLDivElement>((teams.data?.length ?? 0) > 0 ? 'ready' : 'empty', {
    max: 12,
  })

  if (seasons.isLoading) return <Loading />
  if (seasons.error) return <ErrorBox error={seasons.error} onRetry={() => seasons.refetch()} />

  const list = teams.data ?? []
  const sorted = [...list].sort(
    (a, b) => Number(follow.isFollowed(b.id)) - Number(follow.isFollowed(a.id)),
  )
  const visible = onlyFollowed ? list.filter((t) => follow.isFollowed(t.id)) : sorted

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="kicker">TEAMS · 车队</div>
          <h1 className="page-title mt-2">车队</h1>
          <p className="sub mt-2">{year ? `${year} 赛季 · ${list.length} 支车队` : '—'}</p>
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
        {teams.isLoading && <Loading />}
        {teams.error && <ErrorBox error={teams.error} onRetry={() => teams.refetch()} />}
        {teams.data && list.length === 0 && <Empty text="该赛季暂无车队数据" />}
        {teams.data && list.length > 0 && visible.length === 0 && (
          <Empty text="还没有关注的车队，点击星标即可关注" />
        )}

        {visible.length > 0 && (
          <div ref={flipRef}>
          <div ref={gridRef} className="grid gap-3 sm:grid-cols-2">
            {visible.map((t) => (
              <div
                key={t.id}
                data-flip-id={t.id}
                className="panel flex items-center gap-2 px-4 py-3 transition-colors hover:border-white/25"
              >
                <Link
                  to={`/teams/${t.id}`}
                  className="flex min-w-0 flex-1 items-center justify-between gap-3"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <TeamBadge id={t.id} name={zhTeam(t.name)} size={40} />
                    <div className="min-w-0">
                      <div className="truncate font-medium">{zhTeam(t.name)}</div>
                      <div className="text-[12px] text-muted">{zhNationality(t.nationality)}</div>
                    </div>
                  </div>
                  <div className="shrink-0 text-right">
                    <div className="font-mono font-semibold">{t.points} 分</div>
                    {t.position > 0 && (
                      <div className="text-[11px] text-muted">第 {t.position} 名</div>
                    )}
                  </div>
                </Link>
                <StarButton kind="teams" id={t.id} label={zhTeam(t.name)} />
              </div>
            ))}
          </div>
          </div>
        )}
      </div>
    </div>
  )
}
