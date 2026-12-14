import { useQuery } from '@tanstack/react-query'
import { useSearchParams } from 'react-router-dom'
import { Empty, ErrorBox, Loading } from '../components/Feedback'
import { Headshot, TeamBadge } from '../components/Identity'
import { api } from '../lib/api'
import {
  formatDuration,
  formatGap,
  formatLap,
  zhCircuit,
  zhDriverName,
  zhRaceName,
  zhStatus,
  zhTeam,
} from '../lib/format'
import type { Result } from '../lib/types'

const SESSIONS = [
  { key: 'race', label: '正赛' },
  { key: 'qualifying', label: '排位' },
  { key: 'sprint_qualifying', label: '冲刺排位' },
  { key: 'sprint', label: '冲刺' },
  { key: 'fp1', label: '一练' },
  { key: 'fp2', label: '二练' },
  { key: 'fp3', label: '三练' },
] as const

/** 正赛/冲刺：冠军显示总耗时，套圈显示 +N 圈，其余显示与冠军的差距；无时间显示 — */
function raceTime(r: Result, winner: Result | undefined): string {
  if (!r.timeMs || r.timeMs <= 0) return '—'
  if (r.position === 1) return formatDuration(r.timeMs)
  const winnerLaps = winner?.laps ?? 0
  const laps = r.laps ?? 0
  if (winnerLaps > 0 && laps > 0 && laps < winnerLaps) {
    return `+${winnerLaps - laps} 圈`
  }
  if (!winner?.timeMs || r.timeMs < winner.timeMs) return '—'
  return formatGap(r.timeMs - winner.timeMs)
}

