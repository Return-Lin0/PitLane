import { animate, createScope, stagger } from 'animejs'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { api } from '../lib/api'
import { pickNearestRace } from '../lib/nearest'
import {
  formatInZone,
  formatLocal,
  formatLocalDay,
  formatRaceTime,
  localTimeZone,
  zoneAbbr,
  zhCircuit,
  zhDriverName,
  zhRaceName,
  zhTeam,
} from '../lib/format'
import {
  DRS_BY_CIRCUIT,
  FALLBACK_PATH,
  LAPS_BY_CIRCUIT,
  LENGTH_KM_BY_CIRCUIT,
  trackLayout,
} from '../lib/trackLayouts'
import { TrackMap2D, hasDrs } from '../components/home/TrackMap2D'
import type { TrackMode } from '../components/home/TrackMap2D'
import { ErrorBox, Loading } from '../components/Feedback'
import { CountUp } from '../components/CountUp'
import { CalendarExport } from '../components/CalendarExport'
import { SESSION_LABEL, type Result } from '../lib/types'
import { MOTION_PRESETS, useReducedMotion, useStaggerEntrance } from '../lib/motion'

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
  const list = races.data ?? []
  const seasonComplete = list.length > 0 && list.every((r) => r.status === 'finished')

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

  const lastResults = useQuery({
    queryKey: ['results', last?.season, last?.round, 'race'],
    queryFn: () => api.results(last!.season, last!.round, 'race'),
    enabled: Boolean(last),
  })

  const standings = useQuery({
    queryKey: ['standings', year],
    queryFn: () => api.driverStandings(year as number),
    enabled: typeof year === 'number',
  })

  const constructors = useQuery({
    queryKey: ['constructorStandings', year],
    queryFn: () => api.constructorStandings(year as number),
    enabled: typeof year === 'number',
  })

  const reduced = useReducedMotion()
  const heroRef = useRef<HTMLDivElement>(null)
  const titleRef = useRef<HTMLHeadingElement>(null)
  const titlePlayedRef = useRef<string | null>(null)
  const progRef = useRef<HTMLElement>(null)
  const finishedCount = list.filter((r) => r.status === 'finished').length
  const totalCount = list.length
  const completedPct = totalCount > 0 ? Math.round((finishedCount / totalCount) * 100) : 0
  const heroTitle = race ? zhRaceName(race.name) : '暂无赛历'
  const titleChars = useMemo(() => Array.from(heroTitle), [heroTitle])

  // 信息三栏 stagger 入场（每季仅首次加载播一次；赛历/积分加载到 ready 后触发）。
  const infoGridRef = useStaggerEntrance<HTMLDivElement>(
    `${year ?? 'none'}-${list.length > 0 ? 'ready' : 'empty'}`,
    { max: 3 },
  )

  // Hero 标题按字符 stagger 入场：仅 heroTitle 变化时播放，倒计时 tick 不重播。
  useEffect(() => {
    const root = heroRef.current
    const el = titleRef.current
    if (!root || !el || reduced) return
    if (titlePlayedRef.current === heroTitle) return
    const chars = el.querySelectorAll<HTMLElement>('[data-char]')
    if (chars.length === 0) return
    titlePlayedRef.current = heroTitle
    const scope = createScope({ root })
    const anim = scope.execute(() =>
      animate(chars, {
        opacity: [0, 1],
        translateY: [MOTION_PRESETS.apple.travelY, 0],
        duration: 480,
        delay: stagger(MOTION_PRESETS.apple.charStaggerMs),
        ease: MOTION_PRESETS.apple.spring(480),
      }),
    )
    const intro = Array.from(root.querySelectorAll<HTMLElement>('[data-hero-intro]'))
    const introAnim =
      intro.length > 0
        ? scope.execute(() =>
            animate(intro, {
              opacity: [0, 1],
              translateY: [MOTION_PRESETS.apple.travelY, 0],
              duration: 460,
              delay: stagger(MOTION_PRESETS.apple.staggerMs, { start: 160 }),
              ease: MOTION_PRESETS.apple.spring(460),
            }),
          )
        : null
    return () => {
      if (anim && typeof anim === 'object' && 'revert' in anim) {
        ;(anim as { revert: () => void }).revert()
      }
      if (introAnim && typeof introAnim === 'object' && 'revert' in introAnim) {
        ;(introAnim as { revert: () => void }).revert()
      }
      scope.revert()
      if (titlePlayedRef.current === heroTitle) titlePlayedRef.current = null
    }
  }, [heroTitle, reduced])

  // 赛季进度条 scaleX 生长（Anime.js 替代 CSS growx）。
  useEffect(() => {
    const el = progRef.current
    if (!el) return
    if (reduced) {
      el.style.transform = 'none'
      return
    }
    const anim = animate(el, {
      scaleX: [0, 1],
      duration: MOTION_PRESETS.apple.progressDuration,
      ease: MOTION_PRESETS.apple.spring(MOTION_PRESETS.apple.progressDuration),
    })
    return () => {
      anim.revert()
    }
  }, [completedPct, year, reduced])

  if (seasons.isLoading || races.isLoading) return <Loading />
  if (seasons.error) return <ErrorBox error={seasons.error} onRetry={() => seasons.refetch()} />
  if (races.error) return <ErrorBox error={races.error} onRetry={() => races.refetch()} />

  const layout = race ? trackLayout(race.circuit.id) : null
  const lengthKm = race ? LENGTH_KM_BY_CIRCUIT[race.circuit.id] : undefined
  const laps = race ? LAPS_BY_CIRCUIT[race.circuit.id] : undefined
  const corners = race?.circuit.corners
  const drsZones = race ? DRS_BY_CIRCUIT[race.circuit.id]?.length ?? 0 : 0
  const drsReady = hasDrs(race?.circuit.id ?? '')
  const podium = detail.data?.podium?.length ? detail.data.podium : last?.podium ?? []
  const resultRows: Result[] = lastResults.data ?? []
  const winnerRow = resultRows.find((r) => r.position === 1)
  const top = (standings.data ?? []).slice(0, 5)
  const driverLeader = standings.data?.[0]
  const teamLeader = constructors.data?.[0]

  const raceSession = race?.sessions?.find((s) => s.kind === 'race')
  const session = pick ? race?.sessions?.find((s) => new Date(s.startsAt).getTime() === pick.at) : undefined
  const sessionLabel = session ? SESSION_LABEL[session.kind] : '比赛'
  const tz = race?.circuit.timezone

  const raceWhen = race && raceSession
    ? tz
      ? `${formatInZone(raceSession.startsAt, tz)} ${zoneAbbr(tz, raceSession.startsAt)}`
      : `${formatLocal(raceSession.startsAt)} ${zoneAbbr(localTimeZone, raceSession.startsAt)}`
    : race
      ? formatLocalDay(race.date + 'T00:00:00Z')
      : ''
  const raceLocal = race && raceSession ? `（本地 ${formatLocal(raceSession.startsAt).split(' ')[1] ?? formatLocal(raceSession.startsAt)}）` : ''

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
    <div>
      <section className="grid items-center gap-8 min-[1100px]:grid-cols-2">
        <div ref={heroRef} className="min-w-0">
          <p className="kicker" data-hero-intro>
            <span className="mr-2 inline-block h-1.5 w-1.5 align-middle bg-f1-red" />
            {seasonComplete ? 'SEASON COMPLETE' : 'NEXT RACE'} · ROUND {race ? pad(race.round) : '—'}/{totalCount ? pad(totalCount) : '—'}
          </p>
          <h1 ref={titleRef} className="hero-title mt-4" aria-label={heroTitle}>
            {titleChars.map((ch, i) => (
              <span key={`${ch}-${i}`} data-char aria-hidden="true" className="inline-block">
                {ch === ' ' ? '\u00a0' : ch}
              </span>
            ))}
          </h1>
          {race && (
            <p className="sub mt-4" data-hero-intro>
              {race.season} 赛季 · 第 {race.round} 站 · {raceWhen}
              {raceLocal} · {zhCircuit(race.circuit.name)}
            </p>
          )}

          <div data-hero-intro>
          {race && pick ? (
            pick.at > now ? (
              <>
                <p className="kicker mt-8">距 {sessionLabel}</p>
                <div className="countdown mt-3">
                  {[
                    { v: countdown.d, l: '天' },
                    { v: countdown.h, l: '时' },
                    { v: countdown.m, l: '分' },
                    { v: countdown.s, l: '秒' },
                  ].map(({ v, l }) => (
                    <div key={l}>
                      <b>{pad(v)}</b>
                      <span>{l}</span>
                    </div>
                  ))}
                </div>
              </>
            ) : race.status === 'live' ? (
              <div className="mt-8 flex items-center gap-2 font-display text-sm tracking-[0.3em] text-f1-red">
                <span className="dot" /> LIVE
              </div>
            ) : (
              <p className="mt-8 text-sm text-muted">
                已结束 {Math.max(1, Math.floor((now - pick.at) / 86400000))} 天
              </p>
            )
          ) : (
            <p className="mt-8 text-sm text-muted">暂无可用赛程</p>
          )}
          </div>

          {race && (
            <div className="mt-2 flex flex-wrap items-center gap-3" data-hero-intro>
              <Link to={`/races/${race.season}/${race.round}`} className="btn">
                查看分站详情 →
              </Link>
              <CalendarExport
                season={race.season}
                races={list}
                label="加入日历"
                align="left"
                round={race.round}
              />
            </div>
          )}
        </div>

        <div className="min-w-0">
          <div className="map-box">
            <TrackMap2D
              path={layout?.path ?? FALLBACK_PATH}
              startAt={layout?.startAt}
              mode={mode}
              circuitId={race?.circuit.id}
              className="h-full w-full"
            />
          </div>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
            <div className="tabs mb-0 border-b-0">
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
                    className={`tab ${active ? 'active' : ''} ${disabled ? 'cursor-not-allowed opacity-40' : ''}`}
                  >
                    {m.label}
                  </button>
                )
              })}
            </div>
            <div className="map-meta m-0">
              <span>{lengthKm ? `${lengthKm} KM` : '—'}</span>
              <span>{corners ? `${corners} 弯` : '—'}</span>
              <span>{laps ? `${laps} 圈` : '—'}</span>
              <span>{tz ? zoneAbbr(tz) : '—'}</span>
              <span>DRS {drsZones ? `${drsZones} 段` : '—'}</span>
            </div>
          </div>
        </div>
      </section>

      <section ref={infoGridRef} className="mt-12 grid gap-8 md:grid-cols-3">
        <section className="min-w-0 border-t border-line pt-4">
          <div className="flex items-baseline justify-between gap-3">
            <h2 className="section-title">最近赛果</h2>
            {last && (
              <Link
                to={`/results?year=${last.season}&round=${last.round}&session=race`}
                className="more"
              >
                完整成绩 →
              </Link>
            )}
          </div>
          {last ? (
            <>
              <p className="sub mt-1 text-[12.5px]">
                {zhRaceName(last.name)} · {zhCircuit(last.circuit.name)} · {formatLocalDay(last.date + 'T00:00:00Z')} · 正赛
              </p>
              {podium.length ? (
                <ol className="plist mt-2">
                  {podium.map((entry) => {
                    const row = resultRows.find((r) => r.driverId === entry.driverId)
                    return (
                      <li key={entry.position}>
                        <span className="pos">P{entry.position}</span>
                        <span className="min-w-0">
                          {zhDriverName(entry.driverId, entry.name)}
                          <em className="tm">{zhTeam(entry.team)}</em>
                        </span>
                        <span className="val">
                          {formatRaceTime(row ?? { position: entry.position }, winnerRow)}
                        </span>
                      </li>
                    )
                  })}
                </ol>
              ) : (
                <p className="mt-4 text-sm text-muted">暂无完赛数据</p>
              )}
            </>
          ) : (
            <p className="mt-3 text-sm text-muted">暂无完赛数据</p>
          )}
        </section>

        <section className="min-w-0 border-t border-line pt-4">
          <div className="flex items-baseline justify-between gap-3">
            <h2 className="section-title">车手积分 Top 5</h2>
            <Link to="/standings" className="more">
              积分榜 →
            </Link>
          </div>
          {top.length ? (
            <ol className="plist mt-2">
              {top.map((entry) => (
                <li key={entry.driverId}>
                  <span className="pos">{pad(entry.position)}</span>
                  <span className="min-w-0">
                    {zhDriverName(entry.driverId, entry.name)}
                    <em className="tm">{zhTeam(entry.team ?? '')}</em>
                  </span>
                  <CountUp value={entry.points} className="val" />
                </li>
              ))}
            </ol>
          ) : (
            <p className="mt-4 text-sm text-muted">暂无积分数据</p>
          )}
        </section>

        <section className="min-w-0 border-t border-line pt-4">
          <div className="flex items-baseline justify-between gap-3">
            <h2 className="section-title">赛季进度</h2>
            <Link to="/races" className="more">
              完整赛历 →
            </Link>
          </div>
          <p className="sub mt-1 text-[12.5px]">
            {totalCount ? `${finishedCount} / ${totalCount} 站已完成` : '—'}
          </p>
          <div
            className="prog"
            role="progressbar"
            aria-valuenow={completedPct}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label="赛季进度"
          >
            <i ref={progRef} style={{ width: `${completedPct}%` }} />
          </div>
          <ul className="kv">
            <li>
              <span>车队榜首</span>
              <b className="min-w-0 truncate">{teamLeader ? zhTeam(teamLeader.name) : '—'}</b>
              <span className="val">
                {teamLeader ? <CountUp value={teamLeader.points} /> : '—'}
              </span>
            </li>
            <li>
              <span>车手榜首</span>
              <b className="min-w-0 truncate">
                {driverLeader ? zhDriverName(driverLeader.driverId, driverLeader.name) : '—'}
              </b>
              <span className="val">
                {driverLeader ? <CountUp value={driverLeader.points} /> : '—'}
              </span>
            </li>
          </ul>
        </section>
      </section>
    </div>
  )
}

export default Home
