import { describe, expect, it } from 'vitest'
import {
  raceAbuDhabi,
  raceAustralia,
  raceChina,
  raceMonacoUpcoming,
  raceQatar,
} from '../test/fixtures'
import { buildIcs, escapeIcsText, foldIcsLine, pad2 } from './ics'
import type { Race, Session } from './types'

const encoder = new TextEncoder()
const unfold = (ics: string) => ics.replace(/\r\n[ \t]/g, '')
const lines = (ics: string) => ics.split('\r\n')

describe('ics：字段转义', () => {
  it('反斜杠、分号、逗号、换行按 RFC 5545 TEXT 转义', () => {
    expect(escapeIcsText('A;B,C\\D\nE\r\nF\rG')).toBe('A\\;B\\,C\\\\D\\nE\\nF\\nG')
  })

  it('普通文本与中文保持不变', () => {
    expect(escapeIcsText('F1 澳大利亚大奖赛 · 正赛 (2026)')).toBe('F1 澳大利亚大奖赛 · 正赛 (2026)')
  })
})

describe('ics：RFC 5545 折行', () => {
  it('不超过 75 字节的行保持原样', () => {
    const line = 'SUMMARY:' + 'x'.repeat(67) // 75 字节
    expect(encoder.encode(line).length).toBe(75)
    expect(foldIcsLine(line)).toBe(line)
    expect(foldIcsLine('SUMMARY:短行')).toBe('SUMMARY:短行')
  })

  it('超过 75 字节的 ASCII 行在 75 字节处折行，续行以空格开头', () => {
    const line = 'X'.repeat(76)
    expect(foldIcsLine(line)).toBe('X'.repeat(75) + '\r\n X')
  })

  it('中文多字节字符不被拆断，每个物理行不超过 75 字节且可还原', () => {
    const line = 'DESCRIPTION:' + '中'.repeat(40)
    const folded = foldIcsLine(line)
    const physical = folded.split('\r\n')
    expect(physical.length).toBeGreaterThan(1)
    expect(physical[0]).toBe('DESCRIPTION:' + '中'.repeat(21)) // 12 + 21*3 = 75 字节
    for (const part of physical) {
      expect(encoder.encode(part).length).toBeLessThanOrEqual(75)
    }
    for (const part of physical.slice(1)) {
      expect(part.startsWith(' ')).toBe(true)
    }
    expect(unfold(folded)).toBe(line)
  })
})

