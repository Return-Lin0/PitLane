import { describe, expect, it } from 'vitest'
import { delay, http, HttpResponse } from 'msw'
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Route, Routes, useLocation } from 'react-router-dom'
import { Compare } from './Compare'
import { renderWithProviders } from '../test/test-utils'
import { server } from '../test/server'
import { API_BASE } from '../test/handlers'
import {
  apiEnvelope,
  compareDriversFixture,
  compareTeamsFixture,
  constructorsFixture,
  driversFixture,
} from '../test/fixtures'

function LocationProbe() {
  const location = useLocation()
  return <div data-testid="location">{location.pathname + location.search}</div>
}

function renderCompare(initialEntry = '/compare') {
  return renderWithProviders(
    <>
      <Routes>
        <Route path="/compare" element={<Compare />} />
      </Routes>
      <LocationProbe />
    </>,
    { initialEntries: [initialEntry] },
  )
}

function currentLocation(): string {
  return screen.getByTestId('location').textContent ?? ''
}

async function waitForOptions(label: '车手 A' | '车手 B' | '车队 A' | '车队 B') {
  await waitFor(() => expect(screen.getByLabelText(label)).toBeEnabled())
}

function metricRow(label: string): HTMLElement {
  const table = screen.getByRole('table')
  const row = within(table)
    .getAllByRole('row')
    .find((r) => within(r).queryByText(label, { selector: 'td' }))
  if (!row) throw new Error(`找不到指标行：${label}`)
  return row
}

