import { formatInZone, localTimeZone, zhCircuit, zhRaceName, zoneAbbr } from './format'
import { SESSION_LABEL, type Race, type Session } from './types'

export type IcsRange = 'all' | 'next3' | 'race'

export interface IcsEventInput {
  season: number
  round: number
  race: Race
  session: Session
}

export interface IcsRangeResult {
  filename: string
  title: string
  subtitle: string
  contentSummary: string
  scopeText: string
  downloadLabel: string
  events: IcsEventInput[]
  raceCount: number
  eventCount: number
  ics: string
}

const CAL_KINDS: Session['kind'][] = ['qualifying', 'race']
const DURATION_MS: Record<'qualifying' | 'race', number> = {
  qualifying: 60 * 60 * 1000,
  race: 2 * 60 * 60 * 1000,
}

const encoder = new TextEncoder()

function pad2(n: number): string {
  return String(n).padStart(2, '0')
}

/** UTC 时间：YYYYMMDDTHHMMSSZ */
function toUtc(value: Date | string): string {
  const date = value instanceof Date ? value : new Date(value)
  return date.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z')
}

/** RFC 5545 TEXT 转义 */
export function escapeIcsText(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r\n|\r|\n/g, '\\n')
}

/** RFC 5545 折行：每行 ≤75 字节（UTF-8），续行以单个空格开头 */
export function foldIcsLine(line: string): string {
  if (encoder.encode(line).length <= 75) return line
  const chunks: string[] = []
  let current = ''
  let bytes = 0
  for (const ch of line) {
    const b = encoder.encode(ch).length
    if (bytes + b > 75) {
      chunks.push(current)
      current = ' ' + ch
      bytes = 1 + b
    } else {
      current += ch
      bytes += b
    }
  }
  if (current) chunks.push(current)
  return chunks.join('\r\n')
}

function finalize(lines: string[]): string {
  return lines.map(foldIcsLine).join('\r\n') + '\r\n'
}

function validDate(value: string | undefined): boolean {
  if (!value) return false
  return Number.isFinite(new Date(value).getTime())
}

function hasCalSession(race: Race, now: Date): boolean {
  return (race.sessions ?? []).some(
    (s) => CAL_KINDS.includes(s.kind) && validDate(s.startsAt) && new Date(s.startsAt).getTime() > now.getTime(),
  )
}

function sortedCalSessions(race: Race): Session[] {
  return (race.sessions ?? [])
    .filter((s) => CAL_KINDS.includes(s.kind) && validDate(s.startsAt))
    .sort((a, b) => CAL_KINDS.indexOf(a.kind) - CAL_KINDS.indexOf(b.kind))
}

function buildEventLines(event: IcsEventInput, stamp: string): string[] {
  const { season, round, race, session } = event
  const start = new Date(session.startsAt)
  const duration = DURATION_MS[session.kind as 'qualifying' | 'race'] ?? 60 * 60 * 1000
  const explicitEnd = (session as Session & { endsAt?: string }).endsAt
  const end =
    explicitEnd && validDate(explicitEnd) && new Date(explicitEnd).getTime() > start.getTime()
      ? new Date(explicitEnd)
      : new Date(start.getTime() + duration)

  const tz = race.circuit.timezone || localTimeZone
  const local = `${formatInZone(session.startsAt, tz)} ${zoneAbbr(tz, session.startsAt)}`
  const description = [
    `F1 ${season} 赛季 · 第 ${round} 站 · ${zhRaceName(race.name)}`,
    `赛道：${zhCircuit(race.circuit.name)}, ${race.circuit.locality}`,
    `节次：${SESSION_LABEL[session.kind]}`,
    `当地时间：${local}`,
    '范围：仅含正赛与排位',
  ].join('\n')

  return [
    'BEGIN:VEVENT',
    `UID:pitlane-${season}-r${round}-${session.kind}@pitlane`,
    `DTSTAMP:${stamp}`,
    `DTSTART:${toUtc(start)}`,
    `DTEND:${toUtc(end)}`,
    `SUMMARY:${escapeIcsText(`F1 ${zhRaceName(race.name)} · ${SESSION_LABEL[session.kind]}`)}`,
    `DESCRIPTION:${escapeIcsText(description)}`,
    `LOCATION:${escapeIcsText(`${zhCircuit(race.circuit.name)}, ${race.circuit.locality}`)}`,
    'END:VEVENT',
  ]
}

export function buildIcs(
  range: IcsRange,
  season: number,
  races: Race[],
  now: Date = new Date(),
  targetRound?: number,
): IcsRangeResult {
  const sorted = [...races].sort((a, b) => a.round - b.round)

  let selected: Race[]
  if (range === 'all') {
    selected = sorted
  } else if (range === 'next3') {
    selected = sorted.filter((race) => hasCalSession(race, now)).slice(0, 3)
  } else {
    selected = sorted.filter((race) => race.round === targetRound)
  }

  const events: IcsEventInput[] = selected.flatMap((race) =>
    sortedCalSessions(race).map((session) => ({
      season,
      round: race.round,
      race,
      session,
    })),
  )

  const stamp = toUtc(now)
  const lines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//PIT LANE//F1 Calendar//ZH',
    'CALSCALE:GREGORIAN',
    `X-WR-CALNAME:${escapeIcsText(`F1 ${season} 赛季`)}`,
    'X-WR-TIMEZONE:UTC',
  ]
  for (const event of events) lines.push(...buildEventLines(event, stamp))
  lines.push('END:VCALENDAR')

  const raceCount = selected.length
  const eventCount = events.length
  const targetName = selected[0] ? zhRaceName(selected[0].name) : `第 ${targetRound ?? ''} 站`

  const filename =
    range === 'all'
      ? `pitlane-${season}-all.ics`
      : range === 'next3'
        ? `pitlane-${season}-next3.ics`
        : `pitlane-${season}-r${targetRound ?? selected[0]?.round ?? 0}.ics`

  const title =
    range === 'all'
      ? `导出 ${season} 全季日历`
      : range === 'next3'
        ? `导出 ${season} 未来 3 站日历`
        : `导出 ${season} ${targetName} 日历`

  const subtitle = `${raceCount} 站 · ${eventCount} 个日程 · 仅含正赛与排位`
  const scopeText =
    range === 'all'
      ? `${season} 全季 · ${raceCount} 站`
      : range === 'next3'
        ? `未来 3 站 · ${raceCount} 站`
        : `本站 · ${targetName}`
  const downloadLabel =
    range === 'all' ? '下载全季 .ics' : range === 'next3' ? '下载未来 3 站 .ics' : '下载本站 .ics'

  return {
    filename,
    title,
    subtitle,
    contentSummary: subtitle,
    scopeText,
    downloadLabel,
    events,
    raceCount,
    eventCount,
    ics: finalize(lines),
  }
}

export { pad2 }
