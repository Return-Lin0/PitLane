import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { CalendarPreviewDialog } from '../components/CalendarExport'
import { Countdown } from '../components/Countdown'
import { ErrorBox, Loading } from '../components/Feedback'
import { Headshot } from '../components/Identity'
import { StatusBadge } from '../components/StatusBadge'
import { api } from '../lib/api'
import { formatInZone, formatLocal, zhCircuit, zhCountry, zhDriverName, zhRaceName, zhTeam, zoneAbbr } from '../lib/format'
import { buildIcs, type IcsRangeResult } from '../lib/ics'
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
  const [icsPreview, setIcsPreview] = useState<IcsRangeResult | null>(null)

  if (race.isLoading) return <Loading />
  if (race.error) return <ErrorBox error={race.error} onRetry={() => race.refetch()} />
  if (!race.data) return null

  const data = race.data
  const nextSession = data.sessions?.find((s) => s.status !== 'finished')
  const available = new Set((data.sessions ?? []).map((s) => s.kind))
  const hasIcsSession = available.has('qualifying') || available.has('race')
  const tz = data.circuit.timezone

  const openRaceIcs = () => {
    if (!hasIcsSession) return
    setIcsPreview(buildIcs('race', data.season, [data], new Date(), data.round))
  }

  return (
    <div className="space-y-7">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="kicker">
            {data.season} 赛季 · 第 {data.round} 站
          </div>
          <h1 className="page-title mt-2">{zhRaceName(data.name)}</h1>
          <p className="sub mt-2">
            {zhCircuit(data.circuit.name)} · {data.circuit.locality}, {zhCountry(data.circuit.country)}
          </p>
          <div className="mt-3">
            <StatusBadge status={data.status} />
          </div>
        </div>
        <button
          type="button"
          className="btn btn-ghost"
          disabled={!hasIcsSession}
          title={!hasIcsSession ? '暂无排位/正赛时间' : undefined}
          onClick={openRaceIcs}
        >
          导出本站
        </button>
      </div>

      <section className="table-wrap">
        <table className="tbl">
          <thead>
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
              <tr key={s.kind} className={nextSession?.kind === s.kind ? 'bg-f1-red/10' : undefined}>
                <td className="td sticky left-0 z-10 bg-surface font-medium">
                  {SESSION_LABEL[s.kind] ?? s.kind}
                </td>
                {tz && (
                  <td className="td">
                    {formatInZone(s.startsAt, tz)}
                    <span className="ml-1 font-mono text-[11px] text-muted">{zoneAbbr(tz, s.startsAt)}</span>
                  </td>
                )}
                <td className="td font-mono">{formatLocal(s.startsAt)}</td>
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
        <p className="-mt-3 text-[12.5px] text-muted">
          该赛季（{data.season}）的练习赛/排位节次数据源未覆盖，仅显示正赛时间。
        </p>
      )}

      {(data.podium ?? []).length > 0 && (
        <section>
          <h2 className="section-title mb-3">领奖台</h2>
          <div className="grid gap-3 sm:grid-cols-3">
            {(data.podium ?? []).map((p) => (
              <div key={p.position} className="card">
                <div className="flex items-center gap-3">
                  <Headshot id={p.driverId} name={zhDriverName(p.driverId, p.name)} size={40} />
                  <div className="min-w-0">
                    <div className="kicker">P{p.position}</div>
                    <Link
                      to={`/drivers/${p.driverId}`}
                      className="mt-1 block truncate font-medium transition-colors hover:text-f1-red"
                    >
                      {zhDriverName(p.driverId, p.name)}
                    </Link>
                    <div className="text-[12.5px] text-muted">{zhTeam(p.team)}</div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      <div className="flex flex-wrap gap-2">
        {RESULT_TABS.filter((k) => available.has(k)).map((k, i) => (
          <Link
            key={k}
            to={`/results?year=${data.season}&round=${data.round}&session=${k}`}
            className={i === 0 ? 'btn' : 'btn btn-ghost'}
          >
            {SESSION_LABEL[k]}成绩
          </Link>
        ))}
      </div>

      <CalendarPreviewDialog result={icsPreview} onClose={() => setIcsPreview(null)} />
    </div>
  )
}