describe('Compare 页面', () => {
  it('初始没有预选，展示引导空态并归一化 URL', async () => {
    renderCompare()

    expect(await screen.findByRole('heading', { name: '车手对比' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '车手对比' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: '车队对比' })).toHaveAttribute('aria-pressed', 'false')
    expect(screen.getByText('2026 赛季 · 选择两位车手并排比较')).toBeInTheDocument()
    await waitForOptions('车手 A')
    await waitForOptions('车手 B')

    expect(screen.getByLabelText('赛季')).toHaveValue('2026')
    expect(screen.getByLabelText('车手 A')).toHaveValue('')
    expect(screen.getByLabelText('车手 B')).toHaveValue('')
    expect(within(screen.getByLabelText('车手 A')).getAllByRole('option')).toHaveLength(
      driversFixture.length + 1,
    )
    expect(
      within(screen.getByLabelText('车手 A')).getByRole('option', { name: '选择车手 A' }),
    ).toBeInTheDocument()

    expect(screen.getByText('选择两位车手开始对比')).toBeInTheDocument()
    expect(
      screen.getByText(/从上方分别选择车手 A 和车手 B，将自动展示积分、分站冠军、领奖台等指标与近 5 场积分/),
    ).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: '指标对比' })).not.toBeInTheDocument()
    expect(screen.queryByRole('table')).not.toBeInTheDocument()
    expect(screen.queryByText('正在加载对比数据…')).not.toBeInTheDocument()
    expect(currentLocation()).toBe('/compare?type=drivers&season=2026')
  })

  it('只选择车手 A 时提示继续选择，并在 B 中禁用已选对象', async () => {
    const user = userEvent.setup()
    renderCompare()
    await screen.findByRole('heading', { name: '车手对比' })
    await waitForOptions('车手 A')

    await user.selectOptions(screen.getByLabelText('车手 A'), 'norris')

    expect(screen.getByLabelText('车手 A')).toHaveValue('norris')
    expect(
      await screen.findByText('已选择 兰多·诺里斯，请继续选择另一位车手'),
    ).toBeInTheDocument()
    expect(screen.getByText('两侧都选定后会自动加载对比数据。')).toBeInTheDocument()
    expect(within(screen.getByLabelText('车手 B')).getByRole('option', { name: '兰多·诺里斯' })).toBeDisabled()
    expect(within(screen.getByLabelText('车手 A')).getByRole('option', { name: '兰多·诺里斯' })).toBeEnabled()
    expect(screen.queryByRole('table')).not.toBeInTheDocument()
    await waitFor(() => expect(currentLocation()).toContain('a=norris'))
    expect(currentLocation()).not.toContain('b=')
  })

  it('选择车手 A/B 后展示对比卡片、指标表与近 5 场图表', async () => {
    const user = userEvent.setup()
    renderCompare()
    await screen.findByRole('heading', { name: '车手对比' })
    await waitForOptions('车手 A')

    await user.selectOptions(screen.getByLabelText('车手 A'), 'norris')
    await user.selectOptions(screen.getByLabelText('车手 B'), 'max_verstappen')

    expect(await screen.findByRole('heading', { name: '指标对比' })).toBeInTheDocument()
    await waitFor(() => {
      expect(currentLocation()).toContain('a=norris')
      expect(currentLocation()).toContain('b=max_verstappen')
    })
    expect(screen.getByLabelText('车手 A')).toHaveValue('norris')
    expect(screen.getByLabelText('车手 B')).toHaveValue('max_verstappen')

    // 身份卡
    expect(screen.getAllByText('兰多·诺里斯').length).toBeGreaterThan(0)
    expect(screen.getAllByText('马克斯·维斯塔潘').length).toBeGreaterThan(0)
    expect(screen.getByText('NOR')).toBeInTheDocument()
    expect(screen.getByText('VER')).toBeInTheDocument()
    expect(screen.getByText('#4')).toBeInTheDocument()
    expect(screen.getByText('#3')).toBeInTheDocument()
    expect(screen.getByText('第 1 名')).toBeInTheDocument()
    expect(screen.getByText('第 2 名')).toBeInTheDocument()
    expect(screen.getByText('英国')).toBeInTheDocument()
    expect(screen.getByText('荷兰')).toBeInTheDocument()
    expect(screen.getAllByText('迈凯伦').length).toBeGreaterThan(0)
    expect(screen.getByText('442')).toBeInTheDocument()

    // 指标表
    const table = screen.getByRole('table')
    expect(within(table).getAllByRole('columnheader').map((th) => th.textContent)).toEqual([
      '兰多·诺里斯',
      '指标',
      '马克斯·维斯塔潘',
    ])
    expect(within(table).getAllByRole('row')).toHaveLength(1 + 9)
    for (const label of [
      '积分',
      '分站冠军',
      '领奖台',
      '杆位',
      '最快圈',
      '平均发车顺位',
      '平均完赛顺位',
      '退赛',
      '近 5 场积分',
    ]) {
      expect(within(table).getByRole('cell', { name: label })).toBeInTheDocument()
    }

    const pointsRow = metricRow('积分')
    const pointsCells = within(pointsRow).getAllByRole('cell')
    expect(pointsCells[0]).toHaveTextContent('442')
    expect(pointsCells[0]).toHaveTextContent('更优')
    expect(pointsCells[2]).toHaveTextContent('401')
    expect(pointsCells[2]).not.toHaveTextContent('更优')

    // 缺失值不标更优，而是显示 —
    const fastestRow = metricRow('最快圈')
    const fastestCells = within(fastestRow).getAllByRole('cell')
    expect(fastestCells[0]).toHaveTextContent('5')
    expect(fastestCells[2].textContent?.trim()).toBe('—')
    expect(fastestCells[2]).not.toHaveTextContent('更优')

    // 越低越好的指标由 B 或 A 正确占据优势
    const gridRow = metricRow('平均发车顺位')
    const gridCells = within(gridRow).getAllByRole('cell')
    expect(gridCells[0]).toHaveTextContent('2.1')
    expect(gridCells[0]).toHaveTextContent('更优')
    expect(gridCells[2]).toHaveTextContent('2.8')
    expect(within(gridRow).getAllByText('基于 23 场')).toHaveLength(2)

    expect(screen.getAllByText('基于 23 场')).toHaveLength(4)
    expect(screen.getAllByText('更优')).toHaveLength(7)
    expect(
      screen.getByText('红色标记为指标更优的一方；平均顺位、退赛次数越低越好。缺失数据以 — 显示。'),
    ).toBeInTheDocument()

    // 近 5 场积分图表
    expect(screen.getByRole('heading', { name: '近 5 场积分' })).toBeInTheDocument()
    expect(
      screen.getByRole('img', { name: '兰多·诺里斯 · 澳大利亚（第 1 站） · 25 分' }),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('img', { name: '马克斯·维斯塔潘 · 巴林（第 4 站） · 未参赛' }),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('img', { name: '兰多·诺里斯 · 巴林（第 4 站） · 未参赛' }),
    ).toBeInTheDocument()
    expect(screen.getAllByRole('img', { name: /（第 \d+ 站）/ })).toHaveLength(10)
    for (const marker of ['R1', 'R2', 'R3', 'R4', 'R5']) {
      expect(screen.getByText(marker)).toBeInTheDocument()
    }
    expect(screen.getByText('未参赛')).toBeInTheDocument()
  })

  it('通过 URL 预选反向顺序时表头与更优侧跟随数据', async () => {
    renderCompare('/compare?type=drivers&season=2026&a=max_verstappen&b=norris')

    expect(await screen.findByRole('heading', { name: '指标对比' })).toBeInTheDocument()
    expect(screen.getByLabelText('车手 A')).toHaveValue('max_verstappen')
    expect(screen.getByLabelText('车手 B')).toHaveValue('norris')

    const table = screen.getByRole('table')
    expect(within(table).getAllByRole('columnheader').map((th) => th.textContent)).toEqual([
      '马克斯·维斯塔潘',
      '指标',
      '兰多·诺里斯',
    ])
    const pointsRow = within(table).getAllByRole('row')[1]
    expect(pointsRow).toHaveTextContent('积分')
    const cells = within(pointsRow).getAllByRole('cell')
    expect(cells[0]).toHaveTextContent('401')
    expect(cells[0]).not.toHaveTextContent('更优')
    expect(cells[2]).toHaveTextContent('442')
    expect(cells[2]).toHaveTextContent('更优')
    expect(
      screen.getByRole('img', { name: '马克斯·维斯塔潘 · 澳大利亚（第 1 站） · 18 分' }),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('img', { name: '兰多·诺里斯 · 中国（第 2 站） · 25 分' }),
    ).toBeInTheDocument()
    expect(currentLocation()).toBe(
      '/compare?type=drivers&season=2026&a=max_verstappen&b=norris',
    )
  })

  it('更换车手后重新请求；没有对比数据时展示空态，改回后可恢复对比', async () => {
    const user = userEvent.setup()
    renderCompare('/compare?type=drivers&season=2026&a=norris&b=max_verstappen')
    await screen.findByRole('heading', { name: '指标对比' })

    await user.selectOptions(screen.getByLabelText('车手 B'), 'piastri')

    expect(await screen.findByText('暂无对比数据')).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: '指标对比' })).not.toBeInTheDocument()
    expect(screen.getByLabelText('车手 B')).toHaveValue('piastri')
    expect(
      within(screen.getByLabelText('车手 A')).getByRole('option', { name: '奥斯卡·皮亚斯特里' }),
    ).toBeDisabled()
    expect(currentLocation()).toContain('b=piastri')

    await user.selectOptions(screen.getByLabelText('车手 B'), 'max_verstappen')
    expect(await screen.findByRole('heading', { name: '指标对比' })).toBeInTheDocument()
    expect(screen.queryByText('暂无对比数据')).not.toBeInTheDocument()
  })

  it('A/B 选择同一对象时展示校验提示且不发起对比', async () => {
    renderCompare('/compare?type=drivers&season=2026&a=norris&b=norris')

    expect(await screen.findByText('请选择不同的车手')).toBeInTheDocument()
    expect(screen.getByText('INVALID SELECTION')).toBeInTheDocument()
    expect(
      screen.getByText('A 和 B 不能是同一位车手，请修改其中一个选择。'),
    ).toBeInTheDocument()
    expect(screen.queryByRole('table')).not.toBeInTheDocument()
    expect(screen.queryByText('正在加载对比数据…')).not.toBeInTheDocument()
    expect(screen.queryByText('选择两位车手开始对比')).not.toBeInTheDocument()
    expect(screen.getByLabelText('车手 A')).toHaveValue('norris')
    expect(screen.getByLabelText('车手 B')).toHaveValue('norris')
  })

  it('切换到车队对比后选择车队 A/B 展示车队指标与图表', async () => {
    const user = userEvent.setup()
    renderCompare()
    await screen.findByRole('heading', { name: '车手对比' })
    await waitForOptions('车手 A')

    await user.click(screen.getByRole('button', { name: '车队对比' }))

    expect(await screen.findByRole('heading', { name: '车队对比' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '车队对比' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: '车手对比' })).toHaveAttribute('aria-pressed', 'false')
    expect(screen.getByText('2026 赛季 · 选择两支车队并排比较')).toBeInTheDocument()
    await waitForOptions('车队 A')
    await waitFor(() => expect(currentLocation()).toBe('/compare?type=teams&season=2026'))

    expect(screen.getByLabelText('车队 A')).toHaveValue('')
    expect(screen.getByLabelText('车队 B')).toHaveValue('')
    expect(within(screen.getByLabelText('车队 A')).getAllByRole('option')).toHaveLength(
      constructorsFixture.length + 1,
    )
    expect(screen.getByText('选择两支车队开始对比')).toBeInTheDocument()
    expect(screen.queryByLabelText('车手 A')).not.toBeInTheDocument()

    await user.selectOptions(screen.getByLabelText('车队 A'), 'mclaren')
    expect(await screen.findByText('已选择 迈凯伦，请继续选择另一支车队')).toBeInTheDocument()
    expect(
      within(screen.getByLabelText('车队 B')).getByRole('option', { name: '迈凯伦' }),
    ).toBeDisabled()

    await user.selectOptions(screen.getByLabelText('车队 B'), 'red_bull')

    expect(await screen.findByRole('heading', { name: '指标对比' })).toBeInTheDocument()
    const table = screen.getByRole('table')
    expect(within(table).getAllByRole('columnheader').map((th) => th.textContent)).toEqual([
      '迈凯伦',
      '指标',
      '红牛',
    ])
    expect(within(table).getAllByRole('row')).toHaveLength(1 + 6)
    for (const label of ['积分', '分站冠军', '领奖台', '平均完赛顺位', '退赛', '近 5 场积分']) {
      expect(within(table).getByRole('cell', { name: label })).toBeInTheDocument()
    }
    for (const label of ['杆位', '最快圈', '平均发车顺位']) {
      expect(within(table).queryByRole('cell', { name: label })).not.toBeInTheDocument()
    }
    const pointsCells = within(metricRow('积分')).getAllByRole('cell')
    expect(pointsCells[0]).toHaveTextContent('720')
    expect(pointsCells[0]).toHaveTextContent('更优')
    expect(pointsCells[2]).toHaveTextContent('600')
    expect(within(metricRow('积分')).queryAllByText('基于 23 场')).toHaveLength(0)
    expect(screen.getAllByText('基于 23 场')).toHaveLength(2)
    expect(screen.getAllByText('更优')).toHaveLength(6)
    expect(
      screen.getByRole('img', { name: '迈凯伦 · 澳大利亚（第 1 站） · 30 分' }),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('img', { name: '迈凯伦 · 巴林（第 4 站） · 未参赛' }),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('img', { name: '红牛 · 澳大利亚（第 1 站） · 18 分' }),
    ).toBeInTheDocument()
    expect(screen.getAllByRole('img', { name: /（第 \d+ 站）/ })).toHaveLength(10)
    expect(currentLocation()).toContain('type=teams')
    expect(currentLocation()).toContain('season=2026')
    expect(currentLocation()).toContain('a=mclaren')
    expect(currentLocation()).toContain('b=red_bull')

    // 切回车手对比会清空已选对象
    await user.click(screen.getByRole('button', { name: '车手对比' }))
    expect(await screen.findByRole('heading', { name: '车手对比' })).toBeInTheDocument()
    await waitForOptions('车手 A')
    expect(screen.getByLabelText('车手 A')).toHaveValue('')
    expect(screen.getByLabelText('车手 B')).toHaveValue('')
    expect(screen.getByText('选择两位车手开始对比')).toBeInTheDocument()
    expect(currentLocation()).toBe('/compare?type=drivers&season=2026')
    expect(screen.queryByRole('heading', { name: '指标对比' })).not.toBeInTheDocument()
  })

  it('切换赛季会清空 A/B 并展示该赛季选项或空态', async () => {
    const user = userEvent.setup()
    renderCompare('/compare?type=drivers&season=2026&a=norris&b=max_verstappen')
    await screen.findByRole('heading', { name: '指标对比' })

    await user.selectOptions(screen.getByLabelText('赛季'), '2025')

    expect(await screen.findByText('该赛季暂无车手数据')).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: '指标对比' })).not.toBeInTheDocument()
    expect(screen.getByText('2025 赛季 · 选择两位车手并排比较')).toBeInTheDocument()
    expect(screen.getByLabelText('赛季')).toHaveValue('2025')
    expect(screen.getByLabelText('车手 A')).toBeDisabled()
    expect(screen.getByLabelText('车手 B')).toBeDisabled()
    await waitFor(() => {
      expect(currentLocation()).toBe('/compare?type=drivers&season=2025')
    })

    await user.click(screen.getByRole('button', { name: '车队对比' }))
    expect(await screen.findByText('该赛季暂无车队数据')).toBeInTheDocument()
    expect(screen.getByText('2025 赛季 · 选择两支车队并排比较')).toBeInTheDocument()
    expect(currentLocation()).toBe('/compare?type=teams&season=2025')
    expect(screen.queryByText('该赛季暂无车手数据')).not.toBeInTheDocument()

    await user.selectOptions(screen.getByLabelText('赛季'), '2026')
    await waitForOptions('车队 A')
    expect(screen.getByText('选择两支车队开始对比')).toBeInTheDocument()
    expect(currentLocation()).toBe('/compare?type=teams&season=2026')
  })

  it('无效的赛季与车手参数会被 URL 归一化移除', async () => {
    renderCompare('/compare?type=teams&season=2099&a=norris&b=ghost')

    expect(await screen.findByRole('heading', { name: '车队对比' })).toBeInTheDocument()
    await waitForOptions('车队 A')
    await waitFor(() => expect(currentLocation()).toBe('/compare?type=teams&season=2026'))
    expect(screen.getByLabelText('赛季')).toHaveValue('2026')
    expect(screen.getByLabelText('车队 A')).toHaveValue('')
    expect(screen.getByLabelText('车队 B')).toHaveValue('')
    expect(screen.getByText('选择两支车队开始对比')).toBeInTheDocument()
  })

  it('只丢弃不在当季选项里的 a，保留有效的 b', async () => {
    renderCompare('/compare?type=drivers&season=2026&a=ghost&b=piastri')

    expect(
      await screen.findByText('已选择 奥斯卡·皮亚斯特里，请继续选择另一位车手'),
    ).toBeInTheDocument()
    await waitFor(() =>
      expect(currentLocation()).toBe('/compare?type=drivers&season=2026&b=piastri'),
    )
    expect(screen.getByLabelText('车手 A')).toHaveValue('')
    expect(screen.getByLabelText('车手 B')).toHaveValue('piastri')
    expect(
      within(screen.getByLabelText('车手 A')).getByRole('option', { name: '奥斯卡·皮亚斯特里' }),
    ).toBeDisabled()
    expect(screen.queryByRole('table')).not.toBeInTheDocument()
  })

  it('选项列表加载失败时展示错误态并可重试', async () => {
    server.use(
      http.get(`${API_BASE}/drivers`, () =>
        HttpResponse.json({ error: { message: '车手列表加载失败' } }, { status: 500 }),
      ),
    )
    const user = userEvent.setup()
    renderCompare()

    expect(await screen.findByText('数据加载失败：车手列表加载失败')).toBeInTheDocument()
    expect(screen.getByLabelText('车手 A')).toBeDisabled()
    expect(screen.getByRole('button', { name: '重试' })).toBeInTheDocument()

    server.resetHandlers()
    await user.click(screen.getByRole('button', { name: '重试' }))

    await waitForOptions('车手 A')
    expect(screen.getByText('选择两位车手开始对比')).toBeInTheDocument()
    expect(screen.queryByText('数据加载失败：车手列表加载失败')).not.toBeInTheDocument()
  })

  it('对比接口报错时展示错误态，重试后恢复对比', async () => {
    server.use(
      http.get(`${API_BASE}/compare/drivers`, () =>
        HttpResponse.json({ error: { message: '对比服务不可用' } }, { status: 500 }),
      ),
    )
    const user = userEvent.setup()
    renderCompare()
    await screen.findByRole('heading', { name: '车手对比' })
    await waitForOptions('车手 A')

    await user.selectOptions(screen.getByLabelText('车手 A'), 'norris')
    await user.selectOptions(screen.getByLabelText('车手 B'), 'max_verstappen')

    expect(await screen.findByText('数据加载失败：对比服务不可用')).toBeInTheDocument()
    expect(screen.queryByRole('table')).not.toBeInTheDocument()

    server.resetHandlers()
    await user.click(screen.getByRole('button', { name: '重试' }))

    expect(await screen.findByRole('heading', { name: '指标对比' })).toBeInTheDocument()
    expect(screen.queryByText('数据加载失败：对比服务不可用')).not.toBeInTheDocument()
    expect(screen.getAllByRole('img', { name: /（第 \d+ 站）/ })).toHaveLength(10)
  })

  it('对比数据加载期间展示加载提示', async () => {
    server.use(
      http.get(`${API_BASE}/compare/drivers`, async () => {
        await delay(250)
        return HttpResponse.json(apiEnvelope(compareDriversFixture))
      }),
    )
    const user = userEvent.setup()
    renderCompare()
    await screen.findByRole('heading', { name: '车手对比' })
    await waitForOptions('车手 A')

    await user.selectOptions(screen.getByLabelText('车手 A'), 'norris')
    await user.selectOptions(screen.getByLabelText('车手 B'), 'max_verstappen')

    expect(await screen.findByText('正在加载对比数据…')).toBeInTheDocument()
    expect(screen.queryByRole('table')).not.toBeInTheDocument()

    expect(await screen.findByRole('heading', { name: '指标对比' })).toBeInTheDocument()
    expect(screen.queryByText('正在加载对比数据…')).not.toBeInTheDocument()
  })

  it('按 teams 类型返回的对比数据同样展示 6 项车队指标', async () => {
    server.use(
      http.get(`${API_BASE}/compare/teams`, () =>
        HttpResponse.json(apiEnvelope(compareTeamsFixture)),
      ),
    )
    renderCompare('/compare?type=teams&season=2026&a=mclaren&b=red_bull')

    expect(await screen.findByRole('heading', { name: '指标对比' })).toBeInTheDocument()
    const table = screen.getByRole('table')
    expect(within(table).getAllByRole('row')).toHaveLength(1 + 6)
    const cells = within(metricRow('平均完赛顺位')).getAllByRole('cell')
    expect(cells[0]).toHaveTextContent('2.5')
    expect(cells[0]).toHaveTextContent('更优')
    expect(cells[2]).toHaveTextContent('2.9')
  })

  it('赛季接口失败时展示错误态', async () => {
    server.use(
      http.get(`${API_BASE}/seasons`, () =>
        HttpResponse.json({ error: { message: '赛季服务异常' } }, { status: 500 }),
      ),
    )
    renderCompare()

    expect(await screen.findByText('数据加载失败：赛季服务异常')).toBeInTheDocument()
    expect(screen.queryByLabelText('车手 A')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: '车手对比' })).not.toBeInTheDocument()
  })
})
