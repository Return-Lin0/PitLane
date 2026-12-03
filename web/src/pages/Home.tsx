import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { Countdown } from '../components/Countdown'
import { ErrorBox, Loading } from '../components/Feedback'
import { RaceCard } from '../components/RaceCard'
import { api } from '../lib/api'
import { formatInZone, formatLocal, zhCircuit, zhCountry, zhDriverName, zhRaceName, zhTeam, zoneAbbr } from '../lib/format'
import { SESSION_LABEL } from '../lib/types'

export function Home() {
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
  const next = list.find((r) => r.status !== 'finished')
  const last = [...list].reverse().find((r) => r.status === 'finished')

  const lastRace = useQuery({
    queryKey: ['race', last?.season, last?.round],
    queryFn: () => api.race(last!.season, last!.round),
    enabled: last !== undefined,
  })

  if (seasons.isLoading || races.isLoading) return <Loading />
  if (seasons.error) return <ErrorBox error={seasons.error} onRetry={() => seasons.refetch()} />
  if (races.error) return <ErrorBox error={races.error} onRetry={() => races.refetch()} />

  const nextSession = next?.sessions?.find((s) => s.status !== 'finished')
  const countdownTarget = nextSession?.startsAt ?? (next ? `${next.date}T00:00:00Z` : undefined)
  // 赛历横条从下一站开始展示；赛季已全部结束时展示最后 6 站
  const upcomingStart = list.findIndex((r) => r.status !== 'finished')
  const raceStrip = upcomingStart >= 0 ? list.slice(upcomingStart) : list.slice(-6)
  const podium = lastRace.data?.podium ?? []

  return (
    <div className="space-y-8">
      {next ? (
        <section className="rounded-2xl bg-f1-dark p-6 text-white">
          <div className="text-xs uppercase tracking-widest text-zinc-400">
            {year} 赛季 · 第 {next.round} 站
          </div>
          <h1 className="mt-1 text-2xl font-bold">{zhRaceName(next.name)}</h1>
          <p className="mt-1 text-sm text-zinc-300">
            {zhCircuit(next.circuit.name)} · {next.circuit.locality}, {zhCountry(next.circuit.country)}
          </p>
          <div className="mt-4 flex flex-wrap items-end gap-x-6 gap-y-2">
            <div>
              <div className="text-xs text-zinc-400">
                {nextSession ? `距 ${SESSION_LABEL[nextSession.kind]}` : '距开赛'}
              </div>
              {countdownTarget && (
                <div className="text-3xl font-bold">
                  <Countdown target={countdownTarget} />
                </div>
              )}
            </div>
            <div className="text-sm text-zinc-400">
              {nextSession && next.circuit.timezone ? (
                <>
                  <div>
                    赛道当地时间 {formatInZone(nextSession.startsAt, next.circuit.timezone)}
                    <span className="ml-1 text-xs text-zinc-500">
                      （{zoneAbbr(next.circuit.timezone, nextSession.startsAt)}）
                    </span>
                  </div>
                  <div className="text-zinc-500">我的时间 {formatLocal(nextSession.startsAt)}</div>
                </>
              ) : (
                <div>下一节次：{nextSession ? formatLocal(nextSession.startsAt) : '待定'}</div>
              )}
            </div>
          </div>
          <Link
            to={`/races/${next.season}/${next.round}`}
            className="mt-5 inline-block rounded-lg bg-f1-red px-4 py-2 text-sm font-medium"
          >
            查看分站详情
          </Link>
        </section>
      ) : (
        <section className="card text-sm text-zinc-500">本赛季赛程已全部结束。</section>
      )}

      {last && (
        <section>
          <h2 className="mb-3 text-lg font-semibold">最近赛果</h2>
          <div className="card">
            <div className="flex items-center justify-between">
              <div className="font-medium">{zhRaceName(last.name)}</div>
              <Link
                to={`/results?year=${last.season}&round=${last.round}`}
                className="text-sm text-f1-red hover:underline"
              >
                完整成绩
              </Link>
            </div>
            <ol className="mt-3 space-y-1 text-sm">
              {podium.map((p) => (
                <li key={p.position} className="flex gap-3">
                  <span className="w-5 text-zinc-400">{p.position}</span>
                  <span className="font-medium">{zhDriverName(p.driverId, p.name)}</span>
                  <span className="text-zinc-500">{zhTeam(p.team)}</span>
                </li>
              ))}
              {podium.length === 0 && <li className="text-sm text-zinc-400">暂未获取到领奖台信息</li>}
            </ol>
          </div>
        </section>
      )}

      <section>
        <h2 className="mb-3 text-lg font-semibold">赛历</h2>
        <div className="flex gap-3 overflow-x-auto pb-2">
          {raceStrip.map((r) => (
            <div key={r.round} className="w-[300px] shrink-0">
              <RaceCard race={r} />
            </div>
          ))}
        </div>
        <Link to="/races" className="mt-3 inline-block text-sm text-f1-red hover:underline">
          查看完整赛历 →
        </Link>
      </section>

      {standings.data && standings.data.length > 0 && (
        <section>
          <h2 className="mb-3 text-lg font-semibold">车手积分榜 Top 5</h2>
          <div className="card overflow-x-auto p-0">
            <table className="w-full">
              <thead className="border-b border-zinc-200">
                <tr>
                  <th className="th">名次</th>
                  <th className="th">车手</th>
                  <th className="th">车队</th>
                  <th className="th text-right">积分</th>
                </tr>
              </thead>
              <tbody>
                {standings.data.slice(0, 5).map((d) => (
                  <tr key={d.driverId} className="border-b border-zinc-100 last:border-0">
                    <td className="td">{d.position}</td>
                    <td className="td">
                      <Link to={`/drivers/${d.driverId}`} className="hover:text-f1-red">
                        {zhDriverName(d.driverId, d.name)}
                      </Link>
                    </td>
                    <td className="td text-zinc-500">{zhTeam(d.team)}</td>
                    <td className="td text-right font-medium">{d.points}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  )
}
