import { beforeEach, describe, expect, it, vi } from 'vitest'
import { delay, http, HttpResponse } from 'msw'
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Route, Routes, useParams } from 'react-router-dom'
import type { ComponentProps } from 'react'
import type { ShareCardDialog } from '../components/ShareCardDialog'
import { Standings } from './Standings'
import { renderWithProviders } from '../test/test-utils'
import { server } from '../test/server'
import { API_BASE } from '../test/handlers'
import {
  apiEnvelope,
  constructorStandingsFixture,
  driverStandings2025Fixture,
  driverStandingsFixture,
} from '../test/fixtures'

type ShareDialogProps = ComponentProps<typeof ShareCardDialog>

const captured = vi.hoisted(() => ({ props: null as ShareDialogProps | null }))

vi.mock('../components/ShareCardDialog', () => ({
  ShareCardDialog: (props: ShareDialogProps) => {
    captured.props = props
    return props.open ? <div role="dialog" aria-label="分享卡预览">分享卡已打开</div> : null
  },
}))

function renderStandings() {
  return renderWithProviders(
    <Routes>
      <Route path="/standings" element={<Standings />} />
      <Route path="/drivers/:id" element={<DriverProbe />} />
      <Route path="/teams/:id" element={<TeamProbe />} />
    </Routes>,
    { initialEntries: ['/standings'] },
  )
}

function DriverProbe() {
  const { id } = useParams()
  return <div>车手详情页：{id}</div>
}

function TeamProbe() {
  const { id } = useParams()
  return <div>车队详情页：{id}</div>
}

function names(): (string | null)[] {
  const table = screen.getByRole('table')
  return within(table)
    .getAllByRole('row')
    .slice(1)
    .map((row) => within(row).getAllByRole('cell')[1]?.textContent?.trim() ?? null)
}

function headerTh(label: string): HTMLElement {
  const th = screen.getByRole('button', { name: `按${label}排序` }).closest('th')
  if (!th) throw new Error(`找不到 ${label} 表的表头`)
  return th
}

beforeEach(() => {
  window.localStorage.clear()
})

