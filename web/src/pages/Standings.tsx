import { useQuery } from '@tanstack/react-query'
import { useEffect, useMemo, useRef, useState } from 'react'
import { animate, createScope, stagger } from 'animejs'
import { Link } from 'react-router-dom'
import { BoardDataTable, type BoardColumn, type BoardSort } from '../components/BoardDataTable'
import { Empty, ErrorBox, Loading } from '../components/Feedback'
import { ShareCardDialog } from '../components/ShareCardDialog'
import { StarButton } from '../components/StarButton'
import { api } from '../lib/api'
import { useFollow } from '../lib/follow'
import { MOTION_PRESETS, useFlipList, useReducedMotion } from '../lib/motion'
import { zhDriverName, zhTeam } from '../lib/format'
import type { ConstructorStanding, DriverStanding } from '../lib/types'

type Tab = 'drivers' | 'constructors'

function compareDrivers(a: DriverStanding, b: DriverStanding, sort: BoardSort): number {
  let diff = 0
  switch (sort.id) {
    case 'position':
      diff = a.position - b.position
      break
    case 'name':
      diff = zhDriverName(a.driverId, a.name).localeCompare(zhDriverName(b.driverId, b.name), 'zh-Hans-CN')
      break
    case 'team':
      diff = zhTeam(a.team).localeCompare(zhTeam(b.team), 'zh-Hans-CN')
      break
    case 'wins':
      diff = a.wins - b.wins
      break
    case 'points':
      diff = a.points - b.points
      break
  }
  if (diff === 0) return a.position - b.position
  return sort.dir === 'asc' ? diff : -diff
}

function compareConstructors(a: ConstructorStanding, b: ConstructorStanding, sort: BoardSort): number {
  let diff = 0
  switch (sort.id) {
    case 'position':
      diff = a.position - b.position
      break
    case 'name':
      diff = zhTeam(a.name).localeCompare(zhTeam(b.name), 'zh-Hans-CN')
      break
    case 'wins':
      diff = a.wins - b.wins
      break
    case 'points':
      diff = a.points - b.points
      break
  }
  if (diff === 0) return a.position - b.position
  return sort.dir === 'asc' ? diff : -diff
}

