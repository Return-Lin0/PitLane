import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Route, Routes, useParams } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import {
  calendarRacesFixture,
  raceAbuDhabi,
  raceAustralia,
  raceChina,
  raceMonacoUpcoming,
  raceQatar,
} from '../test/fixtures'
import { renderWithProviders, mockReducedMotion } from '../test/test-utils'
import type { Race } from '../lib/types'
import { RaceCalendar } from './RaceCalendar'

function RaceRouteProbe() {
  const { year, round } = useParams()
  return (
    <div>
      赛事详情页：{year} 第 {round} 站
    </div>
  )
}

function renderCalendar(races: Race[], year = 2026) {
  return renderWithProviders(
    <Routes>
      <Route path="/" element={<RaceCalendar races={races} year={year} />} />
      <Route path="/races/:year/:round" element={<RaceRouteProbe />} />
    </Routes>,
    { initialEntries: ['/'] },
  )
}

function calendarLink(round: number, name: string, statusLabel: string) {
  return screen.getByRole('link', { name: new RegExp(`第 ${round} 站 ${name}（${statusLabel}）$`) })
}

describe('RaceCalendar：默认月份与当前月渲染', () => {
  it('全部已结束的赛季默认展示最后一场已结束比赛所在月份', () => {
    renderCalendar(calendarRacesFixture)
    expect(screen.getByRole('heading', { level: 2, name: '2026 年 12 月' })).toBeInTheDocument()
    // 12 月只有阿布扎比一站
    expect(screen.getByText('共 1 站')).toBeInTheDocument()
    const link = calendarLink(23, '阿布扎比大奖赛', '已结束')
    expect(link).toHaveAttribute('href', '/races/2026/23')
    expect(link).toHaveTextContent('R23')
    // 赛季结束：12 月之后没有下一月
    expect(screen.getByRole('button', { name: '下一月' })).toBeDisabled()
    expect(screen.getByRole('button', { name: '上一月' })).toBeEnabled()
  })

  it('存在待开赛/进行中赛事时默认展示最早一场未完赛赛事所在月份', () => {
    renderCalendar([raceAustralia, raceChina, raceMonacoUpcoming])
    expect(screen.getByRole('heading', { level: 2, name: '2026 年 5 月' })).toBeInTheDocument()
    expect(screen.getByText('共 1 站')).toBeInTheDocument()
    expect(calendarLink(8, '摩纳哥大奖赛', '待开赛')).toHaveAttribute('href', '/races/2026/8')
  })

  it('当前月渲染日历格与当月赛事链接，下方列出本月赛程', () => {
    renderCalendar([raceAustralia, raceChina])
    // 两站都已结束：3 月 15 日（中国站）是最后一场
    expect(screen.getByRole('heading', { level: 2, name: '2026 年 3 月' })).toBeInTheDocument()
    const grid = screen.getByLabelText('2026 年 3 月赛历')
    expect(grid).toBeInTheDocument()

    // 8 日、15 日格子存在，且 42 格布局中有效日期都渲染
    expect(within(grid).getByText('1')).toBeInTheDocument()
    expect(within(grid).getByText('8')).toBeInTheDocument()
    expect(within(grid).getByText('15')).toBeInTheDocument()
    expect(within(grid).getByText('31')).toBeInTheDocument()

    // 日历格内两个赛事链接
    const gridLinks = within(grid).getAllByRole('link')
    expect(gridLinks).toHaveLength(2)
    expect(calendarLink(1, '澳大利亚大奖赛', '已结束')).toHaveAttribute('href', '/races/2026/1')
    expect(calendarLink(2, '中国大奖赛', '已结束')).toHaveAttribute('href', '/races/2026/2')
    // 链接可访问名称含日期、站次、赛事名与状态
    expect(calendarLink(2, '中国大奖赛', '已结束')).toHaveAccessibleName(
      '2026-03-15 第 2 站 中国大奖赛（已结束）',
    )

    // 本月赛程：共 2 站，两张 RaceCard 渲染（整卡链接，非日历事件的链接）
    expect(screen.getByRole('heading', { level: 2, name: '本月赛程' })).toBeInTheDocument()
    expect(screen.getByText('共 2 站')).toBeInTheDocument()
    const cardLinks = screen.getAllByRole('link').filter((l) => !l.classList.contains('race-cal-event'))
    expect(cardLinks.map((l) => l.getAttribute('href')).sort()).toEqual(['/races/2026/1', '/races/2026/2'])
    expect(cardLinks.every((l) => l.textContent?.includes('ROUND'))).toBe(true)
  })
})

