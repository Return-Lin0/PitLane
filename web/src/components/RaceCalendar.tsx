import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { formatLocalDay, zhCircuit, zhRaceName } from '../lib/format'
import type { Race } from '../lib/types'
import { Empty } from './Feedback'
import { RaceCard } from './RaceCard'

const WEEKDAYS = ['一', '二', '三', '四', '五', '六', '日']

const STATUS_LABEL: Record<string, string> = {
  upcoming: '待开赛',
  live: '进行中',
  finished: '已结束',
}

function dateParts(date: string): { y: number; m: number; d: number } | null {
  const parts = date.split('-').map(Number)
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) return null
  return { y: parts[0], m: parts[1], d: parts[2] }
}

function monthOf(date: string): number | null {
  const p = dateParts(date)
  if (!p || p.m < 1 || p.m > 12) return null
  return p.m - 1
}

function defaultMonthFor(races: Race[]): number {
  if (races.length === 0) return new Date().getMonth()
  const byDate = (a: Race, b: Race) => a.date.localeCompare(b.date)
  const active = races
    .filter((r) => r.status === 'upcoming' || r.status === 'live')
    .sort(byDate)
  if (active.length > 0) {
    const m = monthOf(active[0].date)
    if (m !== null) return m
  }
  const finished = races
    .filter((r) => r.status === 'finished')
    .sort((a, b) => b.date.localeCompare(a.date))
  if (finished.length > 0) {
    const m = monthOf(finished[0].date)
    if (m !== null) return m
  }
  const m = monthOf(races[0].date)
  return m ?? new Date().getMonth()
}

function cellDateKey(year: number, month: number, day: number): string {
  return `${year}-${month + 1}-${day}`
}

export function RaceCalendar({ races, year }: { races: Race[]; year: number }) {
  const [month, setMonth] = useState(() => defaultMonthFor(races))

  useEffect(() => {
    setMonth(defaultMonthFor(races))
  }, [year, races])

  const racesByDate = useMemo(() => {
    const map = new Map<string, Race[]>()
    for (const race of races) {
      const p = dateParts(race.date)
      if (!p) continue
      const key = cellDateKey(p.y, p.m - 1, p.d)
      const list = map.get(key) ?? []
      list.push(race)
      map.set(key, list)
    }
    for (const list of map.values()) {
      list.sort((a, b) => a.round - b.round)
    }
    return map
  }, [races])

  const monthEvents = useMemo(
    () =>
      races
        .filter((r) => {
          const p = dateParts(r.date)
          return p !== null && p.y === year && p.m === month + 1
        })
        .sort((a, b) => a.date.localeCompare(b.date) || a.round - b.round),
    [races, year, month],
  )

  if (races.length === 0) return <Empty text="暂无赛历" />

  const firstWeekdayOffset = (new Date(year, month, 1).getDay() + 6) % 7
  const daysInMonth = new Date(year, month + 1, 0).getDate()
  const cells = Array.from({ length: 42 }, (_, i) => {
    const day = i - firstWeekdayOffset + 1
    return day >= 1 && day <= daysInMonth ? day : null
  })

  return (
    <div>
      <div className="panel p-2 sm:p-5">
        <div className="race-cal-head">
          <div>
            <div className="kicker">CALENDAR · 月历</div>
            <h2 className="race-cal-title mt-1">
              {year} 年 {month + 1} 月
            </h2>
          </div>
          <div className="race-cal-nav">
            <button
              type="button"
              className="chip race-cal-nav-btn"
              aria-label="上一月"
              disabled={month === 0}
              onClick={() => setMonth((m) => Math.max(0, m - 1))}
            >
              <span aria-hidden="true">‹</span>
            </button>
            <button
              type="button"
              className="chip race-cal-nav-btn"
              aria-label="下一月"
              disabled={month === 11}
              onClick={() => setMonth((m) => Math.min(11, m + 1))}
            >
              <span aria-hidden="true">›</span>
            </button>
          </div>
        </div>

        <div className="race-cal-weekdays" aria-hidden="true">
          {WEEKDAYS.map((d) => (
            <div key={d} className="race-cal-weekday">
              {d}
            </div>
          ))}
        </div>

        <div className="race-cal-grid" aria-label={`${year} 年 ${month + 1} 月赛历`}>
          {cells.map((day, idx) => {
            if (day === null) {
              return <div key={`blank-${idx}`} className="race-cal-cell is-blank" aria-hidden="true" />
            }
            const key = cellDateKey(year, month, day)
            const dayRaces = racesByDate.get(key) ?? []
            return (
              <div key={key} className="race-cal-cell">
                <div className="race-cal-day">{day}</div>
                {dayRaces.length > 0 && (
                  <div className="race-cal-events">
                    {dayRaces.map((race) => {
                      const statusLabel = STATUS_LABEL[race.status] ?? race.status
                      return (
                        <Link
                          key={race.round}
                          to={`/races/${race.season}/${race.round}`}
                          className={`race-cal-event status-${race.status}`}
                          aria-label={`${formatLocalDay(race.date + 'T00:00:00Z')} 第 ${race.round} 站 ${zhRaceName(race.name)}（${statusLabel}）`}
                          title={`${zhRaceName(race.name)} · ${zhCircuit(race.circuit.name)}`}
                        >
                          <span className="race-cal-dot" aria-hidden="true" />
                          <span className="race-cal-event-text">
                            <span className="race-cal-event-round">R{race.round}</span>
                            <span className="race-cal-event-name">{zhRaceName(race.name)}</span>
                          </span>
                        </Link>
                      )
                    })}
                  </div>
                )}
              </div>
            )
          })}
        </div>
      </div>

      <div className="mt-6">
        <div className="flex items-center justify-between gap-3">
          <h2 className="race-cal-month-heading">本月赛程</h2>
          <span className="text-[12px] text-muted">共 {monthEvents.length} 站</span>
        </div>
        {monthEvents.length === 0 ? (
          <Empty text="本月暂无赛事" />
        ) : (
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            {monthEvents.map((race) => (
              <RaceCard key={race.round} race={race} />
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
