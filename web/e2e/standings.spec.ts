import { test, expect, expectNoHorizontalOverflow } from './support/test'

test.describe('积分榜', () => {
  test('默认展示 2026 车手积分榜：列、行数、计数与分享入口', async ({ page }) => {
    await page.goto('/standings')

    await expect(page.getByRole('heading', { level: 1, name: '积分榜' })).toBeVisible()
    await expect(page.locator('p.sub')).toHaveText('2026 赛季')

    const tabs = page.locator('.tabs button')
    await expect(tabs).toHaveCount(2)
    await expect(tabs.nth(0)).toHaveText('车手')
    await expect(tabs.nth(0)).toHaveClass(/active/)
    await expect(tabs.nth(1)).toHaveText('车队')

    // 车手 tab 显示分享入口
    const shareButton = page.getByRole('button', { name: '生成分享图' })
    await expect(shareButton).toBeVisible()
    await expect(shareButton).toBeEnabled()

    const table = page.getByRole('table', { name: '车手积分榜' })
    await expect(table).toBeVisible()
    for (const head of ['名次', '车手', '车队', '胜场', '积分']) {
      await expect(table.locator('th', { hasText: head })).toHaveCount(1)
    }
    await expect(table.getByRole('button', { name: '按积分排序' })).toBeVisible()
    await expect(table.getByRole('button', { name: '按胜场排序' })).toBeVisible()

    const rows = table.locator('tbody tr')
    await expect(rows).toHaveCount(7)
    await expect(rows.nth(0)).toContainText('兰多·诺里斯')
    await expect(rows.nth(0)).toContainText('迈凯伦')
    await expect(rows.nth(0)).toContainText('442')
    await expect(rows.nth(1)).toContainText('马克斯·维斯塔潘')
    await expect(rows.nth(1)).toContainText('红牛')
    await expect(rows.nth(2)).toContainText('奥斯卡·皮亚斯特里')
    await expect(rows.nth(3)).toContainText('夏尔·勒克莱尔')
    await expect(rows.nth(3)).toContainText('法拉利')
    await expect(rows.nth(6)).toContainText('刘易斯·汉密尔顿')
    await expect(rows.nth(6)).toContainText('220')

    await expect(page.locator('.bd-count')).toHaveText('显示 7 / 7')
    await expect(page.getByRole('searchbox', { name: '搜索车手或车队' })).toBeVisible()
    await expect(page.getByRole('button', { name: '恢复默认' })).toHaveCount(0)
    await expectNoHorizontalOverflow(page)
  })

  test('搜索按车手名/车队过滤，无结果显示空态，可清除筛选', async ({ page }) => {
    await page.goto('/standings')
    const search = page.getByRole('searchbox', { name: '搜索车手或车队' })
    await expect(page.getByRole('table', { name: '车手积分榜' })).toBeVisible()

    // 中文车手名匹配：兰多·诺里斯
    await search.fill('诺里斯')
    await expect(page.locator('.bd-count')).toHaveText('显示 1 / 7')
    let rows = page.getByRole('table', { name: '车手积分榜' }).locator('tbody tr')
    await expect(rows).toHaveCount(1)
    await expect(rows.nth(0)).toContainText('兰多·诺里斯')
    await expect(page.getByRole('button', { name: '清除筛选' })).toBeVisible()
    await expect(page.getByRole('button', { name: '恢复默认' })).toBeVisible()

    // 车队名匹配：法拉利 → 勒克莱尔、汉密尔顿
    await search.fill('法拉利')
    await expect(page.locator('.bd-count')).toHaveText('显示 2 / 7')
    rows = page.getByRole('table', { name: '车手积分榜' }).locator('tbody tr')
    await expect(rows).toHaveCount(2)
    await expect(rows.nth(0)).toContainText('夏尔·勒克莱尔')
    await expect(rows.nth(1)).toContainText('刘易斯·汉密尔顿')

    // 车型 id 匹配不区分大小写：MER 只命中梅赛德斯车手
    await search.fill('mercedes')
    await expect(page.locator('.bd-count')).toHaveText('显示 2 / 7')

    // 无结果：空态 + 计数 0 / 7，表格消失
    await search.fill('不存在的车手')
    await expect(page.getByText('没有匹配的车手')).toBeVisible()
    await expect(page.locator('.bd-count')).toHaveText('显示 0 / 7')
    await expect(page.locator('table')).toHaveCount(0)

    // 清除筛选 → 恢复 7 行
    await page.getByRole('button', { name: '清除筛选' }).click()
    await expect(search).toHaveValue('')
    await expect(page.getByRole('table', { name: '车手积分榜' }).locator('tbody tr')).toHaveCount(7)
    await expect(page.locator('.bd-count')).toHaveText('显示 7 / 7')
    await expect(page.getByRole('button', { name: '清除筛选' })).toHaveCount(0)
  })

  test('积分排序三态：降序 → 升序 → 恢复默认，并验证 aria-sort 与指示符', async ({ page }) => {
    await page.goto('/standings')
    const table = page.getByRole('table', { name: '车手积分榜' })
    const pointsHeader = table.locator('th', { hasText: '积分' })
    const sortButton = table.getByRole('button', { name: '按积分排序' })
    const rows = table.locator('tbody tr')

    await expect(pointsHeader).toHaveAttribute('aria-sort', 'none')
    await expect(sortButton).toContainText('—')

    // 第一次点击：按积分初始方向 desc → 442 在前
    await sortButton.click()
    await expect(pointsHeader).toHaveAttribute('aria-sort', 'descending')
    await expect(rows.nth(0)).toContainText('442')
    await expect(rows.nth(6)).toContainText('220')
    await expect(sortButton).toContainText('↓')
    await expect(page.getByRole('button', { name: '恢复默认' })).toBeVisible()

    // 第二次点击：升序 → 220 在前，442 在后
    await sortButton.click()
    await expect(pointsHeader).toHaveAttribute('aria-sort', 'ascending')
    await expect(rows.nth(0)).toContainText('刘易斯·汉密尔顿')
    await expect(rows.nth(0)).toContainText('220')
    await expect(rows.nth(6)).toContainText('442')
    await expect(sortButton).toContainText('↑')

    // 第三次点击：回到默认（按原榜单名次 1..7），恢复默认按钮消失
    await sortButton.click()
    await expect(pointsHeader).toHaveAttribute('aria-sort', 'none')
    await expect(rows.nth(0)).toContainText('兰多·诺里斯')
    await expect(rows.nth(6)).toContainText('刘易斯·汉密尔顿')
    await expect(page.getByRole('button', { name: '恢复默认' })).toHaveCount(0)
  })

  test('胜场排序（初始 desc）可切换方向，且切换排序列会重置为新的初始方向', async ({ page }) => {
    await page.goto('/standings')
    const table = page.getByRole('table', { name: '车手积分榜' })
    const rows = table.locator('tbody tr')

    await table.getByRole('button', { name: '按胜场排序' }).click()
    await expect(table.locator('th', { hasText: '胜场' })).toHaveAttribute('aria-sort', 'descending')
    await expect(table.locator('th', { hasText: '积分' })).toHaveAttribute('aria-sort', 'none')
    await expect(rows.nth(0)).toContainText('兰多·诺里斯')
    await expect(rows.nth(6)).toContainText('刘易斯·汉密尔顿')

    await table.getByRole('button', { name: '按胜场排序' }).click()
    await expect(table.locator('th', { hasText: '胜场' })).toHaveAttribute('aria-sort', 'ascending')
    await expect(rows.nth(0)).toContainText('刘易斯·汉密尔顿')
    await expect(rows.nth(6)).toContainText('兰多·诺里斯')

    // 换一列：按积分 → 新的初始方向 desc
    await table.getByRole('button', { name: '按积分排序' }).click()
    await expect(table.locator('th', { hasText: '积分' })).toHaveAttribute('aria-sort', 'descending')
    await expect(table.locator('th', { hasText: '胜场' })).toHaveAttribute('aria-sort', 'none')
    await expect(rows.nth(0)).toContainText('442')
  })

  test('恢复默认同时清空搜索与排序', async ({ page }) => {
    await page.goto('/standings')
    const search = page.getByRole('searchbox', { name: '搜索车手或车队' })
    const table = page.getByRole('table', { name: '车手积分榜' })

    await search.fill('梅赛德斯')
    await table.getByRole('button', { name: '按积分排序' }).click()
    await expect(page.locator('.bd-count')).toHaveText('显示 2 / 7')
    let rows = table.locator('tbody tr')
    await expect(rows).toHaveCount(2)
    await expect(rows.nth(0)).toContainText('300')
    await expect(rows.nth(1)).toContainText('250')

    await page.getByRole('button', { name: '恢复默认' }).click()
    await expect(search).toHaveValue('')
    await expect(page.locator('.bd-count')).toHaveText('显示 7 / 7')
    rows = page.getByRole('table', { name: '车手积分榜' }).locator('tbody tr')
    await expect(rows).toHaveCount(7)
    await expect(page.getByRole('table', { name: '车手积分榜' }).locator('th', { hasText: '积分' })).toHaveAttribute(
      'aria-sort',
      'none',
    )
    await expect(page.getByRole('button', { name: '恢复默认' })).toHaveCount(0)
  })

  test('关注车手：星标状态持久化、关注者置顶、仅看关注为空时给出引导', async ({ page }) => {
    await page.goto('/standings')
    const table = page.getByRole('table', { name: '车手积分榜' })
    await expect(table.locator('tbody tr')).toHaveCount(7)

    // 仅看关注：暂无关注 → 引导空态
    const onlyFollowed = page.getByRole('button', { name: '仅看关注' })
    await onlyFollowed.click()
    await expect(onlyFollowed).toHaveAttribute('aria-pressed', 'true')
    await expect(page.getByText('还没有关注的车手，点击星标即可关注')).toBeVisible()
    await expect(page.locator('table')).toHaveCount(0)
    await onlyFollowed.click()
    await expect(table.locator('tbody tr')).toHaveCount(7)

    // 关注汉密尔顿 → 按钮变「取消关注」，本地存储写入
    const followStroll = page.getByRole('button', { name: '关注 刘易斯·汉密尔顿' })
    await expect(followStroll).toHaveAttribute('aria-pressed', 'false')
    await followStroll.click()
    await expect(page.getByRole('button', { name: '取消关注 刘易斯·汉密尔顿' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    expect(await page.evaluate(() => localStorage.getItem('pitlane.follow.drivers'))).toBe(
      JSON.stringify(['hamilton']),
    )
    // 被关注者置顶（汉密尔顿原本第 7）
    await expect(table.locator('tbody tr').nth(0)).toContainText('刘易斯·汉密尔顿')
    await expect(table.locator('tbody tr').nth(1)).toContainText('兰多·诺里斯')

    // 仅看关注：只剩汉密尔顿
    await onlyFollowed.click()
    await expect(page.locator('.bd-count')).toHaveText('显示 1 / 1')
    await expect(table.locator('tbody tr')).toHaveCount(1)
    await expect(table.locator('tbody tr').nth(0)).toContainText('刘易斯·汉密尔顿')

    // 刷新后关注持久化（仅看关注不持久化）
    await page.reload()
    await expect(page.getByRole('button', { name: '取消关注 刘易斯·汉密尔顿' })).toBeVisible()
    await expect(page.locator('.bd-count')).toHaveText('显示 7 / 7')
    await expect(table.locator('tbody tr').nth(0)).toContainText('刘易斯·汉密尔顿')
  })

  test('车队 tab：列、数据、分享入口隐藏、关注与搜索', async ({ page }) => {
    await page.goto('/standings')
    await page.locator('.tabs button', { hasText: '车队' }).click()

    await expect(page.locator('.tabs button', { hasText: '车队' })).toHaveClass(/active/)
    // 车队 tab 不显示分享入口
    await expect(page.getByRole('button', { name: '生成分享图' })).toHaveCount(0)

    const table = page.getByRole('table', { name: '车队积分榜' })
    await expect(table).toBeVisible()
    for (const head of ['名次', '车队', '胜场', '积分']) {
      await expect(table.locator('th', { hasText: head })).toHaveCount(1)
    }
    await expect(table.getByRole('columnheader', { name: '车手' })).toHaveCount(0)

    const rows = table.locator('tbody tr')
    await expect(rows).toHaveCount(4)
    await expect(rows.nth(0)).toContainText('迈凯伦')
    await expect(rows.nth(0)).toContainText('720')
    await expect(rows.nth(1)).toContainText('红牛')
    await expect(rows.nth(1)).toContainText('600')
    await expect(rows.nth(2)).toContainText('法拉利')
    await expect(rows.nth(3)).toContainText('梅赛德斯')
    await expect(page.locator('.bd-count')).toHaveText('显示 4 / 4')

    const search = page.getByRole('searchbox', { name: '搜索车队' })
    await search.fill('红牛')
    await expect(page.locator('.bd-count')).toHaveText('显示 1 / 4')
    await expect(table.locator('tbody tr').nth(0)).toContainText('红牛')
    await search.fill('不存在的车队')
    await expect(page.getByText('没有匹配的车队')).toBeVisible()
    await page.getByRole('button', { name: '清除筛选' }).click()
    await expect(page.locator('.bd-count')).toHaveText('显示 4 / 4')

    // 关注车队：存储键为 pitlane.follow.teams，置顶
    await page.getByRole('button', { name: '关注 法拉利' }).click()
    await expect(page.getByRole('button', { name: '取消关注 法拉利' })).toBeVisible()
    expect(await page.evaluate(() => localStorage.getItem('pitlane.follow.teams'))).toBe(
      JSON.stringify(['ferrari']),
    )
    await expect(table.locator('tbody tr').nth(0)).toContainText('法拉利')
    // 仅看关注 → 仅法拉利；取消关注后为空态
    await page.getByRole('button', { name: '仅看关注' }).click()
    await expect(page.locator('.bd-count')).toHaveText('显示 1 / 1')
    await expect(table.locator('tbody tr').nth(0)).toContainText('法拉利')
    await page.getByRole('button', { name: '取消关注 法拉利' }).click()
    await expect(page.getByText('还没有关注的车队，点击星标即可关注')).toBeVisible()
  })

  test('切换赛季：展示 2025 车手与车队数据，并清空搜索与排序', async ({ page }) => {
    await page.goto('/standings')
    const table = page.getByRole('table', { name: '车手积分榜' })
    await page.getByRole('searchbox', { name: '搜索车手或车队' }).fill('诺里斯')
    await table.getByRole('button', { name: '按积分排序' }).click()
    await expect(page.locator('.bd-count')).toHaveText('显示 1 / 7')

    await page.getByRole('combobox', { name: '选择赛季' }).selectOption('2025')
    await expect(page.locator('p.sub')).toHaveText('2025 赛季')
    await expect(page.locator('.bd-count')).toHaveText('显示 2 / 2')
    await expect(page.getByRole('searchbox', { name: '搜索车手或车队' })).toHaveValue('')
    const rows2025 = table.locator('tbody tr')
    await expect(rows2025).toHaveCount(2)
    await expect(rows2025.nth(0)).toContainText('马克斯·维斯塔潘')
    await expect(rows2025.nth(0)).toContainText('437')
    await expect(rows2025.nth(1)).toContainText('兰多·诺里斯')
    await expect(rows2025.nth(1)).toContainText('423')
    await expect(table.locator('th', { hasText: '积分' })).toHaveAttribute('aria-sort', 'none')

    // 切到 2025 车队 tab
    await page.locator('.tabs button', { hasText: '车队' }).click()
    const teamTable = page.getByRole('table', { name: '车队积分榜' })
    await expect(teamTable.locator('tbody tr')).toHaveCount(2)
    await expect(teamTable.locator('tbody tr').nth(0)).toContainText('红牛')
    await expect(teamTable.locator('tbody tr').nth(0)).toContainText('800')

    // 切回 2026 车手
    await page.getByRole('combobox', { name: '选择赛季' }).selectOption('2026')
    await page.locator('.tabs button', { hasText: '车手' }).click()
    await expect(page.locator('.bd-count')).toHaveText('显示 7 / 7')
    await expect(page.getByRole('table', { name: '车手积分榜' }).locator('tbody tr').nth(0)).toContainText('442')
  })

  test('该赛季暂无积分数据时展示空态', async ({ page, api }) => {
    api.state.driverStandings[2026] = []
    await page.goto('/standings')

    await expect(page.locator('p.sub')).toHaveText('2026 赛季')
    await expect(page.getByText('该赛季暂无积分数据')).toBeVisible()
    await expect(page.locator('table')).toHaveCount(0)
    await expect(page.locator('.bd-count')).toHaveCount(0)
    await expect(page.getByRole('button', { name: '生成分享图' })).toBeDisabled()
  })

  test('加载失败提示错误并可重试恢复', async ({ page, api }) => {
    api.fail('/api/v1/standings/drivers')
    await page.goto('/standings')

    await expect(page.getByText('数据加载失败：服务暂时不可用')).toBeVisible({ timeout: 15_000 })
    await expect(page.locator('table')).toHaveCount(0)

    api.recover()
    await page.getByRole('button', { name: '重试' }).click()
    await expect(page.getByRole('table', { name: '车手积分榜' }).locator('tbody tr')).toHaveCount(7)
    await expect(page.getByText('数据加载失败：服务暂时不可用')).toHaveCount(0)
  })
})
