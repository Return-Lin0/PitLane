import { useQuery } from '@tanstack/react-query'
import { animate, createScope, stagger } from 'animejs'
import { useEffect, useMemo, useRef, type CSSProperties, type ReactNode } from 'react'
import { useSearchParams } from 'react-router-dom'
import { CountUp } from '../components/CountUp'
import { Empty, ErrorBox, Loading } from '../components/Feedback'
import { Headshot, TeamBadge } from '../components/Identity'
import { api } from '../lib/api'
import { zhDriverName, zhNationality, zhRaceName, zhTeam } from '../lib/format'
import { MOTION_PRESETS, useReducedMotion } from '../lib/motion'
import type { CompareResponse, CompareSide, RecentPoints } from '../lib/types'

type CompareType = 'drivers' | 'teams'

interface Option {
  id: string
  label: string
}

interface Metric {
  label: string
  value: (side: CompareSide) => number | null | undefined
  better: 'high' | 'low'
  decimals?: boolean
  average?: boolean
}

function parseType(v: string | null): CompareType {
  return v === 'teams' ? 'teams' : 'drivers'
}

function shortRound(name: string): string {
  return zhRaceName(name).replace(/\s*(?:大奖赛|Grand Prix)$/i, '')
}

function toNum(v: number | null | undefined): number | null {
  return typeof v === 'number' && Number.isFinite(v) ? v : null
}

function fmtNumber(v: number | null | undefined, decimals = false): string {
  if (v === null || v === undefined || !Number.isFinite(v)) return '—'
  return decimals ? v.toFixed(1) : Number.isInteger(v) ? String(v) : v.toFixed(1)
}

function betterSide(a: number | null, b: number | null, better: 'high' | 'low'): 'a' | 'b' | null {
  if (a === null || b === null || a === b) return null
  if (better === 'high') return a > b ? 'a' : 'b'
  return a < b ? 'a' : 'b'
}

function IdentityCard({ side, type }: { side: CompareSide; type: CompareType }) {
  const isDrivers = type === 'drivers'
  const name = isDrivers ? zhDriverName(side.id, side.name) : zhTeam(side.name)
  return (
    <article className="card flex items-start justify-between gap-3">
      <div className="flex min-w-0 items-center gap-3">
        {isDrivers ? (
          <Headshot id={side.id} name={name} size={56} />
        ) : (
          <TeamBadge id={side.id} name={name} size={48} />
        )}
        <div className="min-w-0">
          <div className="truncate text-[17px] font-semibold">{name}</div>
          <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[12px] text-muted">
            {isDrivers && side.teamName && (
              <span className="inline-flex items-center gap-1.5">
                <TeamBadge id={side.teamId} name={side.teamName} size={18} />
                {zhTeam(side.teamName)}
              </span>
            )}
            {isDrivers && side.code && <span className="font-mono">{side.code}</span>}
            {isDrivers && typeof side.number === 'number' && (
              <span className="font-mono">#{side.number}</span>
            )}
            {side.nationality && <span>{zhNationality(side.nationality)}</span>}
            {typeof side.position === 'number' && side.position > 0 && (
              <span className="font-mono">第 {side.position} 名</span>
            )}
          </div>
        </div>
      </div>
      <div className="shrink-0 text-right">
        <div className="kicker">POINTS</div>
        <div className="mt-1 font-mono text-[24px] font-semibold leading-none">
          <CountUp value={side.points} />
        </div>
      </div>
    </article>
  )
}

function RecentBar({
  side,
  name,
  roundLabel,
  points,
  participated,
  max,
}: {
  side: 'a' | 'b'
  name: string
  roundLabel: string
  points: number
  participated: boolean
  max: number
}) {
  const label = participated
    ? `${name} · ${roundLabel} · ${fmtNumber(points)} 分`
    : `${name} · ${roundLabel} · 未参赛`
  const height = participated && points > 0 ? Math.max(3, Math.round((points / max) * 110)) : 2
  return (
    <div className="cmp-col" role="img" aria-label={label} title={label}>
      <span className="cmp-val">{participated ? fmtNumber(points) : '—'}</span>
      <span className={`cmp-bar cmp-bar-${side} ${participated ? '' : 'off'}`} style={{ height }} />
    </div>
  )
}

