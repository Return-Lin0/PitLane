import { test, expect, expectNoHorizontalOverflow } from './support/test'

test.describe('赛果页面', () => {
  test('默认展示最近完赛分站的正赛：表格、时间/差距、状态与积分', async ({ page }) => {
    await page.goto('/results')

    await expect(page.getByRole('heading', { level: 1, name: '赛果' })).toBeVisible()
    await expect(page.locator('p.sub')).toContainText('2026 赛季 · 第 23 站 · 亚斯码头赛道')

    const tabs = page.locator('.tabs button')
    await expect(tabs).toHaveCount(2)
    await expect(tabs.nth(0)).toHaveText('正赛')
    await expect(tabs.nth(1)).toHaveText('排位')
    await expect(tabs.nth(0)).toHaveClass(/active/)

    // 只有正赛 tab 显示分享入口，且数据加载完成后可点击
    const shareButton = page.getByRole('button', { name: '生成分享图' })
    await expect(shareButton).toBeVisible()
    await expect(shareButton).toBeEnabled()

    const table = page.locator('table.tbl')
    for (const head of ['名次', '车手', '车队', '发车', '圈数', '圈速', '时间 / 差距', '状态', '积分']) {
      await expect(table.getByRole('columnheader', { name: head })).toBeVisible()
    }
    await expect(table.getByRole('columnheader', { name: 'Q1' })).toHaveCount(0)

    const rows = table.locator('tbody tr')
    await expect(rows).toHaveCount(5)
    // 冠军：最快圈 FL、圈速与时长
    await expect(rows.nth(0)).toContainText('兰多·诺里斯')
    await expect(rows.nth(0)).toContainText('FL')
    await expect(rows.nth(0)).toContainText('迈凯伦')
    await expect(rows.nth(0)).toContainText('1:33.456')
    await expect(rows.nth(0)).toContainText('1:23:43.456')
    await expect(rows.nth(0)).toContainText('完赛')
    await expect(rows.nth(0)).toContainText('25')
    // 亚军差距、被套圈、安全车退赛缺值显示 —
    await expect(rows.nth(1)).toContainText('马克斯·维斯塔潘')
    await expect(rows.nth(1)).toContainText('红牛')
    await expect(rows.nth(1)).toContainText('+12.345')
    await expect(rows.nth(2)).toContainText('夏尔·勒克莱尔')
    await expect(rows.nth(2)).toContainText('+1 圈')
    await expect(rows.nth(2)).toContainText('套圈完赛')
    await expect(rows.nth(3)).toContainText('安德烈亚·基米·安东内利')
    await expect(rows.nth(3)).toContainText('+16.544')
    await expect(rows.nth(4)).toContainText('兰斯·斯特罗尔')
    await expect(rows.nth(4)).toContainText('阿斯顿·马丁')
    await expect(rows.nth(4)).toContainText('退赛')
    const strollCells = rows.nth(4).locator('td')
    await expect(strollCells.nth(5)).toHaveText('—')
    await expect(strollCells.nth(6)).toHaveText('—')
    await expect(strollCells.nth(7)).toHaveText('退赛')
    await expect(strollCells.nth(8)).toHaveText('0')

    await expectNoHorizontalOverflow(page)
  })

  test('切换正赛 / 排位 / 一练：表格列与数据随节次变化，非正赛不显示分享入口', async ({ page }) => {
    await page.goto('/results?year=2026&round=1&session=race')

    const tabs = page.locator('.tabs button')
    await expect(tabs).toHaveCount(3)
    await expect(tabs.nth(0)).toHaveText('正赛')
    await expect(tabs.nth(1)).toHaveText('排位')
    await expect(tabs.nth(2)).toHaveText('一练')
    await expect(page.getByRole('button', { name: '生成分享图' })).toBeVisible()

    // 排位：Q1/Q2/Q3 列、无发车/积分/时间列
    await page.getByRole('button', { name: '排位', exact: true }).click()
    await expect(page).toHaveURL(/session=qualifying/)
    await expect(page.getByRole('button', { name: '生成分享图' })).toHaveCount(0)
    const table = page.locator('table.tbl')
    for (const head of ['Q1', 'Q2', 'Q3']) {
      await expect(table.getByRole('columnheader', { name: head })).toBeVisible()
    }
    await expect(table.getByRole('columnheader', { name: '发车' })).toHaveCount(0)
    await expect(table.getByRole('columnheader', { name: '时间 / 差距' })).toHaveCount(0)
    await expect(table.getByRole('columnheader', { name: '积分' })).toHaveCount(0)
    const qualifyingRows = table.locator('tbody tr')
    await expect(qualifyingRows).toHaveCount(3)
    await expect(qualifyingRows.nth(0)).toContainText('兰多·诺里斯')
    await expect(qualifyingRows.nth(0)).toContainText('1:32.100')
    await expect(qualifyingRows.nth(0)).toContainText('1:31.200')
    await expect(qualifyingRows.nth(0)).toContainText('1:30.345')
    await expect(qualifyingRows.nth(1)).toContainText('马克斯·维斯塔潘')
    await expect(qualifyingRows.nth(1)).toContainText('1:30.777')

    // 一练：无 Q 列、无积分列，按圈速展示
    await page.getByRole('button', { name: '一练', exact: true }).click()
    await expect(page).toHaveURL(/session=fp1/)
    await expect(page.getByRole('button', { name: '生成分享图' })).toHaveCount(0)
    await expect(table.getByRole('columnheader', { name: 'Q1' })).toHaveCount(0)
    await expect(table.getByRole('columnheader', { name: '积分' })).toHaveCount(0)
    await expect(table.getByRole('columnheader', { name: '圈速' })).toBeVisible()
    const practiceRows = table.locator('tbody tr')
    await expect(practiceRows).toHaveCount(3)
    await expect(practiceRows.nth(0)).toContainText('兰多·诺里斯')
    await expect(practiceRows.nth(0)).toContainText('1:35.123')
    await expect(practiceRows.nth(0)).toContainText('完赛')

    // 回到正赛：分享入口恢复显示
    await page.getByRole('button', { name: '正赛', exact: true }).click()
    await expect(page).toHaveURL(/session=race/)
    await expect(page.getByRole('button', { name: '生成分享图' })).toBeVisible()
    await expect(table.getByRole('columnheader', { name: '时间 / 差距' })).toBeVisible()
  })

  test('冲刺 tab 不显示分享入口', async ({ page, api }) => {
    const australia = api.state.raceDetails['2026-1']
    api.state.raceDetails['2026-1'] = {
      ...australia,
      sessions: [
        ...(australia.sessions ?? []),
        { kind: 'sprint', startsAt: '2026-03-07T03:00:00Z', status: 'finished' },
      ],
    }
    api.state.results['2026-1-sprint'] = api.state.results['2026-1-race']

    await page.goto('/results?year=2026&round=1&session=sprint')

    await expect(page.locator('p.sub')).toContainText('2026 赛季 · 第 1 站')
    const sprintTab = page.getByRole('button', { name: '冲刺', exact: true })
    await expect(sprintTab).toHaveClass(/active/)
    await expect(page.locator('table.tbl tbody tr')).toHaveCount(5)
    await expect(page.getByRole('button', { name: '生成分享图' })).toHaveCount(0)
  })

  test('选择分站后回到正赛；切换赛季会重置节次并显示空态', async ({ page }) => {
    await page.goto('/results?year=2026&round=1&session=qualifying')
    await expect(page.getByRole('button', { name: '排位', exact: true })).toHaveClass(/active/)
    await expect(page.getByRole('combobox', { name: '选择分站' })).toHaveValue('1')

    // 切分站：round=23 + session 重置为 race
    await page.getByRole('combobox', { name: '选择分站' }).selectOption('23')
    await expect(page).toHaveURL(/round=23/)
    await expect(page).toHaveURL(/session=race/)
    await expect(page.locator('p.sub')).toContainText('第 23 站 · 亚斯码头赛道')
    await expect(page.locator('.tabs button')).toHaveCount(2)
    await expect(page.getByRole('button', { name: '正赛', exact: true })).toHaveClass(/active/)
    await expect(page.getByRole('button', { name: '生成分享图' })).toBeVisible()
    await expect(page.locator('table.tbl tbody tr')).toHaveCount(5)

    // 切赛季：session 重置为 race，赛季无赛历时显示空态
    await page.getByRole('combobox', { name: '选择赛季' }).selectOption('2025')
    await expect(page).toHaveURL(/year=2025/)
    await expect(page).toHaveURL(/session=race/)
    await expect(page).not.toHaveURL(/round=/)
    await expect(page.getByRole('button', { name: '正赛', exact: true })).toHaveClass(/active/)
    await expect(page.getByRole('button', { name: '生成分享图' })).toBeDisabled()
    await expect(page.getByText('该场次暂无成绩数据')).toBeVisible()

    // 切回 2026：回到默认的最近完赛分站
    await page.getByRole('combobox', { name: '选择赛季' }).selectOption('2026')
    await expect(page.locator('p.sub')).toContainText('第 23 站 · 亚斯码头赛道')
    await expect(page.locator('table.tbl tbody tr')).toHaveCount(5)
    await expect(page.getByRole('button', { name: '生成分享图' })).toBeEnabled()
  })

  test('该场次暂无成绩数据时显示空态并禁用分享按钮', async ({ page, api }) => {
    api.state.results['2026-23-race'] = []
    await page.goto('/results?year=2026&round=23&session=race')

    await expect(page.locator('p.sub')).toContainText('第 23 站')
    await expect(page.getByText('该场次暂无成绩数据')).toBeVisible()
    await expect(page.locator('table.tbl')).toHaveCount(0)
    await expect(page.getByRole('button', { name: '生成分享图' })).toBeDisabled()
    await expect(page.locator('.tabs button')).toHaveCount(2)
  })

  test('加载中显示加载态，接口恢复后点「重试」展示数据', async ({ page, api }) => {
    api.fail('/api/v1/races/2026/23/results')

    // 让该请求延迟 600ms，以便断言加载态
    await page.route('**/api/v1/races/2026/23/results**', async (route) => {
      await new Promise((resolve) => setTimeout(resolve, 600))
      await route.fallback()
    })

    await page.goto('/results?year=2026&round=23&session=race')
    await expect(page.getByText('加载中…')).toBeVisible()

    await expect(page.getByText('数据加载失败：服务暂时不可用')).toBeVisible({ timeout: 15_000 })
    await expect(page.locator('table.tbl')).toHaveCount(0)

    api.recover()
    await page.getByRole('button', { name: '重试' }).click()
    await expect(page.locator('table.tbl tbody tr')).toHaveCount(5)
    await expect(page.getByText('数据加载失败：服务暂时不可用')).toHaveCount(0)
    await expect(page.getByRole('button', { name: '生成分享图' })).toBeEnabled()
  })
})
