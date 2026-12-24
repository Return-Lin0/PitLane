import { describe, expect, it, vi } from 'vitest'
import {
  countdownText,
  formatDuration,
  formatGap,
  formatInZone,
  formatLap,
  formatLocal,
  formatLocalDay,
  formatLocalWithWeek,
  formatRaceTime,
  formatRange,
  localTimeZone,
  relativeFromNow,
  zhCircuit,
  zhDriverName,
  zhRaceName,
  zhStatus,
  zhTeam,
  zoneAbbr,
} from './format'

describe('format：时区与本地时间', () => {
  it('测试运行在固定 UTC 时区，避免依赖运行机器时区', () => {
    expect(localTimeZone).toBe('UTC')
  })

  it('formatLocal / formatLocalDay / formatLocalWithWeek 使用固定本地时区', () => {
    expect(formatLocal('2026-03-08T04:00:00Z')).toBe('03月08日 04:00')
    expect(formatLocalDay('2026-03-08T23:30:00Z')).toBe('2026-03-08')
    // 2026-03-08 是周日
    expect(formatLocalWithWeek('2026-03-08T04:00:00Z')).toBe('03月08日 周日 04:00')
  })

  it('formatInZone 按赛道时区换算，不受运行机器时区影响', () => {
    expect(formatInZone('2026-03-08T04:00:00Z', 'Asia/Shanghai')).toBe('03月08日 12:00')
    // 美东 2026-03-08 仍是冬令时 UTC-5，当地为前一天 23:00
    expect(formatInZone('2026-03-08T04:00:00Z', 'America/New_York')).toBe('03月07日 23:00')
    expect(formatInZone('2026-03-08T04:00:00Z', 'UTC')).toBe('03月08日 04:00')
  })

  it('formatRange 输出本地日期区间', () => {
    expect(formatRange('2026-03-06T01:30:00Z', '2026-03-08T04:00:00Z')).toBe(
      '2026-03-06 - 2026-03-08',
    )
  })

  it('zoneAbbr 返回 GMT 偏移，缺失返回空串，非法时区名原样回退', () => {
    expect(zoneAbbr('Asia/Shanghai')).toBe('GMT+8')
    expect(zoneAbbr('UTC')).toBe('GMT+0')
    expect(zoneAbbr(undefined)).toBe('')
    expect(zoneAbbr('Not/AZone')).toBe('Not/AZone')
  })
})

describe('format：relativeFromNow', () => {
  const now = Date.parse('2026-12-06T15:05:00Z')
  const isoAgo = (ms: number) => new Date(now - ms).toISOString()

  it('不足 1 分钟显示刚刚', () => {
    expect(relativeFromNow(isoAgo(0), now)).toBe('刚刚')
    expect(relativeFromNow(isoAgo(59_999), now)).toBe('刚刚')
  })

  it('分钟 / 小时 / 天的边界', () => {
    expect(relativeFromNow(isoAgo(60_000), now)).toBe('1 分钟前')
    expect(relativeFromNow(isoAgo(59 * 60_000 + 59_999), now)).toBe('59 分钟前')
    expect(relativeFromNow(isoAgo(60 * 60_000), now)).toBe('1 小时前')
    expect(relativeFromNow(isoAgo(23 * 3_600_000 + 59 * 60_000), now)).toBe('23 小时前')
    expect(relativeFromNow(isoAgo(24 * 3_600_000), now)).toBe('1 天前')
    expect(relativeFromNow(isoAgo(3 * 24 * 3_600_000 + 5 * 3_600_000), now)).toBe('3 天前')
  })

  it('未来时间与不可解析输入都降级为刚刚', () => {
    expect(relativeFromNow(isoAgo(-60_000), now)).toBe('刚刚')
    expect(relativeFromNow('not-a-date', now)).toBe('刚刚')
  })

  it('默认使用当前时间（配合 fake timers）', () => {
    vi.useFakeTimers()
    try {
      vi.setSystemTime(new Date('2026-12-06T15:06:30Z'))
      expect(relativeFromNow('2026-12-06T15:05:00Z')).toBe('1 分钟前')
    } finally {
      vi.useRealTimers()
    }
  })
})

