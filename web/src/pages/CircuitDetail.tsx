import { useMemo } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { ErrorBox, Loading, NotFound } from '../components/Feedback'
import { TrackMap2D } from '../components/home/TrackMap2D'
import type { TrackMode } from '../components/home/TrackMap2D'
import { api } from '../lib/api'
import {
  formatLocal,
  formatLocalDay,
  zhCircuit,
  zhCountry,
  zhDriverName,
  zhRaceName,
  zhTeam,
  zoneAbbr,
} from '../lib/format'
import { FALLBACK_PATH, LAPS_BY_CIRCUIT, LENGTH_KM_BY_CIRCUIT, trackLayout } from '../lib/trackLayouts'

const MODES: { key: TrackMode; label: string }[] = [
  { key: 'sector', label: 'SECTOR' },
  { key: 'drs', label: 'DRS' },
  { key: 'clean', label: '纯净' },
]

const STATUS_LABEL: Record<string, string> = {
  finished: '已结束',
  live: '进行中',
  upcoming: '待开赛',
}

export function CircuitDetail() {
  const { id } = useParams()
  const [params, setParams] = useSearchParams()
  const modeParam = params.get('mode')
  const mode: TrackMode = modeParam === 'drs' || modeParam === 'clean' ? modeParam : 'sector'

  const seasons = useQuery({ queryKey: ['seasons'], queryFn: api.seasons })
  const year = seasons.data?.[0]

  const races = useQuery({
    queryKey: ['races', year],
    queryFn: () => api.races(year as number),
    enabled: typeof year === 'number',
  })

  const history = useQuery({
    queryKey: ['circuit-history', id],
    queryFn: () => api.circuitHistory(id as string),
    enabled: Boolean(id),
  })

  const race = useMemo(
    () => (races.data ?? []).find((r) => r.circuit.id === id) ?? null,
    [races.data, id],
  )

  if (seasons.isLoading || races.isLoading) return <Loading />
  if (seasons.error) return <ErrorBox error={seasons.error} onRetry={() => seasons.refetch()} />
  if (races.error) return <ErrorBox error={races.error} onRetry={() => races.refetch()} />
  if (!race) return <NotFound />

  const circuit = race.circuit
  const layout = trackLayout(circuit.id)
  const length = LENGTH_KM_BY_CIRCUIT[circuit.id] ?? circuit.lengthKm
  const laps = LAPS_BY_CIRCUIT[circuit.id]
  const corners = circuit.corners

  // 只有当前赛季（已入库 races）的分站能链到详情，旧年份不做坏链。
  const canLink = (season: number) => season === year
  const entries = history.data ?? []

  const selectMode = (next: TrackMode) => {
    const copy = new URLSearchParams(params)
    if (next === 'sector') copy.delete('mode')
    else copy.set('mode', next)
    setParams(copy, { replace: true })
  }

  return (
    <div className="space-y-10">
      <header>
        <p className="kicker">
          Circuit · {year} 赛季 · Round {race.round} / {race.status === 'upcoming' ? '待开赛' : ''}
        </p>
        <h1 className="mt-3 text-4xl font-semibold tracking-tight sm:text-5xl">{zhCircuit(circuit.name)}</h1>
        <p className="mt-2 text-sm text-muted">
          {circuit.name} · {circuit.locality}, {zhCountry(circuit.country)}
        </p>
        <div className="mt-6 flex flex-wrap gap-x-10 gap-y-3 border-t border-line pt-4 text-[11px] uppercase tracking-[0.18em] text-muted">
          <span>
            长度 <b className="font-medium text-ink">{length ? `${length} KM` : '—'}</b>
          </span>
          <span>
            圈数 <b className="font-medium text-ink">{laps ?? '—'}</b>
          </span>
          <span>
            弯道 <b className="font-medium text-ink">{corners ?? '—'}</b>
          </span>
          <span>
            时区 <b className="font-medium text-ink">{zoneAbbr(circuit.timezone) || '—'}</b>
          </span>
          <span>
            分站 <b className="font-medium text-ink">{formatLocalDay(race.date)}</b>
          </span>
        </div>
      </header>

      <div className="grid gap-10 lg:grid-cols-12 lg:items-start">
        <div className="lg:col-span-8">
          <div className="mb-3 flex items-center justify-end gap-5">
            {MODES.map((m) => {
              const active = mode === m.key
              return (
                <button
                  key={m.key}
                  type="button"
                  onClick={() => selectMode(m.key)}
                  className={`border-b pb-1 text-[10px] uppercase tracking-[0.2em] transition-colors ${
                    active ? 'border-f1-red text-ink' : 'border-transparent text-muted hover:text-ink'
                  }`}
                >
                  {m.label}
                </button>
              )
            })}
          </div>
          <div className="aspect-square w-full max-w-[640px]">
            <TrackMap2D
              path={layout?.path ?? FALLBACK_PATH}
              startAt={layout?.startAt}
              mode={mode}
              circuitId={circuit.id}
              className="h-full w-full"
            />
          </div>
        </div>

        <aside className="space-y-8 lg:col-span-4">
          <section className="border-t border-line pt-4">
            <h2 className="kicker">2026 分站</h2>
            <div className="mt-3 flex items-baseline justify-between">
              <p className="text-sm text-ink">{zhCircuit(circuit.name)}</p>
              <span
                className={`text-[11px] tracking-[0.14em] ${
                  race.status === 'live' ? 'text-emerald-400' : race.status === 'finished' ? 'text-f1-red' : 'text-muted'
                }`}
              >
                {STATUS_LABEL[race.status] ?? race.status}
              </span>
            </div>
            <p className="mt-1 text-xs text-muted">
              {formatLocal(race.date)} {zoneAbbr(circuit.timezone)}
            </p>
            <div className="mt-4 flex flex-col gap-2 text-sm">
              <Link to={`/races/${race.season}/${race.round}`} className="text-ink hover:text-white">
                分站详情 →
              </Link>
              <Link
                to={`/results?year=${race.season}&round=${race.round}&session=race`}
                className="text-ink hover:text-white"
              >
                正赛成绩 →
              </Link>
            </div>
          </section>

          <section className="border-t border-line pt-4">
            <h2 className="kicker">历届冠军</h2>
            {history.isLoading ? (
              <p className="mt-3 text-xs text-muted">加载中…</p>
            ) : history.error ? (
              <p className="mt-3 text-xs text-muted">历史数据加载失败，可刷新重试。</p>
            ) : entries.length === 0 ? (
              <p className="mt-3 text-xs leading-6 text-muted">暂无历史数据（2000 年起接入中）。</p>
            ) : (
              <ul className="mt-3 space-y-2">
                {entries.slice(0, 3).map((e) => (
                  <li key={`${e.season}-${e.round}`} className="flex items-baseline justify-between gap-3 text-sm">
                    <span className="tabular-nums text-muted">{e.season}</span>
                    <span className="truncate text-right text-ink">
                      {zhDriverName(e.winnerDriverId ?? '', e.winnerName)}
                    </span>
                  </li>
                ))}
                <li className="pt-2 text-[11px] text-muted">完整记录见下方 ↓</li>
              </ul>
            )}
          </section>

          <Link to="/circuits" className="inline-flex text-xs text-muted hover:text-ink">
            ← 返回赛道列表
          </Link>
        </aside>
      </div>

      <section className="border-t border-line pt-6">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="kicker">历届分站冠军</h2>
          <span className="text-[11px] text-muted">
            2000 年起 · 共 {entries.length} 届
          </span>
        </div>

        {history.isLoading && <p className="mt-6 text-sm text-muted">加载中…</p>}
        {history.error && (
          <div className="mt-4">
            <ErrorBox error={history.error} onRetry={() => history.refetch()} />
          </div>
        )}
        {!history.isLoading && !history.error && entries.length === 0 && (
          <p className="mt-6 text-sm text-muted">暂无历史数据（2000 年起接入中）。</p>
        )}

        {entries.length > 0 && (
          <>
            {/* 桌面：6 列表格 */}
            <div className="mt-4 hidden md:block">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-line text-left text-[10px] uppercase tracking-[0.18em] text-muted">
                    <th className="py-3 pr-4 font-medium">赛季</th>
                    <th className="py-3 pr-4 font-medium">分站</th>
                    <th className="py-3 pr-4 font-medium">冠军</th>
                    <th className="py-3 pr-4 font-medium">车队</th>
                    <th className="py-3 pr-4 font-medium">杆位</th>
                    <th className="py-3 font-medium">最快圈</th>
                  </tr>
                </thead>
                <tbody>
                  {entries.map((e) => {
                    const cn = zhDriverName(e.winnerDriverId ?? '', e.winnerName)
                    const linked = canLink(e.season)
                    return (
                      <tr key={`${e.season}-${e.round}`} className="border-b border-line/60 last:border-0">
                        <td className="py-2.5 pr-4 tabular-nums text-muted">{e.season}</td>
                        <td className="py-2.5 pr-4">
                          {linked ? (
                            <Link
                              to={`/races/${e.season}/${e.round}`}
                              className="text-ink hover:text-white"
                            >
                              {zhRaceName(e.name)}
                            </Link>
                          ) : (
                            <span className="text-ink">{zhRaceName(e.name)}</span>
                          )}
                        </td>
                        <td className="py-2.5 pr-4">
                          <span className="text-ink">{cn}</span>
                          {cn !== e.winnerName && (
                            <span className="ml-2 text-[11px] text-muted">{e.winnerName}</span>
                          )}
                        </td>
                        <td className="py-2.5 pr-4 text-muted">{zhTeam(e.winnerTeam)}</td>
                        <td className="py-2.5 pr-4 text-muted">{e.poleName || '—'}</td>
                        <td className="py-2.5 text-muted">{e.fastestLapName || '—'}</td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>

            {/* 窄屏：卡片堆叠 */}
            <div className="mt-4 space-y-4 md:hidden">
              {entries.map((e) => {
                const cn = zhDriverName(e.winnerDriverId ?? '', e.winnerName)
                const linked = canLink(e.season)
                return (
                  <div key={`${e.season}-${e.round}`} className="border-t border-line pt-3">
                    <div className="flex items-baseline justify-between gap-3">
                      <span className="tabular-nums text-xs text-muted">{e.season}</span>
                      {linked ? (
                        <Link to={`/races/${e.season}/${e.round}`} className="text-sm text-ink">
                          {zhRaceName(e.name)}
                        </Link>
                      ) : (
                        <span className="text-sm text-ink">{zhRaceName(e.name)}</span>
                      )}
                    </div>
                    <p className="mt-2 text-sm text-ink">{cn}</p>
                    <p className="mt-1 text-[11px] text-muted">
                      {zhTeam(e.winnerTeam)} · 杆位 {e.poleName || '—'} · 最快圈 {e.fastestLapName || '—'}
                    </p>
                  </div>
                )
              })}
            </div>
          </>
        )}
      </section>
    </div>
  )
}

export default CircuitDetail