describe('ics：buildIcs 全季导出', () => {
  const now = new Date('2026-01-01T00:00:00Z')
  const result = buildIcs('all', 2026, [raceChina, raceAustralia], now)
  const unfolded = unfold(result.ics)

  it('返回日历描述字段', () => {
    expect(result.filename).toBe('pitlane-2026-all.ics')
    expect(result.title).toBe('导出 2026 全季日历')
    expect(result.subtitle).toBe('2 站 · 4 个日程 · 仅含正赛与排位')
    expect(result.scopeText).toBe('2026 全季 · 2 站')
    expect(result.downloadLabel).toBe('下载全季 .ics')
  })

  it('每站只导出排位与正赛，按轮次升序且站内排位在前', () => {
    expect(result.raceCount).toBe(2)
    expect(result.eventCount).toBe(4)
    expect(result.events.map((e) => [e.round, e.session.kind])).toEqual([
      [1, 'qualifying'],
      [1, 'race'],
      [2, 'qualifying'],
      [2, 'race'],
    ])
    // fp1 不导出
    expect(result.events.some((e) => e.session.kind === 'fp1')).toBe(false)
    expect(unfolded).not.toContain('节次：一练')
  })

  it('UID 稳定且每站每节次唯一', () => {
    const uids = lines(result.ics).filter((l) => l.startsWith('UID:'))
    expect(uids).toEqual([
      'UID:pitlane-2026-r1-qualifying@pitlane',
      'UID:pitlane-2026-r1-race@pitlane',
      'UID:pitlane-2026-r2-qualifying@pitlane',
      'UID:pitlane-2026-r2-race@pitlane',
    ])
    const later = buildIcs('all', 2026, [raceChina, raceAustralia], new Date('2026-06-01T00:00:00Z'))
    const uidsLater = lines(later.ics).filter((l) => l.startsWith('UID:'))
    expect(uidsLater).toEqual(uids)
  })

  it('VCALENDAR 头尾与 CRLF 换行', () => {
    expect(result.ics.endsWith('END:VCALENDAR\r\n')).toBe(true)
    expect(result.ics.replace(/\r\n/g, '')).not.toContain('\n')
    expect(result.ics.replace(/\r\n/g, '')).not.toContain('\r')
    expect(lines(result.ics)[0]).toBe('BEGIN:VCALENDAR')
    expect(lines(result.ics)[1]).toBe('VERSION:2.0')
    expect(unfolded).toContain('PRODID:-//PIT LANE//F1 Calendar//ZH')
    expect(unfolded).toContain('CALSCALE:GREGORIAN')
    expect(unfolded).toContain('X-WR-CALNAME:F1 2026 赛季')
    expect(unfolded).toContain('X-WR-TIMEZONE:UTC')
  })

  it('DTSTART / DTEND / DTSTAMP 使用 UTC 基本格式与默认时长', () => {
    const content = lines(unfolded)
    expect(content).toContain('DTSTAMP:20260101T000000Z')
    expect(content).toContain('DTSTART:20260307T050000Z') // 澳大利亚排位
    expect(content).toContain('DTEND:20260307T060000Z')
    expect(content).toContain('DTSTART:20260308T040000Z') // 澳大利亚正赛
    expect(content).toContain('DTEND:20260308T060000Z')
    expect(content).toContain('DTSTART:20260314T070000Z') // 中国排位
    expect(content).toContain('DTSTART:20260315T070000Z') // 中国正赛
    expect(content).toContain('DTEND:20260315T090000Z')
  })

  it('SUMMARY / DESCRIPTION / LOCATION 内容正确且已转义', () => {
    expect(unfolded).toContain('SUMMARY:F1 澳大利亚大奖赛 · 排位赛')
    expect(unfolded).toContain('SUMMARY:F1 中国大奖赛 · 正赛')
    expect(unfolded).toContain('F1 2026 赛季 · 第 2 站 · 中国大奖赛\\n赛道：上海国际赛车场\\, Shanghai')
    expect(unfolded).toContain('节次：正赛\\n当地时间：03月15日 15:00 GMT+8\\n范围：仅含正赛与排位')
    expect(unfolded).toContain('LOCATION:上海国际赛车场\\, Shanghai')
    // 每个物理行 ≤ 75 字节
    for (const line of lines(result.ics)) {
      if (line) expect(encoder.encode(line).length).toBeLessThanOrEqual(75)
    }
  })
})

describe('ics：buildIcs 边界与跳过规则', () => {
  const now = new Date('2026-01-01T00:00:00Z')

  it('缺失 sessions 的分站计入站数但不产生事件', () => {
    const noSessions: Race = { ...raceQatar, round: 5, sessions: undefined }
    const res = buildIcs('all', 2026, [noSessions], now)
    expect(res.raceCount).toBe(1)
    expect(res.eventCount).toBe(0)
    expect(res.ics).not.toContain('BEGIN:VEVENT')
  })

  it('跳过无效 startsAt 与不参与导出的节次', () => {
    const race: Race = {
      ...raceQatar,
      round: 6,
      sessions: [
        { kind: 'fp1', startsAt: '2026-04-01T10:00:00Z', status: 'scheduled' },
        { kind: 'sprint', startsAt: '2026-04-01T11:00:00Z', status: 'scheduled' },
        { kind: 'race', startsAt: 'not-a-date', status: 'scheduled' },
        { kind: 'qualifying', startsAt: '2026-04-03T15:00:00Z', status: 'scheduled' },
      ],
    }
    const res = buildIcs('all', 2026, [race], now)
    expect(res.raceCount).toBe(1)
    expect(res.eventCount).toBe(1)
    expect(res.events.map((e) => e.session.kind)).toEqual(['qualifying'])
  })

  it('显式且晚于开始的 endsAt 覆盖默认时长；无效或早于开始的 endsAt 回退默认时长', () => {
    const explicit: Array<Session & { endsAt?: string }> = [
      { kind: 'race', startsAt: '2026-03-08T04:00:00Z', status: 'finished', endsAt: '2026-03-08T05:45:00Z' },
    ]
    const withExplicit: Race = { ...raceQatar, round: 7, sessions: explicit }
    const resExplicit = buildIcs('all', 2026, [withExplicit], now)
    expect(unfold(resExplicit.ics)).toContain('DTEND:20260308T054500Z')

    const invalid: Array<Session & { endsAt?: string }> = [
      { kind: 'race', startsAt: '2026-03-08T04:00:00Z', status: 'finished', endsAt: '2026-03-08T03:00:00Z' },
    ]
    const withInvalid: Race = { ...raceQatar, round: 8, sessions: invalid }
    const resInvalid = buildIcs('all', 2026, [withInvalid], now)
    expect(unfold(resInvalid.ics)).toContain('DTEND:20260308T060000Z')
  })
})

