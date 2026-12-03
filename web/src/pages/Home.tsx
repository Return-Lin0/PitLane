import { useEffect, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { ErrorBox, Loading } from '../components/Feedback'
import TrackMap3D from '../components/home/TrackMap3D'
import { api } from '../lib/api'
import { zoneAbbr, zhCircuit, zhCountry, zhDriverName, zhRaceName, zhTeam } from '../lib/format'
import { pickNearestRace } from '../lib/nearest'
import { LAPS_BY_CIRCUIT, LENGTH_KM_BY_CIRCUIT } from '../lib/trackLayouts'
import { SESSION_LABEL } from '../lib/types'

export { pickNearestRace } from '../lib/nearest'

function useNow(intervalMs = 1000) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), intervalMs)
    return () => window.clearInterval(id)
  }, [intervalMs])
  return now
}

function formatCountdown(ms: number) {
  const total = Math.max(0, Math.floor(ms / 1000))
  const days = Math.floor(total / 86400)
  const hh = String(Math.floor((total % 86400) / 3600)).padStart(2, '0')
  const mm = String(Math.floor((total % 3600) / 60)).padStart(2, '0')
  const ss = String(total % 60).padStart(2, '0')
  return { days, clock: `${hh}:${mm}:${ss}` }
}

export function Home() {
  const now = useNow()
  // hero 用 100vw 全宽，抵消 Layout 的 max-w 容器；锁住 body 横向滚动避免出现横向滚动条
  useEffect(() => {
    const previous = document.body.style.overflowX
    document.body.style.overflowX = 'hidden'
    return () => {
      document.body.style.overflowX = previous
    }
  }, [])
  const seasons = useQuery({ queryKey: ['seasons'], queryFn: api.seasons })
  const year = seasons.data?.[0]

  const races = useQuery({
    queryKey: ['races', year],
    queryFn: () => api.races(year as number),
    enabled: year !== undefined,
  })

  const standings = useQuery({
    queryKey: ['driverStandings', year],
    queryFn: () => api.driverStandings(year as number),
    enabled: year !== undefined,
  })

  const list = races.data ?? []
  const last = [...list].reverse().find((r) => r.status === 'finished')

  const lastRace = useQuery({
    queryKey: ['race', last?.season, last?.round],
    queryFn: () => api.race(last!.season, last!.round),
    enabled: last !== undefined,
  })

  if (seasons.isLoading || races.isLoading) return <Loading />
  if (seasons.error) return <ErrorBox error={seasons.error} onRetry={() => seasons.refetch()} />
  if (races.error) return <ErrorBox error={races.error} onRetry={() => races.refetch()} />

  const nearest = pickNearestRace(list, now)
  const race = nearest?.race
  const nearestSession = race?.sessions?.find((s) => new Date(s.startsAt).getTime() === nearest?.at)
  const upcoming = Boolean(race && nearest && nearest.at > now)
  const live = race?.status === 'live'
  const finishedDays = nearest ? Math.floor(nearest.diffMs / 86400000) : 0
  const countdown = nearest && upcoming ? formatCountdown(nearest.at - now) : null
  const statusLabel = live
    ? 'LIVE'
    : upcoming
      ? `距 ${SESSION_LABEL[nearestSession?.kind ?? 'race']}`
      : finishedDays >= 1
        ? `已结束 ${finishedDays} 天`
        : '刚刚结束'
  const laps = race ? LAPS_BY_CIRCUIT[race.circuit.id] : undefined
  const lengthKm = race ? LENGTH_KM_BY_CIRCUIT[race.circuit.id] : undefined
  const startIndex = race ? list.findIndex((r) => r.round === race.round) : -1
  const raceStrip = startIndex >= 0 ? list.slice(startIndex) : list
  const podium = lastRace.data?.podium ?? []

  return (
    <div className="relative ml-[calc(50%-50vw)] w-screen overflow-x-clip bg-[#08080b] text-zinc-100">
      <section className="flex min-h-[100dvh] flex-col justify-between px-5 pb-6 pt-10 sm:px-10 lg:px-16">
        <div className="grid gap-10 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)] lg:items-center">
          <div className="pt-4 lg:pt-10">
            <p className="text-[11px] font-medium uppercase tracking-[0.25em] text-zinc-500">Nearest Race</p>
            {race ? (
              <>
                <p className="mt-3 text-[11px] uppercase tracking-[0.25em] text-zinc-500">
                  Round {race.round} · {race.season} 赛季
                </p>
                <h1 className="mt-2 text-[clamp(32px,4.6vw,68px)] font-extrabold leading-[0.98] tracking-[-0.02em]">
                  {race.name}
                </h1>
                <div className="mt-10 flex flex-wrap items-end gap-8">
                  <div>
                    <p className="text-[11px] uppercase tracking-[0.25em] text-zinc-500">{statusLabel}</p>
                    <p className="mt-2 font-mono text-4xl font-semibold tabular-nums sm:text-5xl">
                      {live ? (
                        <span className="text-f1-red">LIVE</span>
                      ) : countdown ? (
                        <>
                          {countdown.days > 0 && <span className="mr-3 text-2xl sm:text-3xl">{countdown.days} 天</span>}
                          {countdown.clock}
                        </>
                      ) : (
                        <span className="text-2xl text-zinc-500">—</span>
                      )}
                    </p>
                  </div>
                  <Link
                    to={`/races/${race.season}/${race.round}`}
                    className="mb-1 inline-flex items-center gap-2 rounded-full border border-white/15 px-5 py-2 text-sm text-zinc-200 transition-colors hover:border-f1-red hover:text-white"
                  >
                    查看分站详情 →
                  </Link>
                </div>
              </>
            ) : (
              <p className="mt-6 text-sm text-zinc-400">本赛季暂无分站数据。</p>
            )}
          </div>
          <div className="flex flex-col">
            <div className="relative h-[46vh] min-h-[280px] w-full lg:h-[62vh]">
              {race && <TrackMap3D circuitId={race.circuit.id} />}
            </div>
            {race && (
              <div className="mt-5 flex flex-wrap items-baseline gap-x-4 gap-y-1">
                <p className="text-xl font-bold tracking-tight text-zinc-100">{zhRaceName(race.name)}</p>
                <p className="text-xs text-zinc-500">
                  {zhCircuit(race.circuit.name)} · {race.circuit.locality}, {zhCountry(race.circuit.country)}
                </p>
              </div>
            )}
          </div>
        </div>
        {race && (
          <div className="mt-10 flex flex-wrap gap-x-8 gap-y-2 border-t border-white/10 pt-4 text-[11px] uppercase tracking-[0.2em] text-zinc-500">
            <span>LENGTH {lengthKm?.toFixed(3) ?? '—'} KM</span>
            <span>CORNERS {race.circuit.corners ?? '—'}</span>
            <span>LAPS {laps ?? '—'}</span>
            <span>{zoneAbbr(race.circuit.timezone)}</span>
          </div>
        )}
      </section>

      <div className="space-y-12 px-5 pb-16 pt-12 sm:px-10 lg:px-16">
        {last && (
          <section id="recent">
            <div className="flex items-end justify-between gap-4">
              <h2 className="text-sm font-semibold uppercase tracking-[0.2em] text-zinc-400">最近赛果</h2>
              <Link
                to={`/results?year=${last.season}&round=${last.round}`}
                className="text-xs uppercase tracking-[0.2em] text-f1-red hover:text-white"
              >
                完整成绩 →
              </Link>
            </div>
            <div className="mt-4 text-base font-medium">{zhRaceName(last.name)}</div>
            <ol className="mt-2 divide-y divide-white/5">
              {podium.map((p) => (
                <li key={p.position} className="flex items-center gap-4 py-3 text-sm">
                  <span className="w-8 text-lg font-bold tabular-nums text-zinc-600">P{p.position}</span>
                  <span className="font-medium">{zhDriverName(p.driverId, p.name)}</span>
                  <span className="text-zinc-500">{zhTeam(p.team)}</span>
                </li>
              ))}
              {podium.length === 0 && <li className="py-3 text-sm text-zinc-500">暂未获取到领奖台信息</li>}
            </ol>
          </section>
        )}

        <section>
          <div className="mb-4 flex items-end justify-between">
            <h2 className="text-sm font-semibold uppercase tracking-[0.2em] text-zinc-400">赛历</h2>
            <Link to="/races" className="text-xs uppercase tracking-[0.2em] text-f1-red hover:text-white">
              完整赛历 →
            </Link>
          </div>
          <div className="flex gap-3 overflow-x-auto pb-2">
            {raceStrip.map((r) => (
              <Link
                key={r.round}
                to={`/races/${r.season}/${r.round}`}
                className="w-[280px] shrink-0 rounded-xl p-5 transition-colors hover:bg-white/[0.04]"
              >
                <div className="flex items-center justify-between text-[11px] uppercase tracking-[0.2em] text-zinc-500">
                  <span>Round {r.round}</span>
                  <span className={r.status === 'finished' ? 'text-zinc-500' : 'text-f1-red'}>
                    {r.status === 'finished' ? '已结束' : r.status === 'live' ? '进行中' : '待开赛'}
                  </span>
                </div>
                <div className="mt-2 text-base font-semibold">{zhRaceName(r.name)}</div>
                <div className="mt-1 text-xs text-zinc-500">
                  {zhCircuit(r.circuit.name)}
                </div>
                <div className="mt-3 text-xs tabular-nums text-zinc-400">{r.date} 开赛</div>
              </Link>
            ))}
          </div>
        </section>

        {standings.data && standings.data.length > 0 && (
          <section>
            <div className="mb-4 flex items-end justify-between">
              <h2 className="text-sm font-semibold uppercase tracking-[0.2em] text-zinc-400">车手积分榜 Top 5</h2>
              <Link to="/standings" className="text-xs uppercase tracking-[0.2em] text-f1-red hover:text-white">
                完整积分榜 →
              </Link>
            </div>
            <table className="w-full text-sm">
              <thead className="border-b border-white/10 text-[11px] uppercase tracking-[0.2em] text-zinc-500">
                <tr>
                  <th className="py-3 pr-4 text-left font-medium">名次</th>
                  <th className="py-3 pr-4 text-left font-medium">车手</th>
                  <th className="py-3 pr-4 text-left font-medium">车队</th>
                  <th className="py-3 text-right font-medium">积分</th>
                </tr>
              </thead>
              <tbody>
                {standings.data.slice(0, 5).map((d) => (
                  <tr key={d.driverId} className="border-b border-white/5 last:border-0">
                    <td className="py-3 pr-4 tabular-nums text-zinc-400">{d.position}</td>
                    <td className="py-3 pr-4">
                      <Link to={`/drivers/${d.driverId}`} className="hover:text-f1-red">
                        {zhDriverName(d.driverId, d.name)}
                      </Link>
                    </td>
                    <td className="py-3 pr-4 text-zinc-500">{zhTeam(d.team)}</td>
                    <td className="py-3 text-right font-medium tabular-nums">{d.points}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        )}
      </div>
    </div>
  )
}