describe('Standings', () => {
  it('默认展示 2026 赛季车手积分榜与原始顺序', async () => {
    renderStandings()
    expect(screen.getByText('加载中…')).toBeInTheDocument()

    const table = await screen.findByRole('table', { name: '车手积分榜' })
    expect(screen.getByRole('heading', { name: '积分榜' })).toBeInTheDocument()
    expect(screen.getByText('2026 赛季', { selector: 'p.sub' })).toBeInTheDocument()
    expect(screen.getByLabelText('选择赛季')).toHaveValue('2026')
    expect(screen.getByLabelText('搜索车手或车队')).toBeInTheDocument()
    expect(screen.getByText('显示 7 / 7')).toBeInTheDocument()

    expect(within(table).getAllByRole('row')).toHaveLength(1 + driverStandingsFixture.length)
    expect(names()).toEqual([
      '兰多·诺里斯',
      '马克斯·维斯塔潘',
      '奥斯卡·皮亚斯特里',
      '夏尔·勒克莱尔',
      '乔治·拉塞尔',
      '安德烈亚·基米·安东内利',
      '刘易斯·汉密尔顿',
    ])
    for (const header of ['名次', '车手', '车队', '胜场', '积分']) {
      expect(screen.getByRole('columnheader', { name: new RegExp(header) })).toBeInTheDocument()
    }
    expect(screen.getByRole('button', { name: '生成分享图' })).toBeEnabled()
    expect(screen.getByRole('button', { name: '生成分享图' })).not.toHaveAttribute('aria-pressed')
  })

  it('搜索可以按车手中文名、车队中文名过滤，并展示空态', async () => {
    const user = userEvent.setup()
    renderStandings()
    await screen.findByRole('table', { name: '车手积分榜' })

    const search = screen.getByLabelText('搜索车手或车队')
    await user.type(search, '法拉利')

    expect(names()).toEqual(['夏尔·勒克莱尔', '刘易斯·汉密尔顿'])
    expect(screen.getByText('显示 2 / 7')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '清除筛选' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '恢复默认' })).toBeInTheDocument()

    await user.clear(search)
    await user.type(search, '麦克拉伦')
    expect(await screen.findByText('没有匹配的车手')).toBeInTheDocument()
    expect(screen.queryByRole('table')).not.toBeInTheDocument()
    expect(screen.getByText('0 / 7', { exact: false })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: '清除筛选' }))
    expect(names()).toHaveLength(driverStandingsFixture.length)
    expect(screen.getByLabelText('搜索车手或车队')).toHaveValue('')
  })

  it('积分列按 降序 → 升序 → 默认 三态切换', async () => {
    const user = userEvent.setup()
    renderStandings()
    await screen.findByRole('table', { name: '车手积分榜' })

    expect(headerTh('积分')).toHaveAttribute('aria-sort', 'none')
    expect(headerTh('车手')).toHaveAttribute('aria-sort', 'none')

    await user.click(screen.getByRole('button', { name: '按积分排序' }))
    expect(headerTh('积分')).toHaveAttribute('aria-sort', 'descending')
    expect(names()[0]).toBe('兰多·诺里斯')
    expect(names()).toHaveLength(driverStandingsFixture.length)

    await user.click(screen.getByRole('button', { name: '按积分排序' }))
    expect(headerTh('积分')).toHaveAttribute('aria-sort', 'ascending')
    expect(names()).toEqual([
      '刘易斯·汉密尔顿',
      '安德烈亚·基米·安东内利',
      '乔治·拉塞尔',
      '夏尔·勒克莱尔',
      '奥斯卡·皮亚斯特里',
      '马克斯·维斯塔潘',
      '兰多·诺里斯',
    ])

    await user.click(screen.getByRole('button', { name: '按积分排序' }))
    expect(headerTh('积分')).toHaveAttribute('aria-sort', 'none')
    expect(names()[0]).toBe('兰多·诺里斯')
    expect(names()).toEqual([
      '兰多·诺里斯',
      '马克斯·维斯塔潘',
      '奥斯卡·皮亚斯特里',
      '夏尔·勒克莱尔',
      '乔治·拉塞尔',
      '安德烈亚·基米·安东内利',
      '刘易斯·汉密尔顿',
    ])
    expect(screen.queryByRole('button', { name: '恢复默认' })).not.toBeInTheDocument()
  })

  it('切换排序列会重置旧列，胜场默认按降序排列', async () => {
    const user = userEvent.setup()
    renderStandings()
    await screen.findByRole('table', { name: '车手积分榜' })

    await user.click(screen.getByRole('button', { name: '按胜场排序' }))
    expect(headerTh('胜场')).toHaveAttribute('aria-sort', 'descending')
    expect(headerTh('积分')).toHaveAttribute('aria-sort', 'none')
    expect(names()).toEqual([
      '兰多·诺里斯',
      '马克斯·维斯塔潘',
      '奥斯卡·皮亚斯特里',
      '夏尔·勒克莱尔',
      '乔治·拉塞尔',
      '安德烈亚·基米·安东内利',
      '刘易斯·汉密尔顿',
    ])

    await user.click(screen.getByRole('button', { name: '按胜场排序' }))
    expect(headerTh('胜场')).toHaveAttribute('aria-sort', 'ascending')
    expect(names()[0]).toBe('刘易斯·汉密尔顿')
    expect(names()[6]).toBe('兰多·诺里斯')

    await user.click(screen.getByRole('button', { name: '按车手排序' }))
    expect(headerTh('胜场')).toHaveAttribute('aria-sort', 'none')
    expect(headerTh('车手')).toHaveAttribute('aria-sort', 'ascending')
  })

  it('搜索与排序可以组合，恢复默认会同时清空两者', async () => {
    const user = userEvent.setup()
    renderStandings()
    await screen.findByRole('table', { name: '车手积分榜' })

    await user.type(screen.getByLabelText('搜索车手或车队'), '迈凯伦')
    expect(names()).toEqual(['兰多·诺里斯', '奥斯卡·皮亚斯特里'])

    await user.click(screen.getByRole('button', { name: '按积分排序' }))
    expect(names()).toEqual(['兰多·诺里斯', '奥斯卡·皮亚斯特里'])
    expect(headerTh('积分')).toHaveAttribute('aria-sort', 'descending')

    await user.click(screen.getByRole('button', { name: '恢复默认' }))
    expect(screen.getByLabelText('搜索车手或车队')).toHaveValue('')
    expect(headerTh('积分')).toHaveAttribute('aria-sort', 'none')
    expect(names()).toHaveLength(driverStandingsFixture.length)
    expect(screen.getByText('显示 7 / 7')).toBeInTheDocument()
  })

  it('支持用键盘聚焦排序按钮并回车触发排序', async () => {
    const user = userEvent.setup()
    renderStandings()
    await screen.findByRole('table', { name: '车手积分榜' })

    screen.getByLabelText('搜索车手或车队').focus()
    await user.tab()
    expect(screen.getByRole('button', { name: '按名次排序' })).toHaveFocus()
    await user.tab()
    expect(screen.getByRole('button', { name: '按车手排序' })).toHaveFocus()

    await user.keyboard('{Enter}')
    expect(headerTh('车手')).toHaveAttribute('aria-sort', 'ascending')
    expect(headerTh('名次')).toHaveAttribute('aria-sort', 'none')
  })

  it('切换到车队 tab 后展示车队积分榜并隐藏分享入口', async () => {
    const user = userEvent.setup()
    renderStandings()
    await screen.findByRole('table', { name: '车手积分榜' })

    await user.click(screen.getByRole('button', { name: '车队' }))

    const table = await screen.findByRole('table', { name: '车队积分榜' })
    expect(within(table).getAllByRole('row')).toHaveLength(1 + constructorStandingsFixture.length)
    expect(names()).toEqual(['迈凯伦', '红牛', '法拉利', '梅赛德斯'])
    expect(screen.getByLabelText('搜索车队')).toBeInTheDocument()
    expect(screen.getByText('显示 4 / 4')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: '生成分享图' })).not.toBeInTheDocument()
    expect(captured.props?.open).toBe(false)
    expect(screen.getByRole('columnheader', { name: /车队/ })).toBeInTheDocument()
    expect(screen.queryByRole('columnheader', { name: /车手/ })).not.toBeInTheDocument()
    expect(screen.getByRole('columnheader', { name: /胜场/ })).toBeInTheDocument()
  })

  it('车队积分榜支持搜索、空态与积分排序', async () => {
    const user = userEvent.setup()
    renderStandings()
    await screen.findByRole('table', { name: '车手积分榜' })
    await user.click(screen.getByRole('button', { name: '车队' }))
    await screen.findByRole('table', { name: '车队积分榜' })

    const search = screen.getByLabelText('搜索车队')
    await user.type(search, '红牛')
    expect(names()).toEqual(['红牛'])
    expect(screen.getByText('显示 1 / 4')).toBeInTheDocument()

    await user.clear(search)
    await user.type(search, '不存在的车队')
    expect(await screen.findByText('没有匹配的车队')).toBeInTheDocument()
    expect(screen.queryByRole('table')).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: '清除筛选' }))
    expect(names()).toHaveLength(constructorStandingsFixture.length)

    await user.click(screen.getByRole('button', { name: '按胜场排序' }))
    expect(headerTh('胜场')).toHaveAttribute('aria-sort', 'descending')
    expect(names()).toEqual(['迈凯伦', '红牛', '法拉利', '梅赛德斯'])

    await user.click(screen.getByRole('button', { name: '按胜场排序' }))
    expect(headerTh('胜场')).toHaveAttribute('aria-sort', 'ascending')
    expect(names()).toEqual(['梅赛德斯', '法拉利', '红牛', '迈凯伦'])
  })

  it('切换赛季会按赛季重新加载当前 tab 的积分榜', async () => {
    const user = userEvent.setup()
    renderStandings()
    await screen.findByRole('table', { name: '车手积分榜' })

    await user.selectOptions(screen.getByLabelText('选择赛季'), '2025')

    await waitFor(() => expect(screen.getByText('2025 赛季', { selector: 'p.sub' })).toBeInTheDocument())
    await waitFor(() =>
      expect(names()).toEqual(['马克斯·维斯塔潘', '兰多·诺里斯']),
    )
    expect(screen.getByText('显示 2 / 2')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: '车队' }))
    const table = await screen.findByRole('table', { name: '车队积分榜' })
    await waitFor(() => expect(within(table).getAllByRole('row')).toHaveLength(3))
    expect(names()).toEqual(['红牛', '迈凯伦'])

    await user.click(screen.getByRole('button', { name: '车手' }))
    await screen.findByRole('table', { name: '车手积分榜' })
    await waitFor(() => expect(names()).toEqual(['马克斯·维斯塔潘', '兰多·诺里斯']))
    expect(screen.getByLabelText('选择赛季')).toHaveValue('2025')
  })

  it('切换赛季或 tab 会清空搜索与排序状态', async () => {
    const user = userEvent.setup()
    renderStandings()
    await screen.findByRole('table', { name: '车手积分榜' })

    await user.type(screen.getByLabelText('搜索车手或车队'), '迈凯伦')
    await user.click(screen.getByRole('button', { name: '按积分排序' }))
    expect(headerTh('积分')).toHaveAttribute('aria-sort', 'descending')

    await user.click(screen.getByRole('button', { name: '车队' }))
    await screen.findByRole('table', { name: '车队积分榜' })
    expect(screen.getByLabelText('搜索车队')).toHaveValue('')
    expect(headerTh('积分')).toHaveAttribute('aria-sort', 'none')

    await user.type(screen.getByLabelText('搜索车队'), '法拉利')
    expect(screen.getByText('显示 1 / 4')).toBeInTheDocument()
    await user.selectOptions(screen.getByLabelText('选择赛季'), '2025')
    await waitFor(() => expect(screen.getByText('2025 赛季', { selector: 'p.sub' })).toBeInTheDocument())
    expect(screen.getByLabelText('搜索车队')).toHaveValue('')
  })

  it('分享入口仅车手 tab 显示，点击后打开对话框并传递原始前 5 名', async () => {
    const user = userEvent.setup()
    renderStandings()
    await screen.findByRole('table', { name: '车手积分榜' })

    expect(captured.props).toMatchObject({ open: false, kind: 'standings', season: 2026 })
    expect(captured.props?.standingsRows?.map((r) => r.driverId)).toEqual([
      'norris',
      'max_verstappen',
      'piastri',
      'leclerc',
      'russell',
    ])

    await user.click(screen.getByRole('button', { name: '生成分享图' }))

    expect(await screen.findByRole('dialog', { name: '分享卡预览' })).toBeInTheDocument()
    expect(captured.props).toMatchObject({ open: true, kind: 'standings', season: 2026 })
    expect(captured.props?.standingsRows).toHaveLength(5)
    expect(captured.props?.standingsRows?.[0].points).toBe(442)

    await user.click(screen.getByRole('button', { name: '车队' }))
    await screen.findByRole('table', { name: '车队积分榜' })
    expect(screen.queryByRole('dialog', { name: '分享卡预览' })).not.toBeInTheDocument()
    expect(captured.props?.open).toBe(false)
  })

  it('仅看关注会按关注过滤车手，但分享数据仍取原始积分榜前 5', async () => {
    const user = userEvent.setup()
    renderStandings()
    await screen.findByRole('table', { name: '车手积分榜' })

    const toggleOnlyFollowed = screen.getByRole('button', { name: '仅看关注' })
    expect(toggleOnlyFollowed).toHaveAttribute('aria-pressed', 'false')

    await user.click(screen.getByRole('button', { name: '关注 刘易斯·汉密尔顿' }))
    expect(screen.getByRole('button', { name: '取消关注 刘易斯·汉密尔顿' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    expect(names()[0]).toBe('刘易斯·汉密尔顿')
    expect(names()).toHaveLength(driverStandingsFixture.length)

    await user.click(toggleOnlyFollowed)
    expect(toggleOnlyFollowed).toHaveAttribute('aria-pressed', 'true')
    expect(names()).toEqual(['刘易斯·汉密尔顿'])
    expect(screen.getByText('显示 1 / 1')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: '生成分享图' }))
    await screen.findByRole('dialog', { name: '分享卡预览' })
    expect(captured.props?.standingsRows?.map((r) => r.driverId)).toEqual([
      'norris',
      'max_verstappen',
      'piastri',
      'leclerc',
      'russell',
    ])
    expect(captured.props?.standingsRows).toHaveLength(5)

    await user.click(toggleOnlyFollowed)
    expect(names()).toHaveLength(driverStandingsFixture.length)
    expect(names()).toContain('兰多·诺里斯')
    expect(window.localStorage.getItem('pitlane.follow.drivers')).toBe('["hamilton"]')
  })

  it('未关注任何人时开启仅看关注会显示引导空态', async () => {
    const user = userEvent.setup()
    renderStandings()
    await screen.findByRole('table', { name: '车手积分榜' })

    await user.click(screen.getByRole('button', { name: '仅看关注' }))

    expect(await screen.findByText('还没有关注的车手，点击星标即可关注')).toBeInTheDocument()
    expect(screen.queryByRole('table')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^(取消)?关注 / })).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: '仅看关注' }))
    expect(names()).toHaveLength(driverStandingsFixture.length)
  })

  it('车队 tab 的关注过滤与空态文案', async () => {
    const user = userEvent.setup()
    renderStandings()
    await screen.findByRole('table', { name: '车手积分榜' })
    await user.click(screen.getByRole('button', { name: '车队' }))
    await screen.findByRole('table', { name: '车队积分榜' })

    await user.click(screen.getByRole('button', { name: '仅看关注' }))
    expect(await screen.findByText('还没有关注的车队，点击星标即可关注')).toBeInTheDocument()
    expect(screen.queryByRole('table')).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: '仅看关注' }))
    expect(names()).toHaveLength(constructorStandingsFixture.length)

    await user.click(screen.getByRole('button', { name: '关注 红牛' }))
    expect(screen.getByRole('button', { name: '取消关注 红牛' })).toBeInTheDocument()
    expect(names()[0]).toBe('红牛')

    await user.click(screen.getByRole('button', { name: '仅看关注' }))
    expect(names()).toEqual(['红牛'])
    expect(screen.getByText('显示 1 / 1')).toBeInTheDocument()
    expect(window.localStorage.getItem('pitlane.follow.teams')).toBe('["red_bull"]')
  })

  it('积分榜接口失败时展示错误态并可重试', async () => {
    server.use(
      http.get(`${API_BASE}/standings/drivers`, () =>
        HttpResponse.json({ error: { message: '积分榜服务不可用' } }, { status: 500 }),
      ),
    )
    const user = userEvent.setup()
    renderStandings()

    expect(await screen.findByText('数据加载失败：积分榜服务不可用')).toBeInTheDocument()
    expect(screen.queryByRole('table')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: '生成分享图' })).toBeDisabled()

    server.resetHandlers()
    await user.click(screen.getByRole('button', { name: '重试' }))

    expect(await screen.findByRole('table', { name: '车手积分榜' })).toBeInTheDocument()
    expect(screen.queryByText('数据加载失败：积分榜服务不可用')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: '生成分享图' })).toBeEnabled()
  })

  it('赛季接口失败时展示错误态', async () => {
    server.use(
      http.get(`${API_BASE}/seasons`, () =>
        HttpResponse.json({ error: { message: '赛季服务异常' } }, { status: 500 }),
      ),
    )
    renderStandings()

    expect(await screen.findByText('数据加载失败：赛季服务异常')).toBeInTheDocument()
    expect(screen.queryByRole('table')).not.toBeInTheDocument()
  })

  it('该赛季没有积分数据时展示空态', async () => {
    server.use(
      http.get(`${API_BASE}/standings/drivers`, () => HttpResponse.json(apiEnvelope([]))),
    )
    renderStandings()

    expect(await screen.findByText('该赛季暂无积分数据')).toBeInTheDocument()
    expect(screen.queryByRole('table')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: '生成分享图' })).toBeDisabled()
  })

  it('积分榜加载期间展示加载态并禁用分享', async () => {
    server.use(
      http.get(`${API_BASE}/standings/drivers`, async () => {
        await delay(300)
        return HttpResponse.json(apiEnvelope(driverStandingsFixture))
      }),
    )
    renderStandings()

    expect(await screen.findByRole('heading', { name: '积分榜' })).toBeInTheDocument()
    expect(screen.getByText('加载中…')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '生成分享图' })).toBeDisabled()

    expect(await screen.findByRole('table', { name: '车手积分榜' })).toBeInTheDocument()
    expect(screen.queryByText('加载中…')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: '生成分享图' })).toBeEnabled()
  })

  it('车手与车队行内链接会跳转到对应详情路由', async () => {
    const user = userEvent.setup()
    const { unmount } = renderStandings()
    await screen.findByRole('table', { name: '车手积分榜' })

    const driverTable = screen.getByRole('table', { name: '车手积分榜' })
    const firstRow = within(driverTable).getAllByRole('row')[1]
    expect(within(firstRow).getAllByRole('link')[0]).toHaveAttribute('href', '/drivers/norris')

    await user.click(screen.getByRole('link', { name: '兰多·诺里斯' }))
    expect(await screen.findByText('车手详情页：norris')).toBeInTheDocument()
    unmount()

    renderStandings()
    await screen.findByRole('table', { name: '车手积分榜' })
    await user.click(screen.getByRole('button', { name: '车队' }))
    await screen.findByRole('table', { name: '车队积分榜' })
    const teamTable = screen.getByRole('table', { name: '车队积分榜' })
    const firstTeamRow = within(teamTable).getAllByRole('row')[1]
    expect(within(firstTeamRow).getAllByRole('link')[0]).toHaveAttribute('href', '/teams/mclaren')

    await user.click(screen.getByRole('link', { name: '迈凯伦' }))
    expect(await screen.findByText('车队详情页：mclaren')).toBeInTheDocument()
  })

  it('预览的原始前 5 数据在赛季切换后同步为该赛季前 5', async () => {
    const user = userEvent.setup()
    renderStandings()
    await screen.findByRole('table', { name: '车手积分榜' })
    expect(captured.props?.standingsRows?.map((r) => r.driverId)).toEqual(
      driverStandingsFixture.slice(0, 5).map((r) => r.driverId),
    )

    await user.selectOptions(screen.getByLabelText('选择赛季'), '2025')
    await waitFor(() => expect(screen.getByText('2025 赛季', { selector: 'p.sub' })).toBeInTheDocument())
    await waitFor(() =>
      expect(captured.props).toMatchObject({ season: 2025 }),
    )
    expect(captured.props?.standingsRows?.map((r) => r.driverId)).toEqual(
      driverStandings2025Fixture.slice(0, 5).map((r) => r.driverId),
    )
  })
})
