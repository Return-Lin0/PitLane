import { test, expect, expectNoHorizontalOverflow } from './support/test'

test.describe('赛历与月历视图', () => {
  test('默认列表视图展示 2026 赛季 4 站赛历卡片', async ({ page }) => {
    await page.goto('/races')

    await expect(page.getByRole('heading', { level: 1, name: '赛历' })).toBeVisible()
    await expect(page.getByText('2026 赛季 · 共 4 站')).toBeVisible()
    await expect(page.getByRole('button', { name: '导出日历' })).toBeVisible()

    const viewSwitch = page.getByRole('group', { name: '赛历视图' })
    await expect(viewSwitch.getByRole('button', { name: '列表' })).toHaveAttribute('aria-pressed', 'true')
    await expect(viewSwitch.getByRole('button', { name: '日历', exact: true })).toHaveAttribute('aria-pressed', 'false')

    // 4 张分站卡片（链接到 /races/2026/:round）
    const cards = page.locator('main a.card')
    await expect(cards).toHaveCount(4)
    await expect(cards.nth(0)).toContainText('ROUND 01')
    await expect(cards.nth(0)).toContainText('澳大利亚大奖赛')
    await expect(cards.nth(0)).toContainText('冠军：兰多·诺里斯')
    await expect(cards.nth(0)).toHaveAttribute('href', '/races/2026/1')
    await expect(cards.nth(3)).toContainText('ROUND 23')
    await expect(cards.nth(3)).toContainText('阿布扎比大奖赛')
    await expect(cards.nth(3)).toHaveAttribute('href', '/races/2026/23')
    await expectNoHorizontalOverflow(page)

    // 赛季选择器包含 2026 与 2025
    const select = page.getByRole('combobox', { name: '选择赛季' })
    await expect(select.locator('option')).toHaveCount(2)
  })

  test('日历视图：默认显示最新已结束月份，网格与本月赛程一致', async ({ page }) => {
    await page.goto('/races')

    await page.getByRole('button', { name: '日历', exact: true }).click()
    await expect(page.getByRole('button', { name: '日历', exact: true })).toHaveAttribute('aria-pressed', 'true')
    await expect(page.locator('.race-cal-grid')).toBeVisible()

    // 全部已结束 → 默认定位到最新已结束的 12 月
    await expect(page.getByRole('heading', { level: 2, name: '2026 年 12 月' })).toBeVisible()
    await expect(page.getByRole('heading', { level: 2, name: '本月赛程' })).toBeVisible()
    await expect(page.getByText('共 1 站')).toBeVisible()

    const grid = page.locator('[aria-label="2026 年 12 月赛历"]')
    await expect(grid).toBeVisible()
    // 42 个格子：12 月 2026 有赛事 1 场
    await expect(grid.locator('.race-cal-cell')).toHaveCount(42)
    const raceLink = grid.getByRole('link', { name: '2026-12-06 第 23 站 阿布扎比大奖赛（已结束）' })
    await expect(raceLink).toBeVisible()
    await expect(raceLink).toHaveAttribute('href', '/races/2026/23')

    // 本月赛程下方同样展示 RaceCard
    await expect(page.locator('main a.card')).toHaveCount(1)
    await expect(page.locator('main a.card')).toContainText('阿布扎比大奖赛')

    // 12 月是最后一个月：下一月禁用、上一月可用
    await expect(page.getByRole('button', { name: '下一月' })).toBeDisabled()
    await expect(page.getByRole('button', { name: '上一月' })).toBeEnabled()
    await expectNoHorizontalOverflow(page)
  })

  test('上一月 / 下一月切换并在 1 月与 12 月边界禁用', async ({ page }) => {
    await page.goto('/races')
    await page.getByRole('button', { name: '日历', exact: true }).click()
    await expect(page.getByRole('heading', { level: 2, name: '2026 年 12 月' })).toBeVisible()

    const prev = page.getByRole('button', { name: '上一月' })
    const next = page.getByRole('button', { name: '下一月' })

    // 12 月 → 11 月：卡塔尔站
    await prev.click()
    await expect(page.getByRole('heading', { level: 2, name: '2026 年 11 月' })).toBeVisible()
    await expect(
      page.getByRole('link', { name: '2026-11-29 第 22 站 卡塔尔大奖赛（已结束）' }),
    ).toBeVisible()
    await expect(page.getByText('共 1 站')).toBeVisible()

    // 11 月 → 10 月：本月无赛事 empty 提示
    await prev.click()
    await expect(page.getByRole('heading', { level: 2, name: '2026 年 10 月' })).toBeVisible()
    await expect(page.getByText('本月暂无赛事')).toBeVisible()
    await expect(page.getByText('共 0 站')).toBeVisible()

    // 连续回到 1 月，验证跨年（不越过赛季年份）与边界禁用
    for (let i = 0; i < 9; i += 1) await prev.click()
    await expect(page.getByRole('heading', { level: 2, name: '2026 年 1 月' })).toBeVisible()
    await expect(prev).toBeDisabled()
    await expect(next).toBeEnabled()
    await expect(page.getByText('本月暂无赛事')).toBeVisible()

    // 1 月 → 3 月：澳大利亚站，并校验回到 12 月时下一月再次禁用
    await next.click()
    await next.click()
    await expect(page.getByRole('heading', { level: 2, name: '2026 年 3 月' })).toBeVisible()
    await expect(
      page.getByRole('link', { name: '2026-03-08 第 1 站 澳大利亚大奖赛（已结束）' }).first(),
    ).toBeVisible()
    await expect(
      page.getByRole('link', { name: '2026-03-15 第 2 站 中国大奖赛（已结束）' }).first(),
    ).toBeVisible()
    // 3 月有澳大利亚与中国两站
    await expect(page.getByText('共 2 站')).toBeVisible()

    for (let i = 0; i < 9; i += 1) await next.click()
    await expect(page.getByRole('heading', { level: 2, name: '2026 年 12 月' })).toBeVisible()
    await expect(next).toBeDisabled()
  })

  test('点击月历中的比赛链接跳转到分站详情页', async ({ page }) => {
    await page.goto('/races')
    await page.getByRole('button', { name: '日历', exact: true }).click()

    await page
      .getByRole('link', { name: '2026-12-06 第 23 站 阿布扎比大奖赛（已结束）' })
      .click()

    await expect(page).toHaveURL(/\/races\/2026\/23$/)
    await expect(page.getByRole('heading', { level: 1, name: '阿布扎比大奖赛' })).toBeVisible()
    await expect(page.getByText('2026 赛季 · 第 23 站')).toBeVisible()
    await expect(page.getByRole('heading', { level: 2, name: '领奖台' })).toBeVisible()
  })

  test('切换到没有赛历数据的 2025 赛季显示空态提示', async ({ page }) => {
    await page.goto('/races')
    await page.getByRole('button', { name: '日历', exact: true }).click()
    await expect(page.getByRole('heading', { level: 2, name: '2026 年 12 月' })).toBeVisible()

    await page.getByRole('combobox', { name: '选择赛季' }).selectOption('2025')
    await expect(page.getByRole('heading', { level: 1, name: '赛历' })).toBeVisible()
    await expect(page.getByText('2025 赛季 · 共 0 站')).toBeVisible()
    await expect(page.getByText('该赛季暂未导入赛历。')).toBeVisible()
    await expect(page.locator('.race-cal-grid')).toHaveCount(0)
    await expect(page.locator('main a.card')).toHaveCount(0)

    // 切回 2026 恢复赛历
    await page.getByRole('combobox', { name: '选择赛季' }).selectOption('2026')
    await expect(page.getByText('2026 赛季 · 共 4 站')).toBeVisible()
    await expect(page.getByRole('heading', { level: 2, name: '2026 年 12 月' })).toBeVisible()
  })

  test('mock 的 races 为 [] 时页面展示空态', async ({ page, api }) => {
    api.state.races[2026] = []
    await page.goto('/races')

    await expect(page.getByText('2026 赛季 · 共 0 站')).toBeVisible()
    await expect(page.getByText('该赛季暂未导入赛历。')).toBeVisible()
    await page.getByRole('button', { name: '日历', exact: true }).click()
    await expect(page.getByText('该赛季暂未导入赛历。')).toBeVisible()
  })
})
