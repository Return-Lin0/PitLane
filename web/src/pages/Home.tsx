import { useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { api } from '../lib/api'
import { pickNearestRace } from '../lib/nearest'
import {
  formatLocal,
  formatLocalDay,
  localTimeZone,
  relativeFromNow,
  zoneAbbr,
  zhCircuit,
  zhCountry,
  zhDriverName,
  zhRaceName,
  zhTeam,
} from '../lib/format'
import { FALLBACK_PATH, LAPS_BY_CIRCUIT, LENGTH_KM_BY_CIRCUIT, trackLayout } from '../lib/trackLayouts'
import { TrackMap2D, hasDrs } from '../components/home/TrackMap2D'
import type { TrackMode } from '../components/home/TrackMap2D'
import { ErrorBox, Loading } from '../components/Feedback'
import { SESSION_LABEL } from '../lib/types'

const MODES: { key: TrackMode; label: string }[] = [
  { key: 'sector', label: 'SECTOR' },
  { key: 'drs', label: 'DRS' },
  { key: 'clean', label: '纯净' },
]

function useNow(interval = 1000) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), interval)
    return () => window.clearInterval(id)
  }, [interval])
  return now
}

function pad(n: number): string {
  return String(n).padStart(2, '0')
}

export function Home() {
  const now = useNow()
  const [params, setParams] = useSearchParams()
  const modeParam = params.get('mode')
  const mode: TrackMode = modeParam === 'drs' || modeParam === 'clean' ? modeParam : 'sector'

  const seasons = useQuery({ queryKey: ['seasons'], queryFn: () => api.seasons() })
  const year = seasons.data?.[0]
  const races = useQuery({
    queryKey: ['races', year],
    queryFn: () => api.races(year as number),
    enabled: typeof year === 'number',
  })
  const meta = useQuery({ queryKey: ['meta'], queryFn: api.meta, staleTime: 5 * 60_000 })
  const list = races.data ?? []

  const pick = useMemo(() => pickNearestRace(list, now), [list, now])
  const race = pick?.race ?? null

  const last = useMemo(() => {
    const finished = list.filter((r) => r.status === 'finished')
    return finished.length ? finished[finished.length - 1] : null
  }, [list])

  const detail = useQuery({
    queryKey: ['race', last?.season, last?.round],
    queryFn: () => api.race(last!.season, last!.round),
    enabled: Boolean(last),
  })

  const standings = useQuery({
    queryKey: ['standings', year],
    queryFn: () => api.driverStandings(year as number),
    enabled: typeof year === 'number',
  })

  const strip = useMemo(() => {
    const idx = list.findIndex((r) => r.status !== 'finished')
    return idx >= 0 ? list.slice(idx) : list.slice(-6)
  }, [list])
  const nextRound = strip[0]?.round

  if (seasons.isLoading || races.isLoading) return <Loading />
  if (seasons.error) return <ErrorBox error={seasons.error} onRetry={() => seasons.refetch()} />
  if (races.error) return <ErrorBox error={races.error} onRetry={() => races.refetch()} />

  const layout = race ? trackLayout(race.circuit.id) : null
  const lengthKm = race ? LENGTH_KM_BY_CIRCUIT[race.circuit.id] : undefined
  const laps = race ? LAPS_BY_CIRCUIT[race.circuit.id] : undefined
  const drsReady = hasDrs(race?.circuit.id ?? '')
  const podium = detail.data?.podium ?? []
  const top = (standings.data ?? []).slice(0, 5)

  const raceSession = race?.sessions?.find((s) => s.kind === 'race')
  const session = pick ? race?.sessions?.find((s) => new Date(s.startsAt).getTime() === pick.at) : undefined
  const sessionLabel = session ? SESSION_LABEL[session.kind] : '比赛'
  const tz = race?.circuit.timezone

  const selectMode = (next: TrackMode) => {
    const copy = new URLSearchParams(params)
    if (next === 'sector') copy.delete('mode')
    else copy.set('mode', next)
    setParams(copy, { replace: true })
  }

  const diff = pick && pick.at > now ? pick.at - now : 0
  const countdown = {
    d: Math.floor(diff / 86400000),
    h: Math.floor((diff % 86400000) / 3600000),
    m: Math.floor((diff % 3600000) / 60000),
    s: Math.floor((diff % 60000) / 1000),
  }

  return (
    <div className="bg-bg text-ink">
      <section className="relative flex min-h-[100svh] flex-col overflow-hidden lg:h-[100svh]">
        <div
          className="pointer-events-none absolute inset-0 opacity-[0.22]"
          style={{
            backgroundImage:
              'linear-gradient(to right, rgba(255,255,255,0.07) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.07) 1px, transparent 1px)',
            backgroundSize: '96px 96px',
            maskImage: 'radial-gradient(ellipse at center, black 25%, transparent 78%)',
            WebkitMaskImage: 'radial-gradient(ellipse at center, black 25%, transparent 78%)',
          }}
        />
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_35%,rgba(0,0,0,0.65)_100%)]" />

        <div className="relative mx-auto grid min-h-0 w-full max-w-[1440px] flex-1 grid-cols-1 content-center items-center gap-10 px-5 pb-10 pt-24 sm:px-10 lg:grid-cols-[minmax(0,360px)_minmax(0,1fr)_minmax(0,250px)] lg:gap-6">
          {/* 地图：桌面居中列，移动端置顶 */}
          <div className="order-1 flex items-center justify-center lg:order-2">
            <TrackMap2D
              path={layout?.path ?? FALLBACK_PATH}
              startAt={layout?.startAt}
              mode={mode}
              circuitId={race?.circuit.id}
              className="h-[min(56vh,460px)] w-[min(78vw,460px)] lg:h-[min(72vh,760px)] lg:w-[min(72vh,760px)]"
            />
          </div>

          {/* 左 HUD */}
          <div className="order-2 lg:order-1">
            <div className="flex items-center gap-2">
              <span className="h-1.5 w-1.5 bg-f1-red" />
              <span className="kicker">
                NEXT RACE · ROUND {race ? pad(race.round) : '—'}/{list.length ? pad(list.length) : '—'}
              </span>
            </div>
            <h1 className="mt-5 font-sans text-[clamp(32px,3.4vw,48px)] font-bold leading-[1.02] tracking-[-0.02em]">
              {race ? zhRaceName(race.name) : '暂无赛历'}
            </h1>
            {race ? (
              <>
                <p className="mt-4 text-sm text-muted">
                  {zhCircuit(race.circuit.name)} · {race.circuit.locality}, {zhCountry(race.circuit.country)}
                </p>
                <p className="mt-1 font-display text-[11px] uppercase tracking-[0.22em] text-muted">
                  {raceSession
                    ? `${formatLocal(raceSession.startsAt)} ${zoneAbbr(localTimeZone, raceSession.startsAt)}`
                    : formatLocalDay(race.date)}
                </p>
              </>
            ) : null}

            <div className="mt-9">
              {race && pick ? (
                pick.at > now ? (
                  <div className="font-display">
                    <div className="flex items-end gap-7">
                      {[
                        { v: countdown.d, l: 'DAYS' },
                        { v: countdown.h, l: 'HRS' },
                        { v: countdown.m, l: 'MIN' },
                        { v: countdown.s, l: 'SEC' },
                      ].map(({ v, l }) => (
                        <div key={l}>
                          <div className="text-[clamp(30px,3.2vw,44px)] leading-none tabular-nums">{pad(v)}</div>
                          <div className="kicker mt-2">{l}</div>
                        </div>
                      ))}
                    </div>
                    <p className="mt-4 text-xs text-muted">距 {sessionLabel}</p>
                  </div>
                ) : race.status === 'live' ? (
                  <div className="flex items-center gap-2 font-display text-sm tracking-[0.3em] text-f1-red">
                    <span className="h-2 w-2 animate-pulse rounded-full bg-f1-red" /> LIVE
                  </div>
                ) : (
                  <p className="text-sm text-muted">
                    已结束 {Math.max(1, Math.floor((now - pick.at) / 86400000))} 天
                  </p>
                )
              ) : (
                <p className="text-sm text-muted">暂无可用赛程</p>
              )}
            </div>

            {race ? (
              <Link
                to={`/races/${race.season}/${race.round}`}
                className="mt-9 inline-flex items-center gap-2 border border-line px-4 py-2.5 text-sm font-medium transition-colors hover:border-f1-red hover:text-f1-red"
              >
                查看分站详情 <span className="font-display">→</span>
              </Link>
            ) : null}
          </div>

          {/* 右：模式 + Top5 */}
          <div className="order-3 lg:order-3">
            <div className="flex items-center gap-6 lg:flex-col lg:items-end lg:gap-4">
              {MODES.map((m) => {
                const disabled = m.key === 'drs' && !drsReady
                const active = mode === m.key && !disabled
                return (
                  <button
                    key={m.key}
                    type="button"
                    disabled={disabled}
                    title={disabled ? '暂无该站 DRS 数据' : undefined}
                    onClick={() => selectMode(m.key)}
                    className={`border-b pb-1 text-[11px] uppercase tracking-[0.25em] transition-colors ${
                      active ? 'border-f1-red text-ink' : 'border-transparent text-muted hover:text-ink'
                    } ${disabled ? 'cursor-not-allowed opacity-40 hover:text-muted' : ''}`}
                  >
                    {m.label}
                  </button>
                )
              })}
            </div>

            <div className="mt-10 lg:mt-14">
              <div className="kicker mb-4 lg:text-right">DRIVERS · TOP 5</div>
              <div className="divide-y divide-line">
                {top.length ? (
                  top.map((entry) => (
                    <div key={entry.driverId} className="flex items-baseline gap-3 py-2.5 text-sm">
                      <span className="w-5 font-display text-[11px] tabular-nums text-muted">{pad(entry.position)}</span>
                      <span className="min-w-0 flex-1 truncate">{zhDriverName(entry.driverId, entry.name)}</span>
                      <span className="hidden whitespace-nowrap text-[11px] text-muted xl:inline">{zhTeam(entry.team ?? '')}</span>
                      <span className="w-9 text-right font-display tabular-nums">{entry.points}</span>
                    </div>
                  ))
                ) : (
                  <p className="py-2 text-sm text-muted">暂无积分数据</p>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* 底部 meta 条 */}
        <div className="relative shrink-0 border-t border-line">
          <div className="mx-auto flex max-w-[1440px] flex-wrap items-center gap-x-10 gap-y-2 px-5 py-4 text-[11px] uppercase tracking-[0.22em] text-muted sm:px-10">
            <span>
              TRACK <span className="text-ink">{lengthKm ? `${lengthKm} KM` : '—'}</span>
            </span>
            <span>
              CORNERS <span className="text-ink">—</span>
            </span>
            <span>
              LAPS <span className="text-ink">{laps ?? '—'}</span>
            </span>
            <span>
              LOCAL <span className="text-ink">{tz ? zoneAbbr(tz) : '—'}</span>
            </span>
            <span className="ml-auto">
              DATA <span className="text-ink">{meta.data?.updatedAt ? relativeFromNow(meta.data.updatedAt) : '—'}</span>
            </span>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-[1440px] px-5 pb-20 sm:px-10">
        <div className="mt-16 border-t border-line pt-6">
          <div className="flex items-baseline justify-between">
            <h2 className="kicker">最近赛果</h2>
            {last ? (
              <Link
                to={`/results?year=${last.season}&round=${last.round}&session=race`}
                className="text-xs text-muted transition-colors hover:text-ink"
              >
                完整成绩 →
              </Link>
            ) : null}
          </div>
          {podium.length ? (
            <div className="mt-5 divide-y divide-line">
              {podium.map((entry) => (
                <div key={entry.position} className="flex items-center gap-5 py-3 text-sm">
                  <span className="w-8 font-display text-xs tabular-nums text-muted">P{entry.position}</span>
                  <span>{zhDriverName(entry.driverId, entry.name)}</span>
                  <span className="ml-auto text-xs text-muted">{zhTeam(entry.team)}</span>
                </div>
              ))}
            </div>
          ) : (
            <p className="mt-5 text-sm text-muted">暂无完赛数据</p>
          )}
        </div>

        <div className="mt-16 border-t border-line pt-6">
          <div className="flex items-baseline justify-between">
            <h2 className="kicker">赛历</h2>
            <Link to="/races" className="text-xs text-muted transition-colors hover:text-ink">
              完整赛历 →
            </Link>
          </div>
          <div className="mt-5 flex gap-8 overflow-x-auto pb-2">
            {strip.map((r) => {
              const next = r.round === nextRound && r.status !== 'finished'
              return (
                <Link
                  key={r.round}
                  to={`/races/${r.season}/${r.round}`}
                  className="min-w-[170px] shrink-0 border-t border-line pt-3 transition-colors hover:border-f1-red"
                >
                  <div className="font-display text-[10px] tracking-[0.25em] text-muted">ROUND {pad(r.round)}</div>
                  <div className="mt-2 text-sm font-medium">{zhRaceName(r.name)}</div>
                  <div className="mt-1 font-display text-[11px] tracking-[0.15em] text-muted">{formatLocalDay(r.date)}</div>
                  <div className="mt-2 flex items-center gap-2 text-[10px] uppercase tracking-[0.2em] text-muted">
                    <span
                      className={`h-1.5 w-1.5 rounded-full ${
                        next ? 'bg-emerald-400' : r.status === 'finished' ? 'bg-f1-red' : 'bg-zinc-600'
                      }`}
                    />
                    {r.status === 'finished' ? '已结束' : r.status === 'live' ? '进行中' : '待开赛'}
                  </div>
                </Link>
              )
            })}
          </div>
        </div>
      </section>
    </div>
  )
}

export default Home