export function Standings() {
  const seasons = useQuery({ queryKey: ['seasons'], queryFn: api.seasons })
  const [tab, setTab] = useState<Tab>('drivers')
  const [selected, setSelected] = useState<number | null>(null)
  const [onlyFollowed, setOnlyFollowed] = useState(false)
  const [query, setQuery] = useState('')
  const [sort, setSort] = useState<BoardSort | null>(null)
  const [shareOpen, setShareOpen] = useState(false)
  const [shareGenerating, setShareGenerating] = useState(false)
  const [shareOrigin, setShareOrigin] = useState<DOMRect | null>(null)
  const shareBtnRef = useRef<HTMLButtonElement>(null)
  const year = selected ?? seasons.data?.[0]
  const driverFollow = useFollow('drivers')
  const teamFollow = useFollow('teams')
  const reduced = useReducedMotion()
  const orderKey = `${tab}:${year ?? 'none'}:${onlyFollowed}:${[...driverFollow.ids].join(',')}:${[...teamFollow.ids].join(',')}`
  const tableRef = useFlipList<HTMLTableElement>(orderKey)

  const drivers = useQuery({
    queryKey: ['driverStandings', year],
    queryFn: () => api.driverStandings(year as number),
    enabled: year !== undefined && tab === 'drivers',
  })

  const constructors = useQuery({
    queryKey: ['constructorStandings', year],
    queryFn: () => api.constructorStandings(year as number),
    enabled: year !== undefined && tab === 'constructors',
  })

  useEffect(() => {
    setShareOpen(false)
    setQuery('')
    setSort(null)
  }, [tab, year])

  const driverList = drivers.data ?? []
  const teamList = constructors.data ?? []
  // 分享弹层的 effect 依赖 standingsRows 的引用：用 memo 固定引用，避免父组件重渲染时反复重建分享图。
  const shareRows = useMemo(() => driverList.slice(0, 5), [driverList])
  const driverVisible = onlyFollowed
    ? driverList.filter((d) => driverFollow.isFollowed(d.driverId))
    : [...driverList].sort(
        (a, b) =>
          Number(driverFollow.isFollowed(b.driverId)) - Number(driverFollow.isFollowed(a.driverId)),
      )
  const teamVisible = onlyFollowed
    ? teamList.filter((c) => teamFollow.isFollowed(c.teamId))
    : [...teamList].sort(
        (a, b) =>
          Number(teamFollow.isFollowed(b.teamId)) - Number(teamFollow.isFollowed(a.teamId)),
      )
  const visibleCount = tab === 'drivers' ? driverVisible.length : teamVisible.length

  useEffect(() => {
    const table = tableRef.current
    if (!table) return
    const bars = Array.from(table.querySelectorAll<HTMLElement>('.ptb i'))
    if (bars.length === 0) return
    if (reduced) {
      for (const bar of bars) bar.style.transform = 'none'
      return
    }
    const scope = createScope({ root: table })
    const anim = scope.execute(() =>
      animate(bars, {
        scaleX: [0, 1],
        duration: MOTION_PRESETS.apple.barDuration,
        delay: stagger(16),
        ease: MOTION_PRESETS.apple.spring(MOTION_PRESETS.apple.barDuration),
      }),
    )
    return () => {
      if (anim && typeof anim === 'object' && 'revert' in anim) {
        ;(anim as { revert: () => void }).revert()
      }
      scope.revert()
    }
  }, [tab, year, visibleCount, reduced, tableRef])

  if (seasons.isLoading) return <Loading />
  if (seasons.error) return <ErrorBox error={seasons.error} onRetry={() => seasons.refetch()} />

  const rows = tab === 'drivers' ? drivers : constructors
  const base = tab === 'drivers' ? driverList : teamList
  const maxPoints = Math.max(1, ...base.map((r) => r.points))

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="kicker">STANDINGS · 积分榜</div>
          <h1 className="page-title mt-2">积分榜</h1>
          <p className="sub mt-2">{year ? `${year} 赛季` : '—'}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {tab === 'drivers' && (
            <button
              ref={shareBtnRef}
              type="button"
              className="btn"
              disabled={shareGenerating || drivers.isLoading || driverList.length === 0}
              onClick={() => {
                setShareOrigin(shareBtnRef.current?.getBoundingClientRect() ?? null)
                setShareOpen(true)
              }}
            >
              {shareGenerating ? '生成中…' : '生成分享图'}
            </button>
          )}
          <button
            type="button"
            aria-pressed={onlyFollowed}
            onClick={() => setOnlyFollowed((v) => !v)}
            className={`chip ${onlyFollowed ? 'on' : ''}`}
          >
            仅看关注
          </button>
            <select
              className="select"
              aria-label="选择赛季"
              value={year ?? ''}
              onChange={(e) => {
                setSelected(Number(e.target.value))
                setQuery('')
                setSort(null)
              }}
          >
            {(seasons.data ?? []).map((y) => (
              <option key={y} value={y}>
                {y} 赛季
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="tabs mt-5">
        {[
          { key: 'drivers' as const, label: '车手' },
          { key: 'constructors' as const, label: '车队' },
        ].map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => {
              if (t.key !== tab) {
                setTab(t.key)
                setQuery('')
                setSort(null)
              }
            }}
            className={`tab ${tab === t.key ? 'active' : ''}`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {rows.isLoading && <Loading />}
      {rows.error && <ErrorBox error={rows.error} onRetry={() => rows.refetch()} />}
      {rows.data && base.length === 0 && <Empty text="该赛季暂无积分数据" />}
      {rows.data && base.length > 0 && visibleCount === 0 && (
        <Empty
          text={
            tab === 'drivers'
              ? '还没有关注的车手，点击星标即可关注'
              : '还没有关注的车队，点击星标即可关注'
          }
        />
      )}

      {visibleCount > 0 && (() => {
        const q = query.trim().toLowerCase()
        const driverMatched = q
          ? driverVisible.filter((d) =>
              [
                zhDriverName(d.driverId, d.name),
                d.name,
                zhTeam(d.team),
                d.team ?? '',
                d.driverId,
              ].some((s) => s.toLowerCase().includes(q)),
            )
          : driverVisible
        const driverOrdered = sort ? [...driverMatched].sort((a, b) => compareDrivers(a, b, sort)) : driverMatched
        const teamMatched = q
          ? teamVisible.filter((c) =>
              [zhTeam(c.name), c.name, c.teamId].some((s) => s.toLowerCase().includes(q)),
            )
          : teamVisible
        const teamOrdered = sort ? [...teamMatched].sort((a, b) => compareConstructors(a, b, sort)) : teamMatched

        const handleSort = (id: string, initialDir: 'asc' | 'desc') => {
          setSort((cur) => {
            if (!cur || cur.id !== id) return { id, dir: initialDir }
            if (cur.dir === initialDir) return { id, dir: initialDir === 'asc' ? 'desc' : 'asc' }
            return null
          })
        }
        const reset = () => {
          setQuery('')
          setSort(null)
        }

        const driverColumns: BoardColumn<DriverStanding>[] = [
          {
            id: 'position',
            label: '名次',
            sticky: true,
            sortable: true,
            sortInitial: 'asc',
            cellClassName: 'font-mono text-muted',
            render: (d) => d.position,
          },
          {
            id: 'name',
            label: '车手',
            sortable: true,
            sortInitial: 'asc',
            cellClassName: 'font-medium',
            render: (d) => (
              <div className="flex items-center gap-1">
                <StarButton kind="drivers" id={d.driverId} label={zhDriverName(d.driverId, d.name)} />
                <Link to={`/drivers/${d.driverId}`} className="hover:text-f1-red">
                  {zhDriverName(d.driverId, d.name)}
                </Link>
              </div>
            ),
          },
          {
            id: 'team',
            label: '车队',
            sortable: true,
            sortInitial: 'asc',
            cellClassName: 'text-muted',
            render: (d) => zhTeam(d.team),
          },
          {
            id: 'wins',
            label: '胜场',
            align: 'right',
            sortable: true,
            sortInitial: 'desc',
            cellClassName: 'font-mono',
            render: (d) => d.wins,
          },
          {
            id: 'points',
            label: '积分',
            headerClassName: 'w-40',
            sortable: true,
            sortInitial: 'desc',
            render: (d) => (
              <div className="flex items-center gap-2">
                <span className="ptb">
                  <i style={{ width: `${(d.points / maxPoints) * 100}%` }} />
                </span>
                <span className="w-10 text-right font-mono font-medium">{d.points}</span>
              </div>
            ),
          },
        ]

        const teamColumns: BoardColumn<ConstructorStanding>[] = [
          {
            id: 'position',
            label: '名次',
            sticky: true,
            sortable: true,
            sortInitial: 'asc',
            cellClassName: 'font-mono text-muted',
            render: (c) => c.position,
          },
          {
            id: 'name',
            label: '车队',
            sortable: true,
            sortInitial: 'asc',
            cellClassName: 'font-medium',
            render: (c) => (
              <div className="flex items-center gap-1">
                <StarButton kind="teams" id={c.teamId} label={zhTeam(c.name)} />
                <Link to={`/teams/${c.teamId}`} className="hover:text-f1-red">
                  {zhTeam(c.name)}
                </Link>
              </div>
            ),
          },
          {
            id: 'wins',
            label: '胜场',
            align: 'right',
            sortable: true,
            sortInitial: 'desc',
            cellClassName: 'font-mono',
            render: (c) => c.wins,
          },
          {
            id: 'points',
            label: '积分',
            headerClassName: 'w-40',
            sortable: true,
            sortInitial: 'desc',
            render: (c) => (
              <div className="flex items-center gap-2">
                <span className="ptb">
                  <i style={{ width: `${(c.points / maxPoints) * 100}%` }} />
                </span>
                <span className="w-10 text-right font-mono font-medium">{c.points}</span>
              </div>
            ),
          },
        ]

        return tab === 'drivers' ? (
          <BoardDataTable
            columns={driverColumns}
            rows={driverOrdered}
            rowKey={(d) => d.driverId}
            rowAttrs={(d) => ({ 'data-flip-id': `d-${d.driverId}` })}
            query={query}
            onQueryChange={setQuery}
            placeholder="搜索车手或车队"
            sort={sort}
            onSort={handleSort}
            onReset={reset}
            filteredCount={driverOrdered.length}
            totalCount={driverVisible.length}
            emptyText="没有匹配的车手"
            tableRef={tableRef}
            tableClassName="tbl min-w-[560px]"
            ariaLabel="车手积分榜"
          />
        ) : (
          <BoardDataTable
            columns={teamColumns}
            rows={teamOrdered}
            rowKey={(c) => c.teamId}
            rowAttrs={(c) => ({ 'data-flip-id': `t-${c.teamId}` })}
            query={query}
            onQueryChange={setQuery}
            placeholder="搜索车队"
            sort={sort}
            onSort={handleSort}
            onReset={reset}
            filteredCount={teamOrdered.length}
            totalCount={teamVisible.length}
            emptyText="没有匹配的车队"
            tableRef={tableRef}
            tableClassName="tbl min-w-[560px]"
            ariaLabel="车队积分榜"
          />
        )
      })()}

      <ShareCardDialog
        open={shareOpen}
        onClose={() => setShareOpen(false)}
        kind="standings"
        season={Number(year)}
        standingsRows={shareRows}
        onGeneratingChange={setShareGenerating}
        originRect={shareOrigin}
      />
    </div>
  )
}
