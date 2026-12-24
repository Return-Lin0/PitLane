import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { describe, expect, it } from 'vitest'
import { BoardDataTable, type BoardColumn, type BoardSort } from './BoardDataTable'

interface Row {
  id: string
  name: string
  team: string
  points: number
  note?: string
}

const ROWS: Row[] = [
  { id: 'r1', name: '兰多·诺里斯', team: '迈凯伦', points: 442, note: '卫冕冠军' },
  { id: 'r2', name: '奥斯卡·皮亚斯特里', team: '迈凯伦', points: 380 },
  { id: 'r3', name: '夏尔·勒克莱尔', team: '法拉利', points: 350 },
]

const COLUMNS: BoardColumn<Row>[] = [
  { id: 'name', label: '车手', sortable: true, render: (r) => <a href={`/drivers/${r.id}`}>{r.name}</a> },
  { id: 'team', label: '车队', sortable: true, sortInitial: 'asc', render: (r) => r.team },
  { id: 'points', label: '积分', sortable: true, sortInitial: 'desc', align: 'right', render: (r) => r.points },
  { id: 'note', label: '备注', render: (r) => r.note ?? '—' },
]

interface HarnessProps {
  rows?: Row[]
  columns?: BoardColumn<Row>[]
  initialQuery?: string
  initialSort?: BoardSort | null
  emptyText?: string
  onSortSpy?: (id: string, initialDir: 'asc' | 'desc') => void
  onResetSpy?: () => void
}

/**
 * BoardDataTable 是受控组件：过滤/排序状态由父级持有。
 * 这里用最小父级状态模拟页面接线，验证组件自身的工具条、空态、表头按钮与回调契约。
 */
function Harness({
  rows = ROWS,
  columns = COLUMNS,
  initialQuery = '',
  initialSort = null,
  emptyText = '没有匹配的车手',
  onSortSpy,
  onResetSpy,
}: HarnessProps) {
  const [query, setQuery] = useState(initialQuery)
  const [sort, setSort] = useState<BoardSort | null>(initialSort)

  const q = query.trim().toLowerCase()
  const visible = q === '' ? rows : rows.filter((r) => r.name.toLowerCase().includes(q) || r.team.toLowerCase().includes(q))

  const handleSort = (id: string, initialDir: 'asc' | 'desc') => {
    onSortSpy?.(id, initialDir)
    setSort((cur) => {
      if (!cur || cur.id !== id) return { id, dir: initialDir }
      if (cur.dir === initialDir) return { id, dir: initialDir === 'asc' ? 'desc' : 'asc' }
      return null
    })
  }

  const handleReset = () => {
    onResetSpy?.()
    setQuery('')
    setSort(null)
  }

  return (
    <BoardDataTable<Row>
      columns={columns}
      rows={visible}
      rowKey={(r) => r.id}
      rowAttrs={(r) => ({ 'data-flip-id': r.id })}
      query={query}
      onQueryChange={setQuery}
      placeholder="搜索车手或车队"
      sort={sort}
      onSort={handleSort}
      onReset={handleReset}
      filteredCount={visible.length}
      totalCount={rows.length}
      emptyText={emptyText}
      ariaLabel="测试积分榜"
    />
  )
}

function headerOf(name: string): HTMLElement {
  const button = screen.getByRole('button', { name })
  const th = button.closest('th')
  if (!th) throw new Error(`未找到按钮所在表头：${name}`)
  return th
}

