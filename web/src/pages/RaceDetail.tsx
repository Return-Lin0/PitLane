import { useQuery } from '@tanstack/react-query'
import { Link, useParams } from 'react-router-dom'
import { Countdown } from '../components/Countdown'
import { ErrorBox, Loading } from '../components/Feedback'
import { Headshot } from '../components/Identity'
import { StatusBadge } from '../components/StatusBadge'
import { api } from '../lib/api'
import { formatInZone, formatLocal, zhCircuit, zhCountry, zhDriverName, zhRaceName, zhTeam, zoneAbbr } from '../lib/format'
import { SESSION_LABEL, type SessionKind } from '../lib/types'

const RESULT_TABS: SessionKind[] = ['race', 'qualifying', 'sprint_qualifying', 'sprint', 'fp1', 'fp2', 'fp3']

export function RaceDetail() {
  const { year = '', round = '' } = useParams()
  const y = Number(year)
  const r = Number(round)

  const race = useQuery({
    queryKey: ['race', y, r],
    queryFn: () => api.race(y, r),
    enabled: Number.isFinite(y) && Number.isFinite(r),
  })

  if (race.isLoading) return <Loading />
  if (race.error) return <ErrorBox error={race.error} onRetry={() => race.refetch()} />
  if (!race.data) return null

  const data = race.data
  const nextSession = data.sessions?.find((s) => s.status !== 'finished')
  const available = new Set((data.sessions ?? []).map((s) => s.kind))
  const tz = data.circuit.timezone

  return (
    <div className="space-y-6">
      <div>
        <div className="text-xs text-muted">
          {data.season} 赛季 · 第 {data.round} 站
        </div>
        <h1 className="mt-1 text-2xl font-bold">{zhRaceName(data.name)}</h1>
        <p className="mt-1 text-sm text-muted">
          {zhCircuit(data.circuit.name)} · {data.circuit.locality}, {zhCountry(data.circuit.country)}
        </p>
        <div className="mt-2">
          <StatusBadge status={data.status} />
        </div>
      </div>

      <section className="card overflow-x-auto p-0">
        <table className="w-full whitespace-nowrap">
          <thead className="border-b border-line">
            <tr>
              <th className="th sticky left-0 z-20 bg-surface">节次</th>
              {tz && <th className="th">赛道当地时间</th>}
              <th className="th">我的时间</th>
              <th className="th">倒计时</th>
              <th className="th">状态</th>
            </tr>
          </thead>
          <tbody>
            {(data.sessions ?? []).map((s) => (
              <tr
                key={s.kind}
                className={`border-b border-line last:border-0 ${
                  nextSession?.kind === s.kind ? 'bg-red-50/50' : ''
                }`}
              >
                <td className="td sticky left-0 z-10 bg-surface font-medium">
                  {SESSION_LABEL[s.kind] ?? s.kind}
                </td>
                {tz && (
                  <td className="td">
                    {formatInZone(s.startsAt, tz)}
                    <span className="ml-1 text-xs text-muted">{zoneAbbr(tz, s.startsAt)}</span>
                  </td>
                )}
                <td className="td">{formatLocal(s.startsAt)}</td>
                <td className="td text-muted">
                  {s.status === 'finished' ? '—' : <Countdown target={s.startsAt} />}
                </td>
                <td className="td">
                  <StatusBadge status={s.status} />
                </td>
              </tr>
            ))}
            {(data.sessions ?? []).length === 0 && (
              <tr>
                <td className="td text-muted" colSpan={tz ? 5 : 4}>
                  暂无节次时间数据
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </section>
      {data.season <= 2022 && (data.sessions ?? []).every((s) => s.kind === 'race') && (
        <p className="mt-3 text-xs text-muted">
          该赛季（{data.season}）的练习赛/排位节次数据源未覆盖，仅显示正赛时间。
        </p>
      )}

      {(data.podium ?? []).length > 0 && (
        <section>
          <h2 className="mb-2 text-lg font-semibold">领奖台</h2>
          <div className="grid gap-3 sm:grid-cols-3">
            {(data.podium ?? []).map((p) => (
              <div key={p.position} className="card">
                <div className="flex items-center gap-2">
                  <Headshot id={p.driverId} name={zhDriverName(p.driverId, p.name)} size={36} />
                  <div>
                    <div className="text-xs text-muted">P{p.position}</div>
                    <Link
                      to={`/drivers/${p.driverId}`}
                      className="block font-medium hover:text-f1-red"
                    >
                      {zhDriverName(p.driverId, p.name)}
                    </Link>
                    <div className="text-sm text-muted">{zhTeam(p.team)}</div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      <div className="flex flex-wrap gap-2 text-sm">
        {RESULT_TABS.filter((k) => available.has(k)).map((k, i) => (
          <Link
            key={k}
            to={`/results?year=${data.season}&round=${data.round}&session=${k}`}
            className={
              i === 0
                ? 'inline-flex min-h-11 items-center rounded-lg bg-white/10 px-4 py-2 text-ink'
                : 'inline-flex min-h-11 items-center rounded-lg border border-line px-4 py-2'
            }
          >
            {SESSION_LABEL[k]}成绩
          </Link>
        ))}
      </div>
    </div>
  )
}