export function Results() {
  const [params, setParams] = useSearchParams()
  const seasons = useQuery({ queryKey: ['seasons'], queryFn: api.seasons })
  const year = Number(params.get('year')) || seasons.data?.[0]

  const races = useQuery({
    queryKey: ['races', year],
    queryFn: () => api.races(year as number),
    enabled: year !== undefined,
  })

  // 默认定位最近一个已完赛分站；赛历未加载完成前先不请求，避免先闪一站的空成绩
  const list = races.data ?? []
  const finished = list.filter((r) => r.status === 'finished')
  const defaultRound = finished[finished.length - 1]?.round ?? list[0]?.round ?? 1
  const round = Number(params.get('round')) || defaultRound

  const raceDetail = useQuery({
    queryKey: ['race', year, round],
    queryFn: () => api.race(year as number, round),
    enabled: year !== undefined && races.isSuccess && round > 0,
  })

  const availableKinds = (raceDetail.data?.sessions ?? []).map((s) => s.kind)
  const sessions =
    availableKinds.length > 0 ? SESSIONS.filter((s) => availableKinds.includes(s.key)) : SESSIONS
  const requested = params.get('session') ?? 'race'
  const session = sessions.some((s) => s.key === requested) ? requested : (sessions[0]?.key ?? 'race')
  const isRace = session === 'race' || session === 'sprint'
  const isQualifying = session === 'qualifying'

  const results = useQuery({
    queryKey: ['results', year, round, session],
    queryFn: () => api.results(year as number, round, session),
    enabled: year !== undefined && races.isSuccess && round > 0,
  })

  const race = races.data?.find((r) => r.round === round)
  const rows = results.data ?? []
  const winner = rows.find((r) => r.position === 1)

  // 传 null 表示从 URL 中移除该参数（切换赛季时用它回到默认站）
  const update = (next: Record<string, string | null>) => {
    const merged = new URLSearchParams(params)
    Object.entries(next).forEach(([k, v]) => {
      if (v === null) merged.delete(k)
      else merged.set(k, v)
    })
    setParams(merged, { replace: true })
  }

  if (seasons.isLoading || races.isLoading) return <Loading />
  if (seasons.error) return <ErrorBox error={seasons.error} onRetry={() => seasons.refetch()} />
  if (races.error) return <ErrorBox error={races.error} onRetry={() => races.refetch()} />

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-semibold">赛果</h1>

      <div className="flex flex-wrap items-center gap-2">
        <select
          className="min-h-11 rounded-lg border border-line bg-surface px-3 py-1.5 text-sm text-ink"
          value={year ?? ''}
          onChange={(e) => update({ year: e.target.value, round: null, session: 'race' })}
        >
          {(seasons.data ?? []).map((y) => (
            <option key={y} value={y}>
              {y} 赛季
            </option>
          ))}
        </select>

        <select
          className="min-h-11 rounded-lg border border-line bg-surface px-3 py-1.5 text-sm text-ink"
          value={round}
          onChange={(e) => update({ round: e.target.value, session: 'race' })}
        >
          {(races.data ?? []).map((r) => (
            <option key={r.round} value={r.round}>
              R{r.round} {zhRaceName(r.name)}
            </option>
          ))}
        </select>

        <div className="flex flex-wrap gap-1">
          {sessions.map((s) => (
            <button
              key={s.key}
              onClick={() => update({ session: s.key })}
              className={`min-h-11 rounded-lg px-3 py-1.5 text-sm ${
                session === s.key
                  ? 'bg-white/10 text-ink'
                  : 'border border-line bg-surface text-muted'
              }`}
            >
              {s.label}
            </button>
          ))}
        </div>
      </div>

      {race && (
        <div className="text-sm text-muted">
          {race.season} 赛季 · 第 {race.round} 站 · {zhCircuit(race.circuit.name)}
        </div>
      )}

      {results.isLoading && <Loading />}
      {results.error && <ErrorBox error={results.error} onRetry={() => results.refetch()} />}
      {results.data && results.data.length === 0 && <Empty text="该场次暂无成绩数据" />}

      {results.data && results.data.length > 0 && (
        <div className="card overflow-x-auto p-0">
          <table className={`w-full whitespace-nowrap ${isQualifying ? 'min-w-[720px]' : 'min-w-[560px]'}`}>
            <thead className="border-b border-line">
              <tr>
                <th className="th sticky left-0 z-20 bg-surface">名次</th>
                <th className="th">车手</th>
                <th className="th">车队</th>
                {isRace && <th className="th">发车</th>}
                <th className="th">圈数</th>
                <th className="th">圈速</th>
                {isQualifying && <th className="th">Q1</th>}
                {isQualifying && <th className="th">Q2</th>}
                {isQualifying && <th className="th">Q3</th>}
                {isRace && <th className="th">时间 / 差距</th>}
                <th className="th">状态</th>
                {isRace && <th className="th text-right">积分</th>}
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.driverId} className="border-b border-line last:border-0">
                  <td className="td sticky left-0 z-10 bg-surface">{r.position ?? '—'}</td>
                  <td className="td">
                    <div className="flex items-center gap-2">
                      <Headshot
                        id={r.driverId}
                        name={zhDriverName(r.driverId, r.driverName)}
                        size={28}
                      />
                      <span className="font-medium">{zhDriverName(r.driverId, r.driverName)}</span>
                      {r.fastestLap && <span className="text-xs text-purple-600">FL</span>}
                    </div>
                  </td>
                  <td className="td text-muted">
                    <div className="flex items-center gap-2">
                      <TeamBadge id={r.constructorId} name={zhTeam(r.team)} size={20} />
                      <span>{zhTeam(r.team)}</span>
                    </div>
                  </td>
                  {isRace && <td className="td">{r.grid ?? '—'}</td>}
                  <td className="td">{r.laps ?? '—'}</td>
                  <td className="td tabular-nums">{formatLap(r.bestLapMs ?? r.timeMs)}</td>
                  {isQualifying && (
                    <td className="td tabular-nums text-muted">{formatLap(r.q1Ms)}</td>
                  )}
                  {isQualifying && (
                    <td className="td tabular-nums text-muted">{formatLap(r.q2Ms)}</td>
                  )}
                  {isQualifying && (
                    <td className="td tabular-nums text-muted">{formatLap(r.q3Ms)}</td>
                  )}
                  {isRace && (
                    <td className="td tabular-nums">{raceTime(r, winner)}</td>
                  )}
                  <td className="td">{zhStatus(r.status)}</td>
                  {isRace && <td className="td text-right">{r.points}</td>}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