describe('BoardDataTable：初始渲染与自定义单元格', () => {
  it('渲染表格、初始数据行、自定义单元格与行属性', () => {
    render(<Harness />)

    const table = screen.getByRole('table', { name: '测试积分榜' })
    expect(table).toBeInTheDocument()

    // 表头四列
    for (const label of ['车手', '车队', '积分', '备注']) {
      expect(within(table).getByText(label)).toBeInTheDocument()
    }

    // 初始三行数据
    const bodyRows = within(table).getAllByRole('row').slice(1)
    expect(bodyRows).toHaveLength(3)
    expect(bodyRows[0]).toHaveAttribute('data-flip-id', 'r1')
    expect(bodyRows[2]).toHaveAttribute('data-flip-id', 'r3')

    // 自定义单元格渲染：第一列渲染为链接，备注缺值显示 —
    const link = within(bodyRows[0]).getByRole('link', { name: '兰多·诺里斯' })
    expect(link).toHaveAttribute('href', '/drivers/r1')
    expect(within(bodyRows[1]).getByRole('link', { name: '奥斯卡·皮亚斯特里' })).toHaveAttribute('href', '/drivers/r2')
    expect(within(bodyRows[2]).getByText('—')).toBeInTheDocument()
    expect(within(bodyRows[0]).getByText('卫冕冠军')).toBeInTheDocument()
  })

  it('计数区域带 aria-live=polite，搜索框按 placeholder 提供可访问名称', () => {
    render(<Harness />)
    const count = screen.getByText('显示 3 / 3')
    expect(count).toHaveAttribute('aria-live', 'polite')

    const search = screen.getByRole('searchbox', { name: '搜索车手或车队' })
    expect(search).toHaveAttribute('placeholder', '搜索车手或车队')
    expect(search).toHaveValue('')
  })

  it('初始无搜索/排序时不显示“恢复默认”“清除筛选”', () => {
    render(<Harness />)
    expect(screen.queryByRole('button', { name: '恢复默认' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: '清除筛选' })).not.toBeInTheDocument()
  })

  it('只有空白查询时不视为已筛选，不显示清除按钮', () => {
    render(<Harness initialQuery="   " />)
    expect(screen.getByRole('searchbox')).toHaveValue('   ')
    expect(screen.queryByRole('button', { name: '清除筛选' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: '恢复默认' })).not.toBeInTheDocument()
    expect(screen.getByText('显示 3 / 3')).toBeInTheDocument()
  })

  it('非排序列没有排序按钮与 aria-sort', () => {
    render(<Harness />)
    const noteHeader = screen.getByRole('columnheader', { name: '备注' })
    expect(within(noteHeader).queryByRole('button')).not.toBeInTheDocument()
    expect(noteHeader).not.toHaveAttribute('aria-sort')
  })
})

describe('BoardDataTable：搜索过滤与空态（真实用户输入）', () => {
  it('输入车队关键字后父级过滤、计数更新并出现清除筛选', async () => {
    const user = userEvent.setup()
    render(<Harness />)
    const search = screen.getByRole('searchbox', { name: '搜索车手或车队' })

    await user.type(search, '迈凯伦')

    expect(search).toHaveValue('迈凯伦')
    expect(screen.getByText('显示 2 / 3')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: '兰多·诺里斯' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: '奥斯卡·皮亚斯特里' })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: '夏尔·勒克莱尔' })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: '清除筛选' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '恢复默认' })).toBeInTheDocument()
  })

  it('搜索无结果时展示 emptyText，表格移除但计数仍可读', async () => {
    const user = userEvent.setup()
    render(<Harness />)

    await user.type(screen.getByRole('searchbox', { name: '搜索车手或车队' }), '不存在的车手')

    expect(screen.getByText('没有匹配的车手')).toBeInTheDocument()
    expect(screen.queryByRole('table', { name: '测试积分榜' })).not.toBeInTheDocument()
    expect(screen.getByText('显示 0 / 3')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '清除筛选' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '恢复默认' })).toBeInTheDocument()
  })

  it('点击“清除筛选”只清空查询，恢复全部行', async () => {
    const user = userEvent.setup()
    render(<Harness />)
    const search = screen.getByRole('searchbox', { name: '搜索车手或车队' })
    await user.type(search, '法拉利')
    expect(screen.getByText('显示 1 / 3')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: '清除筛选' }))

    expect(search).toHaveValue('')
    expect(screen.getByText('显示 3 / 3')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: '清除筛选' })).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: '兰多·诺里斯' })).toBeInTheDocument()
  })

  it('rows 为空且无查询时直接渲染 emptyText，不显示表格', () => {
    render(<Harness rows={[]} emptyText="该赛季暂无积分数据" />)
    expect(screen.getByText('该赛季暂无积分数据')).toBeInTheDocument()
    expect(screen.queryByRole('table')).not.toBeInTheDocument()
    expect(screen.getByText('显示 0 / 0')).toBeInTheDocument()
    // 未处于搜索/排序状态：不显示恢复默认
    expect(screen.queryByRole('button', { name: '恢复默认' })).not.toBeInTheDocument()
  })
})

