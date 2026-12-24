import { describe, expect, it, vi } from 'vitest'
import { delay, http, HttpResponse } from 'msw'
import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Route, Routes } from 'react-router-dom'
import { Results } from './Results'
import { renderWithProviders } from '../test/test-utils'
import { server } from '../test/server'
import { API_BASE } from '../test/handlers'
import {
  apiEnvelope,
  practiceResultsFixture,
  qualifyingResultsFixture,
  raceResultsFixture,
} from '../test/fixtures'
import type { ComponentProps } from 'react'
import type { ShareCardDialog } from '../components/ShareCardDialog'

type ShareDialogProps = ComponentProps<typeof ShareCardDialog>

const captured = vi.hoisted(() => ({ props: null as ShareDialogProps | null }))

vi.mock('../components/ShareCardDialog', () => ({
  ShareCardDialog: (props: ShareDialogProps) => {
    captured.props = props
    return props.open ? <div role="dialog" aria-label="分享卡预览">分享卡已打开</div> : null
  },
}))

function renderResults() {
  return renderWithProviders(
    <Routes>
      <Route path="/results" element={<Results />} />
    </Routes>,
    { initialEntries: ['/results'] },
  )
}

describe('Results', () => {
  it('默认展示最新已结束分站的 2026 赛季正赛结果', async () => {
    renderResults()
    expect(screen.getByText('加载中…')).toBeInTheDocument()

    const table = await screen.findByRole('table')
    expect(screen.getByRole('heading', { name: '赛果' })).toBeInTheDocument()
    expect(screen.getByLabelText('选择赛季')).toHaveValue('2026')
    expect(screen.getByLabelText('选择分站')).toHaveValue('2')
    expect(screen.getByText('2026 赛季 · 第 2 站 · 上海国际赛车场')).toBeInTheDocument()

    expect(screen.getAllByRole('row')).toHaveLength(1 + raceResultsFixture.length)
    expect(screen.getByText('兰多·诺里斯')).toBeInTheDocument()
    expect(screen.getByText('1:23:43.456')).toBeInTheDocument()
    expect(screen.getByText('+12.345')).toBeInTheDocument()
    expect(screen.getByText('+1 圈')).toBeInTheDocument()
    expect(screen.getByText('FL')).toBeInTheDocument()
    expect(screen.getByText('退赛')).toBeInTheDocument()
    expect(screen.getByText('套圈完赛')).toBeInTheDocument()
    expect(screen.getAllByText('完赛').length).toBeGreaterThan(0)

    for (const header of ['名次', '车手', '车队', '发车', '圈数', '圈速', '时间 / 差距', '状态', '积分']) {
      expect(screen.getByRole('columnheader', { name: header })).toBeInTheDocument()
    }
    expect(screen.queryByRole('columnheader', { name: 'Q1' })).not.toBeInTheDocument()

    expect(screen.getByRole('button', { name: '生成分享图' })).toBeEnabled()
    for (const tab of ['正赛', '排位', '一练']) {
      expect(screen.getByRole('button', { name: tab })).toBeInTheDocument()
    }
    expect(screen.queryByRole('button', { name: '三练' })).not.toBeInTheDocument()
    expect(table).toBeInTheDocument()
  })

  it('切换到排位后只展示排位数据并隐藏分享入口', async () => {
    const user = userEvent.setup()
    renderResults()
    await screen.findByRole('table')
    expect(screen.getByRole('button', { name: '生成分享图' })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: '排位' }))

    await waitFor(() =>
      expect(screen.getByRole('columnheader', { name: 'Q1' })).toBeInTheDocument(),
    )
    expect(screen.getByRole('columnheader', { name: 'Q2' })).toBeInTheDocument()
    expect(screen.getByRole('columnheader', { name: 'Q3' })).toBeInTheDocument()
    expect(screen.queryByRole('columnheader', { name: '发车' })).not.toBeInTheDocument()
    expect(screen.queryByRole('columnheader', { name: '积分' })).not.toBeInTheDocument()
    expect(screen.queryByRole('columnheader', { name: '时间 / 差距' })).not.toBeInTheDocument()
    expect(screen.getAllByText('1:30.345').length).toBeGreaterThan(0)
    expect(screen.getAllByText('1:30.777').length).toBeGreaterThan(0)
    expect(screen.getAllByRole('row')).toHaveLength(1 + qualifyingResultsFixture.length)
    expect(screen.getByText('马克斯·维斯塔潘')).toBeInTheDocument()
    expect(screen.queryByText('奥斯卡·皮亚斯特里')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: '生成分享图' })).not.toBeInTheDocument()
    expect(screen.queryByRole('dialog', { name: '分享卡预览' })).not.toBeInTheDocument()
    expect(captured.props?.open).toBe(false)
  })

  it('切换到一练后展示练习数据且没有排位列', async () => {
    const user = userEvent.setup()
    renderResults()
    await screen.findByRole('table')

    await user.click(screen.getByRole('button', { name: '一练' }))

    await waitFor(() =>
      expect(screen.getAllByRole('row')).toHaveLength(1 + practiceResultsFixture.length),
    )
    expect(screen.queryByRole('columnheader', { name: 'Q1' })).not.toBeInTheDocument()
    expect(screen.getByRole('columnheader', { name: '圈速' })).toBeInTheDocument()
    expect(screen.getByText('夏尔·勒克莱尔')).toBeInTheDocument()
    expect(screen.getByText('1:36.000')).toBeInTheDocument()
    expect(screen.queryByRole('columnheader', { name: '发车' })).not.toBeInTheDocument()
    expect(screen.queryByRole('columnheader', { name: '积分' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: '生成分享图' })).not.toBeInTheDocument()
  })

  it('从其他场次切回正赛会恢复分享入口', async () => {
    const user = userEvent.setup()
    renderResults()
    await screen.findByRole('table')

    await user.click(screen.getByRole('button', { name: '排位' }))
    await waitFor(() =>
      expect(screen.queryByRole('button', { name: '生成分享图' })).not.toBeInTheDocument(),
    )

    await user.click(screen.getByRole('button', { name: '正赛' }))
    await waitFor(() =>
      expect(screen.getByRole('button', { name: '生成分享图' })).toBeEnabled(),
    )
    expect(screen.getByRole('columnheader', { name: '发车' })).toBeInTheDocument()
    expect(screen.queryByRole('columnheader', { name: 'Q1' })).not.toBeInTheDocument()
  })

  it('点击分享入口会以本场正赛数据打开分享卡对话框', async () => {
    const user = userEvent.setup()
    renderResults()
    await screen.findByRole('table')

    await user.click(screen.getByRole('button', { name: '生成分享图' }))

    expect(await screen.findByRole('dialog', { name: '分享卡预览' })).toBeInTheDocument()
    expect(captured.props).toMatchObject({
      open: true,
      kind: 'race',
      season: 2026,
      round: 2,
    })
    expect(captured.props?.rows).toHaveLength(raceResultsFixture.length)
    expect(captured.props?.race?.name).toBe('Chinese Grand Prix')
  })

  it('赛果接口失败时展示错误态、禁用分享并可重试恢复', async () => {
    server.use(
      http.get(`${API_BASE}/races/2026/2/results`, () =>
        HttpResponse.json({ error: { message: '赛果服务不可用' } }, { status: 500 }),
      ),
    )
    const user = userEvent.setup()
    renderResults()

    expect(await screen.findByText('数据加载失败：赛果服务不可用')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: '赛果' })).toBeInTheDocument()
    expect(screen.queryByRole('table')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: '生成分享图' })).toBeDisabled()

    server.resetHandlers()
    await user.click(screen.getByRole('button', { name: '重试' }))

    await waitFor(() =>
      expect(screen.getAllByRole('row')).toHaveLength(1 + raceResultsFixture.length),
    )
    expect(screen.queryByText('数据加载失败：赛果服务不可用')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: '生成分享图' })).toBeEnabled()
  })

  it('赛季接口失败时展示错误态', async () => {
    server.use(
      http.get(`${API_BASE}/seasons`, () =>
        HttpResponse.json({ error: { message: '赛季服务异常' } }, { status: 500 }),
      ),
    )
    renderResults()

    expect(await screen.findByText('数据加载失败：赛季服务异常')).toBeInTheDocument()
    expect(screen.queryByRole('table')).not.toBeInTheDocument()
  })

  it('场次没有成绩时展示空态并禁用分享', async () => {
    server.use(
      http.get(`${API_BASE}/races/2026/2/results`, () => HttpResponse.json(apiEnvelope([]))),
    )
    renderResults()

    expect(await screen.findByText('该场次暂无成绩数据')).toBeInTheDocument()
    expect(screen.queryByRole('table')).not.toBeInTheDocument()
    expect(screen.getByText('2026 赛季 · 第 2 站 · 上海国际赛车场')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '生成分享图' })).toBeDisabled()
  })

  it('结果加载期间保持加载态并禁用分享', async () => {
    server.use(
      http.get(`${API_BASE}/races/2026/2/results`, async () => {
        await delay(300)
        return HttpResponse.json(apiEnvelope(raceResultsFixture))
      }),
    )
    renderResults()

    expect(await screen.findByRole('heading', { name: '赛果' })).toBeInTheDocument()
    expect(await screen.findByLabelText('选择分站')).toHaveValue('2')
    expect(screen.getByText('加载中…')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '生成分享图' })).toBeDisabled()

    await waitFor(() =>
      expect(screen.getAllByRole('row')).toHaveLength(1 + raceResultsFixture.length),
    )
    expect(screen.queryByText('加载中…')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: '生成分享图' })).toBeEnabled()
  })

  it('切换分站后会重新拉取对应分站的正赛结果', async () => {
    const user = userEvent.setup()
    renderResults()
    await screen.findByRole('table')

    await user.click(screen.getByRole('button', { name: '排位' }))
    await waitFor(() =>
      expect(screen.getByRole('columnheader', { name: 'Q1' })).toBeInTheDocument(),
    )

    await user.selectOptions(screen.getByLabelText('选择分站'), '1')

    await waitFor(() =>
      expect(screen.getByRole('button', { name: '生成分享图' })).toBeEnabled(),
    )
    expect(screen.getByLabelText('选择分站')).toHaveValue('1')
    expect(screen.getByText('2026 赛季 · 第 1 站 · 阿尔伯特公园赛道')).toBeInTheDocument()
    expect(screen.getAllByRole('row')).toHaveLength(1 + raceResultsFixture.length)
    expect(captured.props).toMatchObject({ open: false, round: 1 })
  })
})
