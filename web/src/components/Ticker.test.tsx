import { act, screen, waitFor } from '@testing-library/react'
import { HttpResponse, http } from 'msw'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Race } from '../lib/types'
import { API_BASE } from '../test/handlers'
import {
  META_FIXTURE,
  apiEnvelope,
  raceAustralia,
  raceChina,
  raceMonacoUpcoming,
} from '../test/fixtures'
import { server } from '../test/server'
import { renderWithProviders } from '../test/test-utils'
import { Ticker } from './Ticker'

/** 固定「现在」：数据更新时间 2026-12-06T15:00:00Z 之后 20 秒。只伪造 Date 与 setInterval，保持 RTL 异步工具可用。 */
const FIXED_NOW = new Date('2026-12-06T15:00:20Z')

function serveRaces(races: Race[]) {
  server.use(
    http.get(`${API_BASE}/seasons/2026/races`, () => HttpResponse.json(apiEnvelope(races))),
  )
}

beforeEach(() => {
  // shouldAdvanceTime：让 RTL 的 waitFor（内部用 setInterval 轮询）与 async 工具在假时钟下仍能推进。
  // 40 秒的断言余量远大于单个测试的真实耗时，不会影响相对时间的分钟级结果。
  vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'], shouldAdvanceTime: true })
  vi.setSystemTime(FIXED_NOW)
})

afterEach(() => {
  vi.useRealTimers()
})

