import { useQuery } from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Empty, ErrorBox, Loading } from '../components/Feedback'
import { Headshot, TeamBadge } from '../components/Identity'
import { ShareCardDialog } from '../components/ShareCardDialog'
import { api } from '../lib/api'
import {
  formatLap,
  formatRaceTime,
  zhCircuit,
  zhDriverName,
  zhRaceName,
  zhStatus,
  zhTeam,
} from '../lib/format'

const SESSIONS = [
  { key: 'race', label: '正赛' },
  { key: 'qualifying', label: '排位' },
  { key: 'sprint_qualifying', label: '冲刺排位' },
  { key: 'sprint', label: '冲刺' },
  { key: 'fp1', label: '一练' },
  { key: 'fp2', label: '二练' },
  { key: 'fp3', label: '三练' },
] as const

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
  const [shareOpen, setShareOpen] = useState(false)
  const [shareGenerating, setShareGenerating] = useState(false)
  const [shareOrigin, setShareOrigin] = useState<DOMRect | null>(null)
  const shareBtnRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    setShareOpen(false)
  }, [year, round, session])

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
    <div>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="kicker">RESULTS · 赛果</div>
          <h1 className="page-title mt-2">赛果</h1>
        </div>
        {session === 'race' && (
          <button
            ref={shareBtnRef}
            type="button"
            className="btn"
            disabled={shareGenerating || results.isLoading || rows.length === 0 || !race}
            onClick={() => {
              setShareOrigin(shareBtnRef.current?.getBoundingClientRect() ?? null)
              setShareOpen(true)
            }}
          >
            {shareGenerating ? '生成中…' : '生成分享图'}
          </button>
        )}
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <select
          className="select"
          aria-label="选择赛季"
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
          className="select"
          aria-label="选择分站"
          value={round}
          onChange={(e) => update({ round: e.target.value, session: 'race' })}
        >
          {(races.data ?? []).map((r) => (
            <option key={r.round} value={r.round}>
              R{r.round} {zhRaceName(r.name)}
            </option>
          ))}
        </select>
      </div>

      <div className="tabs mt-4">
        {sessions.map((s) => (
          <button
            key={s.key}
            type="button"
            onClick={() => update({ session: s.key })}
            className={`tab ${session === s.key ? 'active' : ''}`}
          >
            {s.label}
          </button>
        ))}
      </div>

      {race && (
        <p className="sub">
          {race.season} 赛季 · 第 {race.round} 站 · {zhCircuit(race.circuit.name)}
        </p>
      )}

      <div className="mt-4 space-y-4">
        {results.isLoading && <Loading />}
        {results.error && <ErrorBox error={results.error} onRetry={() => results.refetch()} />}
        {results.data && results.data.length === 0 && <Empty text="该场次暂无成绩数据" />}

        {results.data && results.data.length > 0 && (
          <div className="table-wrap">
            <table className={`tbl ${isQualifying ? 'min-w-[760px]' : 'min-w-[640px]'}`}>
              <thead>
                <tr>
                  <th className="th sticky left-0 z-20 bg-surface">名次</th>
                  <th className="th">车手</th>
                  <th className="th">车队</th>
                  {isRace && <th className="th text-right">发车</th>}
                  <th className="th text-right">圈数</th>
                  <th className="th text-right">圈速</th>
                  {isQualifying && <th className="th text-right">Q1</th>}
                  {isQualifying && <th className="th text-right">Q2</th>}
                  {isQualifying && <th className="th text-right">Q3</th>}
                  {isRace && <th className="th text-right">时间 / 差距</th>}
                  <th className="th">状态</th>
                  {isRace && <th className="th text-right">积分</th>}
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.driverId}>
                    <td className="td sticky left-0 z-10 bg-surface font-mono text-muted">
                      {r.position ?? '—'}
                    </td>
                    <td className="td">
                      <div className="flex items-center gap-2">
                        <Headshot
                          id={r.driverId}
                          name={zhDriverName(r.driverId, r.driverName)}
                          size={28}
                        />
                        <span className="font-medium">{zhDriverName(r.driverId, r.driverName)}</span>
                        {r.fastestLap && <span className="font-mono text-[10px] text-f1-red">FL</span>}
                      </div>
                    </td>
                    <td className="td text-muted">
                      <div className="flex items-center gap-2">
                        <TeamBadge id={r.constructorId} name={zhTeam(r.team)} size={20} />
                        <span>{zhTeam(r.team)}</span>
                      </div>
                    </td>
                    {isRace && <td className="td text-right font-mono">{r.grid ?? '—'}</td>}
                    <td className="td text-right font-mono">{r.laps ?? '—'}</td>
                    <td className="td text-right font-mono tabular-nums">
                      {formatLap(r.bestLapMs ?? r.timeMs)}
                    </td>
                    {isQualifying && (
                      <td className="td text-right font-mono tabular-nums text-muted">
                        {formatLap(r.q1Ms)}
                      </td>
                    )}
                    {isQualifying && (
                      <td className="td text-right font-mono tabular-nums text-muted">
                        {formatLap(r.q2Ms)}
                      </td>
                    )}
                    {isQualifying && (
                      <td className="td text-right font-mono tabular-nums text-muted">
                        {formatLap(r.q3Ms)}
                      </td>
                    )}
                    {isRace && (
                      <td className="td text-right font-mono tabular-nums">
                        {formatRaceTime(r, winner)}
                      </td>
                    )}
                    <td className="td">{zhStatus(r.status)}</td>
                    {isRace && <td className="td text-right font-mono">{r.points}</td>}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <ShareCardDialog
        open={shareOpen}
        onClose={() => setShareOpen(false)}
        kind="race"
        season={Number(year)}
        round={round}
        race={race}
        rows={rows}
        onGeneratingChange={setShareGenerating}
        originRect={shareOrigin}
      />
    </div>
  )
}