function RecentChart({
  data,
  labelA,
  labelB,
}: {
  data: CompareResponse
  labelA: string
  labelB: string
}) {
  const { rounds, a, b } = data
  const chartRef = useRef<HTMLDivElement>(null)
  const reduced = useReducedMotion()
  const chartKey = `${a.id}:${b.id}:${a.points}:${b.points}:${
    Array.isArray(rounds) ? rounds.map((r) => r.round).join(',') : ''
  }`

  useEffect(() => {
    const root = chartRef.current
    if (!root || reduced) return
    const bars = Array.from(root.querySelectorAll<HTMLElement>('.cmp-bar'))
    if (bars.length === 0) return
    const scope = createScope({ root })
    scope.execute(() =>
      animate(bars, {
        scaleY: [0, 1],
        duration: MOTION_PRESETS.linear.barDuration,
        delay: stagger(MOTION_PRESETS.linear.staggerMs),
      ease: MOTION_PRESETS.linear.spring(MOTION_PRESETS.linear.barDuration),
      }),
    )
    return () => scope.revert()
  }, [chartKey, reduced])

  if (!Array.isArray(rounds) || rounds.length === 0) {
    return (
      <div>
        <h2 className="section-title text-[15px]">近 5 场积分</h2>
        <div className="mt-3">
          <Empty text="本赛季暂无已完赛分站" />
        </div>
      </div>
    )
  }
  const mapA = new Map<number, RecentPoints>((a.recent ?? []).map((r) => [r.round, r]))
  const mapB = new Map<number, RecentPoints>((b.recent ?? []).map((r) => [r.round, r]))
  const max = Math.max(
    1,
    ...rounds.flatMap((rd) => [
      mapA.get(rd.round)?.points ?? 0,
      mapB.get(rd.round)?.points ?? 0,
    ]),
  )
  return (
    <section className="panel p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="section-title text-[15px]">近 5 场积分</h2>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11.5px] text-muted">
          <span className="inline-flex items-center gap-1.5">
            <i className="cmp-legend cmp-legend-a" />
            {labelA}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <i className="cmp-legend cmp-legend-b" />
            {labelB}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <i className="cmp-legend cmp-legend-off" />
            未参赛
          </span>
        </div>
      </div>
      <div
        ref={chartRef}
        className="cmp-chart mt-4"
        style={{ '--cmp-cols': rounds.length } as CSSProperties}
      >
        {rounds.map((rd) => {
          const ra = mapA.get(rd.round)
          const rb = mapB.get(rd.round)
          const short = shortRound(rd.name)
          const roundLabel = `${short}（第 ${rd.round} 站）`
          return (
            <div key={rd.round} className="cmp-group">
              <div className="cmp-bars">
                <RecentBar
                  side="a"
                  name={labelA}
                  roundLabel={roundLabel}
                  points={ra?.points ?? 0}
                  participated={ra?.participated ?? false}
                  max={max}
                />
                <RecentBar
                  side="b"
                  name={labelB}
                  roundLabel={roundLabel}
                  points={rb?.points ?? 0}
                  participated={rb?.participated ?? false}
                  max={max}
                />
              </div>
              <div className="cmp-axis" title={rd.name}>
                <span className="font-mono">R{rd.round}</span>
                <span className="truncate">{short}</span>
              </div>
            </div>
          )
        })}
      </div>
    </section>
  )
}