describe('BoardDataTable：三态排序（父级实现，组件暴露 aria-sort 与回调）', () => {
  it('升序 → 降序 → 默认 三态循环，并按 sortInitial 决定首击方向', async () => {
    const user = userEvent.setup()
    const calls: Array<[string, string]> = []
    render(<Harness onSortSpy={(id, dir) => calls.push([id, dir])} />)

    // 车手列 sortInitial 默认 asc
    const driverHeader = headerOf('按车手排序')
    expect(driverHeader).toHaveAttribute('aria-sort', 'none')

    await user.click(screen.getByRole('button', { name: '按车手排序' }))
    expect(calls.at(-1)).toEqual(['name', 'asc'])
    expect(driverHeader).toHaveAttribute('aria-sort', 'ascending')
    expect(within(driverHeader).getByText('↑')).toHaveAttribute('aria-hidden', 'true')

    await user.click(screen.getByRole('button', { name: '按车手排序' }))
    expect(calls.at(-1)).toEqual(['name', 'asc'])
    expect(driverHeader).toHaveAttribute('aria-sort', 'descending')
    expect(within(driverHeader).getByText('↓')).toHaveAttribute('aria-hidden', 'true')

    await user.click(screen.getByRole('button', { name: '按车手排序' }))
    expect(calls.at(-1)).toEqual(['name', 'asc'])
    expect(driverHeader).toHaveAttribute('aria-sort', 'none')
    expect(within(driverHeader).getByText('—')).toHaveAttribute('aria-hidden', 'true')
    // 三次点击后回到无排序状态
    expect(screen.queryByRole('button', { name: '恢复默认' })).not.toBeInTheDocument()
  })

  it('sortInitial=desc 的列（积分）首击为降序，再击升序，第三击回默认', async () => {
    const user = userEvent.setup()
    const calls: Array<[string, string]> = []
    render(<Harness onSortSpy={(id, dir) => calls.push([id, dir])} />)

    const pointsHeader = headerOf('按积分排序')
    await user.click(screen.getByRole('button', { name: '按积分排序' }))
    expect(calls.at(-1)).toEqual(['points', 'desc'])
    expect(pointsHeader).toHaveAttribute('aria-sort', 'descending')

    await user.click(screen.getByRole('button', { name: '按积分排序' }))
    expect(calls.at(-1)).toEqual(['points', 'desc'])
    expect(pointsHeader).toHaveAttribute('aria-sort', 'ascending')

    await user.click(screen.getByRole('button', { name: '按积分排序' }))
    expect(pointsHeader).toHaveAttribute('aria-sort', 'none')
  })

  it('切换到另一列时旧列恢复 none，新列按自身 sortInitial 开始', async () => {
    const user = userEvent.setup()
    render(<Harness />)

    await user.click(screen.getByRole('button', { name: '按车手排序' }))
    expect(headerOf('按车手排序')).toHaveAttribute('aria-sort', 'ascending')
    expect(headerOf('按积分排序')).toHaveAttribute('aria-sort', 'none')

    await user.click(screen.getByRole('button', { name: '按积分排序' }))
    expect(headerOf('按积分排序')).toHaveAttribute('aria-sort', 'descending')
    expect(headerOf('按车手排序')).toHaveAttribute('aria-sort', 'none')
  })

  it('初始传入排序时直接反映 aria-sort，且展示“恢复默认”', () => {
    render(<Harness initialSort={{ id: 'points', dir: 'desc' }} />)
    expect(headerOf('按积分排序')).toHaveAttribute('aria-sort', 'descending')
    expect(headerOf('按车手排序')).toHaveAttribute('aria-sort', 'none')
    expect(screen.getByRole('button', { name: '恢复默认' })).toBeInTheDocument()
  })
})