describe('ics：buildIcs 范围选择', () => {
  const races = [raceQatar, raceAbuDhabi, raceAustralia, raceChina, raceMonacoUpcoming]

  it('next3 取“仍有未来正赛或排位”的前 3 站并按轮次排序', () => {
    const early = buildIcs('next3', 2026, races, new Date('2026-03-01T00:00:00Z'))
    expect(early.events.map((e) => e.round).filter((r, i, arr) => arr.indexOf(r) === i)).toEqual([1, 2, 8])
    expect(early.raceCount).toBe(3)
    expect(early.eventCount).toBe(6)
    expect(early.filename).toBe('pitlane-2026-next3.ics')
    expect(early.title).toBe('导出 2026 未来 3 站日历')
    expect(early.scopeText).toBe('未来 3 站 · 3 站')
    expect(early.subtitle).toBe('3 站 · 6 个日程 · 仅含正赛与排位')
    expect(early.downloadLabel).toBe('下载未来 3 站 .ics')

    // 3 月 10 日：澳大利亚已结束，被排除；中国 / 摩纳哥 / 卡塔尔补位
    const later = buildIcs('next3', 2026, races, new Date('2026-03-10T00:00:00Z'))
    const rounds = later.events.map((e) => e.round).filter((r, i, arr) => arr.indexOf(r) === i)
    expect(rounds).toEqual([2, 8, 22])
  })

  it('next3 忽略只有非导出节次（如冲刺）的未来赛事', () => {
    const sprintOnly: Race = {
      ...raceQatar,
      round: 4,
      sessions: [{ kind: 'sprint', startsAt: '2026-04-12T15:00:00Z', status: 'scheduled' }],
    }
    const res = buildIcs('next3', 2026, [sprintOnly, raceMonacoUpcoming], new Date('2026-03-01T00:00:00Z'))
    expect(res.raceCount).toBe(1)
    expect(res.events.map((e) => e.round)).toEqual([8, 8])
  })

  it('race 仅导出指定分站（排位 + 正赛）', () => {
    const res = buildIcs('race', 2026, races, new Date('2026-01-01T00:00:00Z'), 2)
    expect(res.raceCount).toBe(1)
    expect(res.eventCount).toBe(2)
    expect(res.events.every((e) => e.round === 2)).toBe(true)
    expect(res.filename).toBe('pitlane-2026-r2.ics')
    expect(res.title).toBe('导出 2026 中国大奖赛 日历')
    expect(res.scopeText).toBe('本站 · 中国大奖赛')
    expect(res.downloadLabel).toBe('下载本站 .ics')
    expect(res.ics).toContain('DESCRIPTION:')
    expect(res.ics.match(/BEGIN:VEVENT/g)?.length).toBe(2)
  })

  it('race 指定不存在的分站返回空日历', () => {
    const res = buildIcs('race', 2026, races, new Date('2026-01-01T00:00:00Z'), 99)
    expect(res.raceCount).toBe(0)
    expect(res.eventCount).toBe(0)
    expect(res.filename).toBe('pitlane-2026-r99.ics')
    expect(res.title).toBe('导出 2026 第 99 站 日历')
    expect(res.ics).not.toContain('BEGIN:VEVENT')
  })

  it('pad2 两位补零', () => {
    expect(pad2(3)).toBe('03')
    expect(pad2(12)).toBe('12')
  })
})
