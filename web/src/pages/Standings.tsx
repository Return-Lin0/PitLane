import { useQuery } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Empty, ErrorBox, Loading } from '../components/Feedback'
import { ShareCardDialog } from '../components/ShareCardDialog'
import { StarButton } from '../components/StarButton'
import { api } from '../lib/api'
import { useFollow } from '../lib/follow'
import { zhDriverName, zhTeam } from '../lib/format'

type Tab = 'drivers' | 'constructors'

export function Standings() {
  const seasons = useQuery({ queryKey: ['seasons'], queryFn: api.seasons })
  const [tab, setTab] = useState<Tab>('drivers')
  const [selected, setSelected] = useState<number | null>(null)
  const [onlyFollowed, setOnlyFollowed] = useState(false)
  const [shareOpen, setShareOpen] = useState(false)
  const [shareGenerating, setShareGenerating] = useState(false)
  const year = selected ?? seasons.data?.[0]
  const driverFollow = useFollow('drivers')
  const teamFollow = useFollow('teams')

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
  }, [tab, year])

  if (seasons.isLoading) return <Loading />
  if (seasons.error) return <ErrorBox error={seasons.error} onRetry={() => seasons.refetch()} />

  const rows = tab === 'drivers' ? drivers : constructors
  const driverList = drivers.data ?? []
  const teamList = constructors.data ?? []
  const base = tab === 'drivers' ? driverList : teamList
  const maxPoints = Math.max(1, ...base.map((r) => r.points))

  // 已关注置顶（稳定排序保持原顺序）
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
              type="button"
              className="btn"
              disabled={shareGenerating || drivers.isLoading || driverList.length === 0}
              onClick={() => setShareOpen(true)}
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
            onChange={(e) => setSelected(Number(e.target.value))}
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
            onClick={() => setTab(t.key)}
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

      {visibleCount > 0 && (
        <div className="table-wrap">
          <table className="tbl min-w-[560px]">
            <thead>
              <tr>
                <th className="th sticky left-0 z-20 bg-surface">名次</th>
                <th className="th">{tab === 'drivers' ? '车手' : '车队'}</th>
                {tab === 'drivers' && <th className="th">车队</th>}
                <th className="th text-right">胜场</th>
                <th className="th w-40">积分</th>
              </tr>
            </thead>
            <tbody>
              {tab === 'drivers'
                ? driverVisible.map((d) => (
                    <tr key={d.driverId}>
                      <td className="td sticky left-0 z-10 bg-surface font-mono text-muted">
                        {d.position}
                      </td>
                      <td className="td font-medium">
                        <div className="flex items-center gap-1">
                          <StarButton
                            kind="drivers"
                            id={d.driverId}
                            label={zhDriverName(d.driverId, d.name)}
                          />
                          <Link to={`/drivers/${d.driverId}`} className="hover:text-f1-red">
                            {zhDriverName(d.driverId, d.name)}
                          </Link>
                        </div>
                      </td>
                      <td className="td text-muted">{zhTeam(d.team)}</td>
                      <td className="td text-right font-mono">{d.wins}</td>
                      <td className="td">
                        <div className="flex items-center gap-2">
                          <span className="ptb">
                            <i style={{ width: `${(d.points / maxPoints) * 100}%` }} />
                          </span>
                          <span className="w-10 text-right font-mono font-medium">{d.points}</span>
                        </div>
                      </td>
                    </tr>
                  ))
                : teamVisible.map((c) => (
                    <tr key={c.teamId}>
                      <td className="td sticky left-0 z-10 bg-surface font-mono text-muted">
                        {c.position}
                      </td>
                      <td className="td font-medium">
                        <div className="flex items-center gap-1">
                          <StarButton kind="teams" id={c.teamId} label={zhTeam(c.name)} />
                          <Link to={`/teams/${c.teamId}`} className="hover:text-f1-red">
                            {zhTeam(c.name)}
                          </Link>
                        </div>
                      </td>
                      <td className="td text-right font-mono">{c.wins}</td>
                      <td className="td">
                        <div className="flex items-center gap-2">
                          <span className="ptb">
                            <i style={{ width: `${(c.points / maxPoints) * 100}%` }} />
                          </span>
                          <span className="w-10 text-right font-mono font-medium">{c.points}</span>
                        </div>
                      </td>
                    </tr>
                  ))}
            </tbody>
          </table>
        </div>
      )}

      <ShareCardDialog
        open={shareOpen}
        onClose={() => setShareOpen(false)}
        kind="standings"
        season={Number(year)}
        standingsRows={driverList.slice(0, 5)}
        onGeneratingChange={setShareGenerating}
      />
    </div>
  )
}