describe('BoardDataTable：恢复默认', () => {
  it('点击“恢复默认”同时重置查询与排序并通知父级', async () => {
    const user = userEvent.setup()
    let resetCount = 0
    render(<Harness onResetSpy={() => (resetCount += 1)} />)

    const search = screen.getByRole('searchbox', { name: '搜索车手或车队' })
    await user.type(search, '迈凯伦')
    await user.click(screen.getByRole('button', { name: '按积分排序' }))
    expect(headerOf('按积分排序')).toHaveAttribute('aria-sort', 'descending')
    expect(screen.getByText('显示 2 / 3')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: '恢复默认' }))

    expect(resetCount).toBe(1)
    expect(search).toHaveValue('')
    expect(screen.getByText('显示 3 / 3')).toBeInTheDocument()
    expect(headerOf('按积分排序')).toHaveAttribute('aria-sort', 'none')
    expect(headerOf('按车手排序')).toHaveAttribute('aria-sort', 'none')
    expect(screen.queryByRole('button', { name: '恢复默认' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: '清除筛选' })).not.toBeInTheDocument()
  })

  it('仅排序时也显示“恢复默认”，点击后回到未排序', async () => {
    const user = userEvent.setup()
    render(<Harness />)
    expect(screen.queryByRole('button', { name: '恢复默认' })).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: '按车队排序' }))
    expect(screen.queryByRole('button', { name: '清除筛选' })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: '恢复默认' })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: '恢复默认' }))
    expect(headerOf('按车队排序')).toHaveAttribute('aria-sort', 'none')
    expect(screen.queryByRole('button', { name: '恢复默认' })).not.toBeInTheDocument()
  })
})

describe('BoardDataTable：键盘可访问性', () => {
  it('排序按钮可 Tab 聚焦，Enter 与空格都能触发排序', async () => {
    const user = userEvent.setup()
    const calls: Array<[string, string]> = []
    render(<Harness onSortSpy={(id, dir) => calls.push([id, dir])} />)

    await user.tab()
    expect(screen.getByRole('searchbox', { name: '搜索车手或车队' })).toHaveFocus()

    await user.tab()
    const sortButton = screen.getByRole('button', { name: '按车手排序' })
    expect(sortButton).toHaveFocus()

    await user.keyboard('{Enter}')
    expect(calls).toEqual([['name', 'asc']])
    expect(headerOf('按车手排序')).toHaveAttribute('aria-sort', 'ascending')

    await user.keyboard(' ')
    expect(calls).toEqual([
      ['name', 'asc'],
      ['name', 'asc'],
    ])
    expect(headerOf('按车手排序')).toHaveAttribute('aria-sort', 'descending')
  })

  it('键盘可操作“恢复默认”按钮', async () => {
    const user = userEvent.setup()
    render(<Harness initialSort={{ id: 'name', dir: 'asc' }} />)

    const reset = screen.getByRole('button', { name: '恢复默认' })
    await user.tab()
    expect(screen.getByRole('searchbox')).toHaveFocus()
    // 工具条按钮在 DOM 中位于表格之前：“恢复默认”紧随搜索框
    await user.tab()
    expect(reset).toHaveFocus()
    await user.keyboard('{Enter}')
    expect(screen.queryByRole('button', { name: '恢复默认' })).not.toBeInTheDocument()
    expect(headerOf('按车手排序')).toHaveAttribute('aria-sort', 'none')
  })
})