describe('Ticker 顶部赛事滚动信息条', () => {
  it('默认数据：展示上一站冠军、赛季进度、车手/车队领跑与数据更新时间', async () => {
    renderWithProviders(<Ticker />)

    const region = await screen.findByRole('region', { name: '赛事滚动信息' })
    // 最后到达的是「上一站」冠军（依赖正赛结果接口）
    await waitFor(() =>
      expect(region).toHaveTextContent('上一站 中国大奖赛 · 冠军 兰多·诺里斯'),
    )
    expect(region).toHaveAttribute('tabindex', '0')
    expect(region).toHaveTextContent('赛季 2/2 站 · 已结束')
    expect(region).toHaveTextContent('领跑 车手 兰多·诺里斯 442')
    expect(region).toHaveTextContent('领跑 车队 迈凯伦 720')
    expect(region).toHaveTextContent('数据更新 刚刚')
    // 全季已结束时不出现「下一站」
    expect(region).not.toHaveTextContent('下一站')

    // 两份副本：第一份可读，第二份仅供视觉滚动且对读屏隐藏
    const copies = region.querySelectorAll('.ticker-copy')
    expect(copies).toHaveLength(2)
    expect(copies[0]).not.toHaveAttribute('aria-hidden')
    expect(copies[1]).toHaveAttribute('aria-hidden', 'true')
    expect(copies[0].querySelectorAll('span')).toHaveLength(5)
    expect(copies[1].textContent).toBe(copies[0].textContent)
  })

  it('有未结束的下一站时按赛道时区展示正赛开赛时间，并显示赛季进度', async () => {
    serveRaces([raceAustralia, raceChina, raceMonacoUpcoming])
    renderWithProviders(<Ticker />)

    const region = await screen.findByRole('region', { name: '赛事滚动信息' })
    await waitFor(() =>
      expect(region).toHaveTextContent('下一站 摩纳哥大奖赛 · 05月24日 15:00 GMT+2'),
    )
    await waitFor(() =>
      expect(region).toHaveTextContent('上一站 中国大奖赛 · 冠军 兰多·诺里斯'),
    )
    expect(region).toHaveTextContent('赛季 2/3 站')
    expect(region).not.toHaveTextContent('已结束')
  })

  it('下一站缺少赛道时区时回退到本地时间（测试环境为 UTC）', async () => {
    const monacoNoTz: Race = {
      ...raceMonacoUpcoming,
      circuit: { ...raceMonacoUpcoming.circuit, timezone: undefined },
    }
    serveRaces([raceAustralia, raceChina, monacoNoTz])
    renderWithProviders(<Ticker />)

    const region = await screen.findByRole('region', { name: '赛事滚动信息' })
    await waitFor(() =>
      expect(region).toHaveTextContent('下一站 摩纳哥大奖赛 · 05月24日 13:00 GMT+0'),
    )
  })

  it('下一站没有正赛节次时降级为比赛日期', async () => {
    const monacoNoSessions: Race = { ...raceMonacoUpcoming, sessions: [] }
    serveRaces([raceAustralia, raceChina, monacoNoSessions])
    renderWithProviders(<Ticker />)

    const region = await screen.findByRole('region', { name: '赛事滚动信息' })
    await waitFor(() =>
      expect(region).toHaveTextContent('下一站 摩纳哥大奖赛 · 2026-05-24 GMT+0'),
    )
  })

  it('时间推进时相对时间从「刚刚」更新为分钟前、小时前、天前，且不会自动重新请求接口', async () => {
    const metaSpy = vi.fn(() => HttpResponse.json(apiEnvelope(META_FIXTURE)))
    server.use(http.get(`${API_BASE}/meta`, metaSpy))

    renderWithProviders(<Ticker />)
    const region = await screen.findByRole('region', { name: '赛事滚动信息' })
    expect(region).toHaveTextContent('数据更新 刚刚')
    expect(metaSpy).toHaveBeenCalledTimes(1)

    // 30 秒后仍不足一分钟
    await act(async () => {
      vi.advanceTimersByTime(30_000)
    })
    expect(region).toHaveTextContent('数据更新 刚刚')

    // 再过 30 秒：距更新时间 80 秒
    await act(async () => {
      vi.advanceTimersByTime(30_000)
    })
    expect(region).toHaveTextContent('数据更新 1 分钟前')

    await act(async () => {
      vi.advanceTimersByTime(2 * 60 * 60_000)
    })
    expect(region).toHaveTextContent('数据更新 2 小时前')

    await act(async () => {
      vi.advanceTimersByTime(24 * 60 * 60_000)
    })
    expect(region).toHaveTextContent('数据更新 1 天前')
    // 仅本地时钟推进，不触发网络重取
    expect(metaSpy).toHaveBeenCalledTimes(1)
  })

  it('updatedAt 为空字符串时不渲染数据更新项', async () => {
    const metaSpy = vi.fn(() => HttpResponse.json(apiEnvelope({ updatedAt: '' })))
    server.use(http.get(`${API_BASE}/meta`, metaSpy))

    renderWithProviders(<Ticker />)
    const region = await screen.findByRole('region', { name: '赛事滚动信息' })
    await waitFor(() => expect(region).toHaveTextContent('领跑 车队 迈凯伦 720'))
    await waitFor(() => expect(metaSpy).toHaveBeenCalledTimes(1))
    await act(async () => {
      await Promise.resolve()
    })
    expect(region).not.toHaveTextContent('数据更新')
    // 其余条目不受影响
    expect(region).toHaveTextContent('上一站 中国大奖赛 · 冠军 兰多·诺里斯')
  })

  it('meta 接口失败时其余信息照常展示，只是没有数据更新时间', async () => {
    const metaSpy = vi.fn(() =>
      HttpResponse.json({ error: { message: '元数据不可用' } }, { status: 500 }),
    )
    server.use(http.get(`${API_BASE}/meta`, metaSpy))

    renderWithProviders(<Ticker />)
    const region = await screen.findByRole('region', { name: '赛事滚动信息' })
    await waitFor(() => expect(metaSpy).toHaveBeenCalledTimes(1))
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 10))
    })
    expect(region).toHaveTextContent('赛季 2/2 站 · 已结束')
    expect(region).not.toHaveTextContent('数据更新')
  })

  it('赛季没有赛历数据时仍展示积分领跑者', async () => {
    server.use(http.get(`${API_BASE}/seasons`, () => HttpResponse.json(apiEnvelope([2025]))))

    renderWithProviders(<Ticker />)
    const region = await screen.findByRole('region', { name: '赛事滚动信息' })
    await waitFor(() => expect(region).toHaveTextContent('领跑 车手 马克斯·维斯塔潘 437'))
    expect(region).toHaveTextContent('领跑 车队 红牛 800')
    expect(region).not.toHaveTextContent('上一站')
    expect(region).not.toHaveTextContent('赛季 2/2')
    expect(region).toHaveTextContent('数据更新 刚刚')
  })

  it('所有数据都不可用时整个 Ticker 不渲染任何内容', async () => {
    const metaSpy = vi.fn(() => HttpResponse.json(apiEnvelope({ updatedAt: '' })))
    const seasonsSpy = vi.fn(() => HttpResponse.json(apiEnvelope([])))
    server.use(
      http.get(`${API_BASE}/meta`, metaSpy),
      http.get(`${API_BASE}/seasons`, seasonsSpy),
    )

    const { container } = renderWithProviders(<Ticker />)
    await waitFor(() => expect(metaSpy).toHaveBeenCalledTimes(1))
    await waitFor(() => expect(seasonsSpy).toHaveBeenCalledTimes(1))
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 10))
    })

    expect(screen.queryByRole('region', { name: '赛事滚动信息' })).not.toBeInTheDocument()
    expect(container).toBeEmptyDOMElement()
  })
})
