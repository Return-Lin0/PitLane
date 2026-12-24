import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { HttpResponse, http } from 'msw'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Route, Routes } from 'react-router-dom'
import { API_BASE } from '../test/handlers'
import { META_FIXTURE, apiEnvelope } from '../test/fixtures'
import { server } from '../test/server'
import { renderWithProviders } from '../test/test-utils'
import { Layout } from './Layout'

const NAV_LABELS = ['首页', '赛历', '赛道', '赛果', '积分榜', '车手', '车队', '对比']

function renderLayout(initialEntries: string[] = ['/']) {
  return renderWithProviders(
    <Routes>
      <Route path="/" element={<Layout />}>
        <Route index element={<div>首页内容</div>} />
        <Route path="races" element={<div>赛历内容</div>} />
        <Route path="standings" element={<div>积分榜内容</div>} />
      </Route>
    </Routes>,
    { initialEntries },
  )
}

beforeEach(() => {
  // shouldAdvanceTime：RTL 的 waitFor 用 setInterval 轮询，需要让假时钟随真实时间自动推进。
  vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'], shouldAdvanceTime: true })
})

afterEach(() => {
  vi.useRealTimers()
})

describe('Layout 布局', () => {
  it('渲染全部导航、页面出口、滚动信息条，以及未过期时的数据更新时间', async () => {
    vi.setSystemTime(new Date('2026-12-06T16:00:00Z'))
    renderLayout()

    expect(await screen.findByText('首页内容')).toBeInTheDocument()

    const nav = screen.getByRole('navigation')
    for (const label of NAV_LABELS) {
      expect(within(nav).getByRole('link', { name: label })).toBeInTheDocument()
    }
    expect(within(nav).getByRole('link', { name: '首页' })).toHaveAttribute(
      'aria-current',
      'page',
    )
    expect(within(nav).getByRole('link', { name: '赛历' })).not.toHaveAttribute('aria-current')

    // 顶部数据条由 Layout 渲染
    expect(
      await screen.findByRole('region', { name: '赛事滚动信息' }),
    ).toBeInTheDocument()

    const footer = screen.getByRole('contentinfo')
    await waitFor(() => expect(footer).toHaveTextContent('数据更新于 1 小时前'))
    expect(footer).not.toHaveTextContent('数据可能过期')
    expect(footer).toHaveTextContent('数据来源：Jolpica-F1 / Ergast、OpenF1（均非官方）')
    expect(footer).toHaveTextContent('数据更新于')
  })

  it('数据更新时间超过 24 小时时页脚展示过期警告', async () => {
    // 距 updatedAt(2026-12-06T15:00:00Z) 恰好 24 小时零 1 秒
    vi.setSystemTime(new Date('2026-12-07T15:00:01Z'))
    renderLayout()

    const footer = await screen.findByRole('contentinfo')
    await waitFor(() => expect(footer).toHaveTextContent('⚠ 数据可能过期：1 天前'))
    expect(footer).not.toHaveTextContent('数据更新于')
  })

  it('每 60 秒自动重新请求 meta，并在 updatedAt 变化后刷新页脚的相对时间', async () => {
    let updatedAt = META_FIXTURE.updatedAt
    const metaSpy = vi.fn(() => HttpResponse.json(apiEnvelope({ updatedAt })))
    server.use(http.get(`${API_BASE}/meta`, metaSpy))

    vi.setSystemTime(new Date('2026-12-06T15:00:20Z'))
    renderLayout()

    const footer = await screen.findByRole('contentinfo')
    await waitFor(() => expect(footer).toHaveTextContent('数据更新于 刚刚'))
    expect(metaSpy).toHaveBeenCalledTimes(1)

    // 后端同步完成后 updatedAt 前进 5 秒；60 秒后轮询应拿到新值
    updatedAt = '2026-12-06T15:00:05Z'
    await act(async () => {
      vi.advanceTimersByTime(60_000)
    })
    await waitFor(() => expect(metaSpy).toHaveBeenCalledTimes(2))
    await waitFor(() => expect(footer).toHaveTextContent('数据更新于 1 分钟前'))

    // 再过一个轮询周期，updatedAt 未变时仍然刷新数据
    await act(async () => {
      vi.advanceTimersByTime(60_000)
    })
    await waitFor(() => expect(metaSpy).toHaveBeenCalledTimes(3))
    // now = 15:02:20，updatedAt = 15:00:05 → 2 分钟前
    await waitFor(() => expect(footer).toHaveTextContent('数据更新于 2 分钟前'))
  })

  it('点击导航链接切换路由并更新 aria-current', async () => {
    vi.setSystemTime(new Date('2026-12-06T16:00:00Z'))
    const user = userEvent.setup()
    renderLayout()

    expect(await screen.findByText('首页内容')).toBeInTheDocument()
    const nav = screen.getByRole('navigation')

    await user.click(within(nav).getByRole('link', { name: '赛历' }))
    expect(await screen.findByText('赛历内容')).toBeInTheDocument()
    expect(screen.queryByText('首页内容')).not.toBeInTheDocument()
    expect(within(nav).getByRole('link', { name: '赛历' })).toHaveAttribute(
      'aria-current',
      'page',
    )
    expect(within(nav).getByRole('link', { name: '首页' })).not.toHaveAttribute('aria-current')

    await user.click(within(nav).getByRole('link', { name: '积分榜' }))
    expect(await screen.findByText('积分榜内容')).toBeInTheDocument()
    expect(within(nav).getByRole('link', { name: '积分榜' })).toHaveAttribute(
      'aria-current',
      'page',
    )
  })
})