describe('format：圈速、差距与总耗时', () => {
  it('formatLap 毫秒转 分:秒.毫秒，缺失或非正数显示 —', () => {
    expect(formatLap(92345)).toBe('1:32.345')
    expect(formatLap(83456)).toBe('1:23.456')
    expect(formatLap(59999)).toBe('0:59.999')
    expect(formatLap(60000)).toBe('1:00.000')
    expect(formatLap(undefined)).toBe('—')
    expect(formatLap(0)).toBe('—')
    expect(formatLap(-1)).toBe('—')
  })

  it('formatDuration 区分是否超过 1 小时', () => {
    expect(formatDuration(5023456)).toBe('1:23:43.456')
    expect(formatDuration(3727112)).toBe('1:02:07.112')
    expect(formatDuration(92345)).toBe('1:32.345')
    expect(formatDuration(undefined)).toBe('—')
    expect(formatDuration(0)).toBe('—')
  })

  it('formatGap 正数加 + 号并保留三位小数，非正数显示 —', () => {
    expect(formatGap(12345)).toBe('+12.345')
    expect(formatGap(1000)).toBe('+1.000')
    expect(formatGap(0)).toBe('—')
    expect(formatGap(undefined)).toBe('—')
  })

  it('formatRaceTime：冠军总耗时、完赛差距、套圈与缺失值', () => {
    const winner = { position: 1, timeMs: 5023456, laps: 56 }
    expect(formatRaceTime(winner)).toBe('1:23:43.456')
    expect(formatRaceTime({ position: 2, timeMs: 5035801, laps: 56 }, winner)).toBe('+12.345')
    expect(formatRaceTime({ position: 3, timeMs: 5040000, laps: 55 }, winner)).toBe('+1 圈')
    // 缺 timeMs
    expect(formatRaceTime({ position: 2, laps: 56 }, winner)).toBe('—')
    // 缺冠军数据无法算差距
    expect(formatRaceTime({ position: 2, timeMs: 5035801, laps: 56 })).toBe('—')
    // 比冠军还快视为异常数据，显示 —
    expect(formatRaceTime({ position: 2, timeMs: 5000000, laps: 56 }, winner)).toBe('—')
    // position 缺失但时间完整时仍按差距展示
    expect(formatRaceTime({ position: null, timeMs: 5035801, laps: 56 }, winner)).toBe('+12.345')
  })
})

describe('format：倒计时文本', () => {
  const target = Date.parse('2026-03-08T04:00:00Z')
  const nowBefore = (ms: number) => target - ms

  it('超过 1 天显示 天 + 时分秒，不足 1 天只显示时分秒', () => {
    const twoDays = (2 * 86400 + 5 * 3600 + 13 * 60 + 20) * 1000
    expect(countdownText('2026-03-08T04:00:00Z', nowBefore(twoDays))).toBe('2天 05:13:20')
    const hours = (5 * 3600 + 13 * 60 + 20) * 1000
    expect(countdownText('2026-03-08T04:00:00Z', nowBefore(hours))).toBe('05:13:20')
  })

  it('到点或已过显示已开始', () => {
    expect(countdownText('2026-03-08T04:00:00Z', target)).toBe('已开始')
    expect(countdownText('2026-03-08T04:00:00Z', target + 5000)).toBe('已开始')
  })
})

describe('format：中文名称映射与缺省值', () => {
  it('赛事 / 车队 / 车手 / 状态按映射转换，无法映射时回退', () => {
    expect(zhRaceName('Australian Grand Prix')).toBe('澳大利亚大奖赛')
    expect(zhRaceName('Unknown Grand Prix')).toBe('Unknown Grand Prix')
    expect(zhTeam('McLaren')).toBe('迈凯伦')
    expect(zhTeam('Red Bull')).toBe('红牛')
    expect(zhTeam('Unknown Team')).toBe('Unknown Team')
    expect(zhDriverName('norris', 'Lando Norris')).toBe('兰多·诺里斯')
    expect(zhDriverName('unknown_driver', 'Fallback Name')).toBe('Fallback Name')
    expect(zhStatus('Finished')).toBe('完赛')
    expect(zhStatus('Some New Status')).toBe('Some New Status')
  })

  it('缺失赛道 / 车队 / 状态返回 —', () => {
    expect(zhCircuit(undefined)).toBe('—')
    expect(zhTeam(undefined)).toBe('—')
    expect(zhStatus(undefined)).toBe('—')
    expect(zhStatus('')).toBe('—')
  })
})