describe('RaceCalendar：上一月 / 下一月切换', () => {
  it('下一月与上一月更新标题和赛程，无赛事月份显示空态', async () => {
    const user = userEvent.setup()
    renderCalendar([raceAustralia, raceChina])

    expect(screen.getByText('共 2 站')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: '下一月' }))
    expect(screen.getByRole('heading', { level: 2, name: '2026 年 4 月' })).toBeInTheDocument()
    expect(screen.getByLabelText('2026 年 4 月赛历')).toBeInTheDocument()
    expect(screen.getByText('共 0 站')).toBeInTheDocument()
    expect(screen.getByText('本月暂无赛事')).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /第 1 站 澳大利亚大奖赛/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /第 2 站 中国大奖赛/ })).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: '上一月' }))
    expect(screen.getByRole('heading', { level: 2, name: '2026 年 3 月' })).toBeInTheDocument()
    expect(screen.getByText('共 2 站')).toBeInTheDocument()
    expect(screen.queryByText('本月暂无赛事')).not.toBeInTheDocument()
  })

  it('12 月为最后一个月：下一月禁用，上一月仍可回到 11 月', async () => {
    const user = userEvent.setup()
    renderCalendar(calendarRacesFixture)

    const next = screen.getByRole('button', { name: '下一月' })
    const prev = screen.getByRole('button', { name: '上一月' })
    expect(next).toBeDisabled()
    expect(prev).toBeEnabled()

    await user.click(prev)
    expect(screen.getByRole('heading', { level: 2, name: '2026 年 11 月' })).toBeInTheDocument()
    expect(screen.getByText('共 1 站')).toBeInTheDocument()
    expect(calendarLink(22, '卡塔尔大奖赛', '已结束')).toHaveAttribute('href', '/races/2026/22')
    expect(next).toBeEnabled()

    await user.click(next)
    expect(screen.getByRole('heading', { level: 2, name: '2026 年 12 月' })).toBeInTheDocument()
    expect(next).toBeDisabled()
  })

  it('跨年边界：1 月时上一月禁用，无法切到上一年', async () => {
    const user = userEvent.setup()
    const raceJanuary: Race = { ...raceChina, round: 1, date: '2026-01-18', status: 'finished' }
    renderCalendar([raceJanuary])

    expect(screen.getByRole('heading', { level: 2, name: '2026 年 1 月' })).toBeInTheDocument()
    const prev = screen.getByRole('button', { name: '上一月' })
    expect(prev).toBeDisabled()

    await user.click(screen.getByRole('button', { name: '下一月' }))
    expect(screen.getByRole('heading', { level: 2, name: '2026 年 2 月' })).toBeInTheDocument()
    expect(screen.getByText('共 0 站')).toBeInTheDocument()
    expect(screen.getByText('本月暂无赛事')).toBeInTheDocument()
    expect(prev).toBeEnabled()

    await user.click(prev)
    expect(screen.getByRole('heading', { level: 2, name: '2026 年 1 月' })).toBeInTheDocument()
    expect(prev).toBeDisabled()
    // 标题仍是 2026 年，没有切到 2025
    expect(screen.queryByText(/2025 年/)).not.toBeInTheDocument()
  })

  it('从 1 月连续点下一月可走到 12 月并在此禁用下一月', async () => {
    const user = userEvent.setup()
    const raceJanuary: Race = { ...raceChina, round: 1, date: '2026-01-18', status: 'finished' }
    renderCalendar([raceJanuary])

    const next = screen.getByRole('button', { name: '下一月' })
    for (let m = 2; m <= 12; m++) {
      await user.click(next)
      expect(screen.getByRole('heading', { level: 2, name: `2026 年 ${m} 月` })).toBeInTheDocument()
    }
    expect(next).toBeDisabled()
  })
})

describe('RaceCalendar：空态与赛季结束行为', () => {
  it('赛季无赛历数据时只显示“暂无赛历”，不渲染月份导航', () => {
    renderCalendar([])
    expect(screen.getByText('暂无赛历')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: '上一月' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: '下一月' })).not.toBeInTheDocument()
    expect(screen.queryByText(/年 \d+ 月$/)).not.toBeInTheDocument()
  })

  it('赛季已结束：默认停在收官站月份，可回看往月，不会跳到下一年', async () => {
    const user = userEvent.setup()
    renderCalendar([raceAustralia, raceChina, raceQatar, raceAbuDhabi])
    expect(screen.getByRole('heading', { level: 2, name: '2026 年 12 月' })).toBeInTheDocument()
    expect(screen.getByText('共 1 站')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: '上一月' }))
    expect(screen.getByRole('heading', { level: 2, name: '2026 年 11 月' })).toBeInTheDocument()
    expect(screen.getByText('共 1 站')).toBeInTheDocument()

    // 往回到 1 月边界仍禁上一月，年份固定为赛季年
    const prev = screen.getByRole('button', { name: '上一月' })
    for (let i = 0; i < 10; i++) await user.click(prev)
    expect(screen.getByRole('heading', { level: 2, name: '2026 年 1 月' })).toBeInTheDocument()
    expect(prev).toBeDisabled()
    expect(screen.getByText('本月暂无赛事')).toBeInTheDocument()
  })

  it('月份计算不依赖 reduced-motion（降级模式仍正常渲染）', () => {
    mockReducedMotion(true)
    renderCalendar([raceAustralia, raceChina])
    expect(screen.getByRole('heading', { level: 2, name: '2026 年 3 月' })).toBeInTheDocument()
    expect(screen.getByText('共 2 站')).toBeInTheDocument()
  })
})

describe('RaceCalendar：比赛链接与路由', () => {
  it('点击日历格中的赛事链接跳转到对应赛季/分站路由', async () => {
    const user = userEvent.setup()
    renderCalendar([raceAustralia, raceChina])

    await user.click(calendarLink(2, '中国大奖赛', '已结束'))
    expect(screen.getByText('赛事详情页：2026 第 2 站')).toBeInTheDocument()
    expect(screen.queryByRole('heading', { level: 2, name: '2026 年 3 月' })).not.toBeInTheDocument()
  })

  it('点击本月赛程卡片（RaceCard）同样跳转到对应分站', async () => {
    const user = userEvent.setup()
    renderCalendar([raceAustralia, raceChina])

    // RaceCard 整卡是链接，跳出日历格后取本月赛程区域的卡片链接
    const cardLinks = screen.getAllByRole('link').filter((l) => !l.classList.contains('race-cal-event'))
    expect(cardLinks.length).toBe(2)
    const ausCard = cardLinks.find((l) => l.getAttribute('href') === '/races/2026/1')
    expect(ausCard).toBeDefined()
    if (!ausCard) throw new Error('未找到澳大利亚站卡片链接')
    await user.click(ausCard)

    expect(screen.getByText('赛事详情页：2026 第 1 站')).toBeInTheDocument()
  })
})
