import { useQuery } from '@tanstack/react-query'
import { api } from '../lib/api'
import { pickNearestRace } from '../lib/nearest'
import { useNow } from '../lib/useNow'
import {
  formatInZone,
  formatLocal,
  formatLocalDay,
  localTimeZone,
  relativeFromNow,
  zoneAbbr,
  zhDriverName,
  zhRaceName,
  zhTeam,
} from '../lib/format'

const STALE = 5 * 60_000

/** 顶部滚动信息条：只展示真实数据，缺失时显示 — */
export function Ticker() {
  const meta = useQuery({ queryKey: ['meta'], queryFn: api.meta, staleTime: STALE })
  const seasons = useQuery({ queryKey: ['seasons'], queryFn: api.seasons, staleTime: STALE })
  const year = seasons.data?.[0]
  const races = useQuery({
    queryKey: ['races', year],
    queryFn: () => api.races(year as number),
    enabled: typeof year === 'number',
    staleTime: STALE,
  })
  const drivers = useQuery({
    queryKey: ['standings', year],
    queryFn: () => api.driverStandings(year as number),
    enabled: typeof year === 'number',
    staleTime: STALE,
  })
  const teams = useQuery({
    queryKey: ['constructorStandings', year],
    queryFn: () => api.constructorStandings(year as number),
    enabled: typeof year === 'number',
    staleTime: STALE,
  })

  const list = races.data ?? []
  const finished = list.filter((r) => r.status === 'finished')
  const last = finished[finished.length - 1]
  const podiumWinner = last?.podium?.find((p) => p.position === 1)
  const lastResults = useQuery({
    queryKey: ['results', year, last?.round, 'race'],
    queryFn: () => api.results(year as number, last!.round, 'race'),
    enabled: typeof year === 'number' && Boolean(last) && !podiumWinner,
    staleTime: STALE,
  })
  const resultWinner = lastResults.data?.find((r) => r.position === 1)
  const now = useNow(30_000)
  const items: { key: string; label: string; text: string; accent?: boolean }[] = []

  if (list.length > 0) {
    const next = list.find((r) => r.status !== 'finished') ?? pickNearestRace(list)?.race ?? null
    if (next && next.status !== 'finished') {
      const session = next.sessions?.find((s) => s.kind === 'race')
      const tz = next.circuit.timezone
      let when = `${formatLocalDay(next.date + 'T00:00:00Z')} ${zoneAbbr(localTimeZone)}`
      if (session) {
        when = tz
          ? `${formatInZone(session.startsAt, tz)} ${zoneAbbr(tz, session.startsAt)}`
          : `${formatLocal(session.startsAt)} ${zoneAbbr(localTimeZone, session.startsAt)}`
      }
      items.push({ key: 'next', label: '下一站', text: `${zhRaceName(next.name)} · ${when}` })
    }

    if (last) {
      const winnerName = podiumWinner
        ? zhDriverName(podiumWinner.driverId, podiumWinner.name)
        : resultWinner
          ? zhDriverName(resultWinner.driverId, resultWinner.driverName)
          : '—'
      items.push({
        key: 'last',
        label: '上一站',
        text: `${zhRaceName(last.name)} · 冠军 ${winnerName}`,
      })
    }
    items.push({
      key: 'progress',
      label: '赛季',
      text: `${finished.length}/${list.length} 站${finished.length === list.length ? ' · 已结束' : ''}`,
    })
  }

  const dLeader = drivers.data?.[0]
  if (dLeader) {
    items.push({
      key: 'dlead',
      label: '领跑',
      text: `车手 ${zhDriverName(dLeader.driverId, dLeader.name)} ${dLeader.points}`,
    })
  }
  const cLeader = teams.data?.[0]
  if (cLeader) {
    items.push({ key: 'clead', label: '领跑', text: `车队 ${zhTeam(cLeader.name)} ${cLeader.points}` })
  }
  if (meta.data?.updatedAt) {
    items.push({ key: 'upd', label: '数据更新', text: relativeFromNow(meta.data.updatedAt, now) })
  }

  if (items.length === 0) return null

  return (
    <div className="ticker" role="region" aria-label="赛事滚动信息" tabIndex={0}>
      <div className="ticker-in">
        {[0, 1].map((copy) => (
          <div className="ticker-copy" key={copy} aria-hidden={copy === 1 || undefined}>
            {items.map((it) => (
              <span key={it.key}>
                <b>{it.label}</b> {it.text}
              </span>
            ))}
          </div>
        ))}
      </div>
    </div>
  )
}
