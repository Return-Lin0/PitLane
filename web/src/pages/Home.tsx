import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { Countdown } from '../components/Countdown'
import { ErrorBox, Loading } from '../components/Feedback'
import { RaceCard } from '../components/RaceCard'
import { api } from '../lib/api'
import { formatLocal, zhCircuit, zhCountry, zhDriverName, zhRaceName, zhTeam } from '../lib/format'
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

  if (seasons.isLoading || races.isLoading) return <Loading />
  if (seasons.error) return <ErrorBox error={seasons.error} />
  if (races.error) return <ErrorBox error={races.error} />

  const list = races.data ?? []
  const next = list.find((r) => r.status !== 'finished')
  const last = [...list].reverse().find((r) => r.status === 'finished')
  const nextSession = next?.sessions?.find((s) => s.status !== 'finished')
  const countdownTarget = nextSession?.startsAt ?? (next ? `${next.date}T00:00:00Z` : undefined)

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
              下一节次：{nextSession ? formatLocal(nextSession.startsAt) : '待定'}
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
              {(last.podium ?? []).map((p) => (
                <li key={p.position} className="flex gap-3">
                  <span className="w-5 text-zinc-400">{p.position}</span>
                  <span className="font-medium">{zhDriverName(p.driverId, p.name)}</span>
                  <span className="text-zinc-500">{zhTeam(p.team)}</span>
                </li>
              ))}
            </ol>
          </div>
        </section>
      )}

      <section>
        <h2 className="mb-3 text-lg font-semibold">赛历</h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {list.slice(0, 6).map((r) => (
            <RaceCard key={r.round} race={r} />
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