function CompareResult({ data, type }: { data: CompareResponse; type: CompareType }) {
  const isDrivers = type === 'drivers'
  const { rounds, a, b } = data
  const labelA = isDrivers ? zhDriverName(a.id, a.name) : zhTeam(a.name)
  const labelB = isDrivers ? zhDriverName(b.id, b.name) : zhTeam(b.name)

  const recentSum = (side: CompareSide): number | null => {
    if (!Array.isArray(rounds) || rounds.length === 0) return null
    return (side.recent ?? []).reduce(
      (sum, r) => sum + (Number.isFinite(r.points) ? r.points : 0),
      0,
    )
  }

  const metrics: Metric[] = isDrivers
    ? [
        { label: '积分', value: (s) => s.points, better: 'high' },
        { label: '分站冠军', value: (s) => s.wins, better: 'high' },
        { label: '领奖台', value: (s) => s.podiums, better: 'high' },
        { label: '杆位', value: (s) => s.poles, better: 'high' },
        { label: '最快圈', value: (s) => s.fastestLaps, better: 'high' },
        { label: '平均发车顺位', value: (s) => s.avgGrid, better: 'low', decimals: true, average: true },
        { label: '平均完赛顺位', value: (s) => s.avgFinish, better: 'low', decimals: true, average: true },
        { label: '退赛', value: (s) => s.dnfs, better: 'low' },
        { label: '近 5 场积分', value: (s) => recentSum(s), better: 'high' },
      ]
    : [
        { label: '积分', value: (s) => s.points, better: 'high' },
        { label: '分站冠军', value: (s) => s.wins, better: 'high' },
        { label: '领奖台', value: (s) => s.podiums, better: 'high' },
        { label: '平均完赛顺位', value: (s) => s.avgFinish, better: 'low', decimals: true, average: true },
        { label: '退赛', value: (s) => s.dnfs, better: 'low' },
        { label: '近 5 场积分', value: (s) => recentSum(s), better: 'high' },
      ]

  return (
    <div className="mt-5 space-y-5">
      <div className="grid gap-3 md:grid-cols-2">
        <IdentityCard side={a} type={type} />
        <IdentityCard side={b} type={type} />
      </div>

      <section>
        <h2 className="section-title text-[15px]">指标对比</h2>
        <div className="table-wrap mt-3">
          <table className="tbl min-w-[460px]">
            <thead>
              <tr>
                <th scope="col" className="th w-[30%] whitespace-normal text-right">
                  {labelA}
                </th>
                <th scope="col" className="th w-[40%] text-center">
                  指标
                </th>
                <th scope="col" className="th w-[30%] whitespace-normal">
                  {labelB}
                </th>
              </tr>
            </thead>
            <tbody>
              {metrics.map((m) => {
                const av = toNum(m.value(a))
                const bv = toNum(m.value(b))
                const win = betterSide(av, bv, m.better)
                const arrow = m.better === 'high' ? '▲' : '▼'
                const cell = (side: 'a' | 'b', val: number | null, sample: number) => {
                  const won = win === side
                  return (
                    <td className={`td ${side === 'a' ? 'text-right' : ''}`}>
                      <div className={`font-mono ${won ? 'font-semibold text-f1-red' : ''}`}>
                        {fmtNumber(val, m.decimals)}
                        {won && (
                          <>
                            <span className="ml-1 text-[10px]" aria-hidden="true">
                              {arrow}
                            </span>
                            <span className="sr-only">更优</span>
                          </>
                        )}
                      </div>
                      {m.average && (
                        <div className="mt-0.5 text-[10px] font-normal text-dim">
                          基于 {sample} 场
                        </div>
                      )}
                    </td>
                  )
                }
                return (
                  <tr key={m.label}>
                    {cell('a', av, a.sampleRaces ?? 0)}
                    <td className="td text-center text-muted">{m.label}</td>
                    {cell('b', bv, b.sampleRaces ?? 0)}
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
        <p className="mt-2 text-[11px] text-dim">
          红色标记为指标更优的一方；平均顺位、退赛次数越低越好。缺失数据以 — 显示。
        </p>
      </section>

      <RecentChart data={data} labelA={labelA} labelB={labelB} />
    </div>
  )
}

export function Compare() {
  const [searchParams, setSearchParams] = useSearchParams()
  const seasons = useQuery({ queryKey: ['seasons'], queryFn: api.seasons })

  const type = parseType(searchParams.get('type'))
  const isDrivers = type === 'drivers'
  const rawSeasonStr = searchParams.get('season')
  const rawSeason =
    rawSeasonStr !== null && /^\d+$/.test(rawSeasonStr) ? Number(rawSeasonStr) : undefined
  const seasonList = seasons.data
  const season =
    seasonList && seasonList.length > 0
      ? rawSeason !== undefined && seasonList.includes(rawSeason)
        ? rawSeason
        : seasonList[0]
      : undefined

  const driversQuery = useQuery({
    queryKey: ['drivers', season],
    queryFn: () => api.drivers(season as number),
    enabled: isDrivers && season !== undefined,
  })
  const constructorsQuery = useQuery({
    queryKey: ['constructors', season],
    queryFn: () => api.constructors(season as number),
    enabled: !isDrivers && season !== undefined,
  })
  const optionsQuery = isDrivers ? driversQuery : constructorsQuery
  const options: Option[] = useMemo(() => {
    if (isDrivers) {
      return (driversQuery.data ?? []).map((d) => ({
        id: d.id,
        label: zhDriverName(d.id, `${d.firstName} ${d.lastName}`),
      }))
    }
    return (constructorsQuery.data ?? []).map((c) => ({
      id: c.id,
      label: zhTeam(c.name),
    }))
  }, [isDrivers, driversQuery.data, constructorsQuery.data])
  const optionIds = useMemo(() => new Set(options.map((o) => o.id)), [options])
  const optionsLoaded = optionsQuery.isSuccess
  const rawA = searchParams.get('a') ?? ''
  const rawB = searchParams.get('b') ?? ''
  const a = optionsLoaded && optionIds.has(rawA) ? rawA : ''
  const b = optionsLoaded && optionIds.has(rawB) ? rawB : ''
  const selectA = optionsLoaded ? a : rawA
  const selectB = optionsLoaded ? b : rawB

  // URL 归一化：补全 type/season；丢弃不在当季选项里的 a/b。
  useEffect(() => {
    if (seasons.isLoading) return
    const next = new URLSearchParams(searchParams)
    let changed = false
    if (searchParams.get('type') !== type) {
      next.set('type', type)
      changed = true
    }
    if (seasonList && seasonList.length > 0 && season !== undefined && rawSeason !== season) {
      next.set('season', String(season))
      next.delete('a')
      next.delete('b')
      changed = true
    }
    if (optionsLoaded) {
      if (rawA !== '' && !optionIds.has(rawA)) {
        next.delete('a')
        changed = true
      }
      if (rawB !== '' && !optionIds.has(rawB)) {
        next.delete('b')
        changed = true
      }
    }
    if (changed) setSearchParams(next, { replace: true })
  }, [
    seasons.isLoading,
    seasonList,
    season,
    rawSeason,
    type,
    searchParams,
    optionsLoaded,
    optionIds,
    rawA,
    rawB,
    setSearchParams,
  ])

  const updateParams = (fn: (p: URLSearchParams) => void) => {
    const next = new URLSearchParams(searchParams)
    fn(next)
    setSearchParams(next, { replace: true })
  }

  const handleType = (next: CompareType) => {
    if (next === type) return
    updateParams((p) => {
      p.set('type', next)
      if (season !== undefined) p.set('season', String(season))
      p.delete('a')
      p.delete('b')
    })
  }

  const handleSeason = (value: string) => {
    const n = Number(value)
    if (!Number.isFinite(n)) return
    updateParams((p) => {
      p.set('season', String(n))
      p.delete('a')
      p.delete('b')
    })
  }

  const handleA = (value: string) => {
    updateParams((p) => {
      if (value) p.set('a', value)
      else p.delete('a')
    })
  }

  const handleB = (value: string) => {
    updateParams((p) => {
      if (value) p.set('b', value)
      else p.delete('b')
    })
  }

  const sameSelection = a !== '' && b !== '' && a === b
  const canCompare =
    season !== undefined && optionsLoaded && a !== '' && b !== '' && !sameSelection

  const compare = useQuery({
    queryKey: ['compare', type, season, a, b],
    queryFn: () =>
      isDrivers
        ? api.compareDrivers(season as number, a, b)
        : api.compareTeams(season as number, a, b),
    enabled: canCompare,
  })

  if (seasons.isLoading) return <Loading />
  if (seasons.error) return <ErrorBox error={seasons.error} onRetry={() => seasons.refetch()} />

  const title = isDrivers ? '车手对比' : '车队对比'
  const subtitle = season
    ? `${season} 赛季 · ${isDrivers ? '选择两位车手并排比较' : '选择两支车队并排比较'}`
    : '选择赛季后开始对比'

  const labelA = isDrivers ? '车手 A' : '车队 A'
  const labelB = isDrivers ? '车手 B' : '车队 B'
  const placeholderA = isDrivers ? '选择车手 A' : '选择车队 A'
  const placeholderB = isDrivers ? '选择车手 B' : '选择车队 B'

  let body: ReactNode = null
  if (!seasonList || seasonList.length === 0) {
    body = (
      <div className="mt-5">
        <Empty text="暂无赛季数据" />
      </div>
    )
  } else if (optionsQuery.isLoading) {
    body = <Loading label={isDrivers ? '加载车手列表…' : '加载车队列表…'} />
  } else if (optionsQuery.error) {
    body = (
      <div className="mt-5">
        <ErrorBox error={optionsQuery.error} onRetry={() => optionsQuery.refetch()} />
      </div>
    )
  } else if (options.length === 0) {
    body = (
      <div className="mt-5">
        <Empty text={isDrivers ? '该赛季暂无车手数据' : '该赛季暂无车队数据'} />
      </div>
    )
  } else if (sameSelection) {
    body = (
      <div className="empty mt-5">
        <div>
          <div className="kicker">INVALID SELECTION</div>
          <div className="mt-2 text-[15px] font-medium text-ink">
            {isDrivers ? '请选择不同的车手' : '请选择不同的车队'}
          </div>
          <p className="mt-2 text-[13px] text-muted">
            A 和 B 不能是同一{isDrivers ? '位车手' : '支车队'}，请修改其中一个选择。
          </p>
        </div>
      </div>
    )
  } else if (a === '' || b === '') {
    const selectedId = a !== '' ? a : b !== '' ? b : ''
    const selectedLabel = options.find((o) => o.id === selectedId)?.label
    body = (
      <div className="empty mt-5">
        <div>
          <div className="text-[15px] font-medium text-ink">
            {selectedLabel
              ? `已选择 ${selectedLabel}，请继续选择另${isDrivers ? '一位车手' : '一支车队'}`
              : isDrivers
                ? '选择两位车手开始对比'
                : '选择两支车队开始对比'}
          </div>
          <p className="mt-2 max-w-md text-[13px] leading-relaxed text-muted">
            {selectedLabel
              ? '两侧都选定后会自动加载对比数据。'
              : isDrivers
                ? '从上方分别选择车手 A 和车手 B，将自动展示积分、分站冠军、领奖台等指标与近 5 场积分。'
                : '从上方分别选择车队 A 和车队 B，将自动展示积分、分站冠军、领奖台等指标与近 5 场积分。'}
          </p>
        </div>
      </div>
    )
  } else if (compare.isLoading) {
    body = <Loading label="正在加载对比数据…" />
  } else if (compare.error) {
    const msg = compare.error instanceof Error ? compare.error.message : ''
    body = msg.includes('暂无对比数据') ? (
      <div className="mt-5">
        <Empty text={msg} />
      </div>
    ) : (
      <div className="mt-5">
        <ErrorBox error={compare.error} onRetry={() => compare.refetch()} />
      </div>
    )
  } else if (compare.data) {
    const d = compare.data
    const validShape = d.type === type && d.a && d.b && Array.isArray(d.rounds)
    body = validShape ? (
      <CompareResult data={d} type={type} />
    ) : (
      <div className="mt-5">
        <Empty text="对比数据格式异常，请重新选择" />
      </div>
    )
  }

  return (
    <div>
      <div>
        <div className="kicker">COMPARE · 对比</div>
        <h1 className="page-title mt-2">{title}</h1>
        <p className="sub mt-2">{subtitle}</p>
      </div>

      <div className="tabs mt-5">
        <button
          type="button"
          aria-pressed={isDrivers}
          onClick={() => handleType('drivers')}
          className={`tab ${isDrivers ? 'active' : ''}`}
        >
          车手对比
        </button>
        <button
          type="button"
          aria-pressed={!isDrivers}
          onClick={() => handleType('teams')}
          className={`tab ${!isDrivers ? 'active' : ''}`}
        >
          车队对比
        </button>
      </div>

      <div className="flex flex-wrap items-end gap-3">
        <label className="flex min-w-0 flex-col gap-1 text-[11px] text-muted">
          赛季
          <select
            className="select"
            aria-label="赛季"
            value={season ?? ''}
            onChange={(e) => handleSeason(e.target.value)}
            disabled={!seasonList || seasonList.length === 0}
          >
            {season === undefined && <option value="">—</option>}
            {(seasonList ?? []).map((y) => (
              <option key={y} value={y}>
                {y} 赛季
              </option>
            ))}
          </select>
        </label>
        <label className="flex min-w-0 flex-col gap-1 text-[11px] text-muted">
          {labelA}
          <select
            className="select min-w-[140px] max-w-full"
            aria-label={labelA}
            value={selectA}
            onChange={(e) => handleA(e.target.value)}
            disabled={!optionsLoaded || options.length === 0}
          >
            <option value="">{placeholderA}</option>
            {options.map((o) => (
              <option key={o.id} value={o.id} disabled={o.id === b}>
                {o.label}
              </option>
            ))}
          </select>
        </label>
        <label className="flex min-w-0 flex-col gap-1 text-[11px] text-muted">
          {labelB}
          <select
            className="select min-w-[140px] max-w-full"
            aria-label={labelB}
            value={selectB}
            onChange={(e) => handleB(e.target.value)}
            disabled={!optionsLoaded || options.length === 0}
          >
            <option value="">{placeholderB}</option>
            {options.map((o) => (
              <option key={o.id} value={o.id} disabled={o.id === a}>
                {o.label}
              </option>
            ))}
          </select>
        </label>
      </div>

      {body}
    </div>
  )
}
