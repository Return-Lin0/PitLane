import { test, expect, expectNoHorizontalOverflow } from './support/test'

test.describe('对比页面', () => {
  test('初始无预选：URL 归一化补全 type/season，展示引导空态与占位选项', async ({ page }) => {
    await page.goto('/compare')

    await expect(page.getByRole('heading', { level: 1, name: '车手对比' })).toBeVisible()
    await expect(page.locator('p.sub')).toHaveText('2026 赛季 · 选择两位车手并排比较')

    // 导航后 URL 自动补齐 type=drivers&season=2026
    await expect(page).toHaveURL(/[?&]type=drivers/)
    await expect(page).toHaveURL(/[?&]season=2026/)
    await expect(page).not.toHaveURL(/[?&][ab]=/)

    const tabDrivers = page.getByRole('button', { name: '车手对比' })
    const tabTeams = page.getByRole('button', { name: '车队对比' })
    await expect(tabDrivers).toHaveAttribute('aria-pressed', 'true')
    await expect(tabTeams).toHaveAttribute('aria-pressed', 'false')

    const season = page.getByRole('combobox', { name: '赛季' })
    const selectA = page.getByRole('combobox', { name: '车手 A' })
    const selectB = page.getByRole('combobox', { name: '车手 B' })
    await expect(season).toHaveValue('2026')
    await expect(season.locator('option')).toHaveCount(2)
    await expect(selectA).toHaveValue('')
    await expect(selectB).toHaveValue('')
    // 占位项 + 7 位车手
    await expect(selectA.locator('option')).toHaveCount(8)
    await expect(selectB.locator('option')).toHaveCount(8)
    await expect(selectA.locator('option').first()).toHaveText('选择车手 A')
    await expect(selectB.locator('option').first()).toHaveText('选择车手 B')
    await expect(selectA.locator('option[value="norris"]')).toHaveText('兰多·诺里斯')
    // 未选择任何一方 → 不显示对比表格与图
    await expect(page.getByRole('heading', { name: '指标对比' })).toHaveCount(0)
    await expect(page.locator('.cmp-chart')).toHaveCount(0)
    await expect(page.locator('table.tbl')).toHaveCount(0)
    await expect(page.getByText('选择两位车手开始对比')).toBeVisible()
    await expect(page.getByText('从上方分别选择车手 A 和车手 B')).toContainText('近 5 场积分')

    // 搜索用原生 select：无筛选输入框
    await expect(page.getByRole('searchbox')).toHaveCount(0)
    await expectNoHorizontalOverflow(page)
  })

  test('选择车手 A/B 后展示身份卡、9 项指标对比与近 5 场柱状图（含未参赛与缺值）', async ({ page }) => {
    await page.goto('/compare')

    const selectA = page.getByRole('combobox', { name: '车手 A' })
    const selectB = page.getByRole('combobox', { name: '车手 B' })
    await expect(selectA).toBeEnabled()
    await selectA.selectOption('norris')

    // 只选了 A：提示继续选择另一位，且 B 中 A 的选项被禁用
    await expect(page).toHaveURL(/[?&]a=norris/)
    await expect(page.getByText('已选择 兰多·诺里斯，请继续选择另一位车手')).toBeVisible()
    await expect(selectB.locator('option[value="norris"]')).toBeDisabled()
    await expect(selectB.locator('option[value="max_verstappen"]')).toBeEnabled()
    await expect(page.getByRole('heading', { name: '指标对比' })).toHaveCount(0)

    await selectB.selectOption('max_verstappen')
    await expect(page).toHaveURL(/[?&]b=max_verstappen/)

    // 指标表加载完成
    await expect(page.getByRole('heading', { name: '指标对比' })).toBeVisible()
    const metricTable = page.locator('table.tbl')
    await expect(metricTable.locator('thead th').nth(0)).toHaveText('兰多·诺里斯')
    await expect(metricTable.locator('thead th').nth(1)).toHaveText('指标')
    await expect(metricTable.locator('thead th').nth(2)).toHaveText('马克斯·维斯塔潘')

    // 身份卡两张：姓名、车队、代码、号码、名次、积分
    const cards = page.locator('main article.card')
    await expect(cards).toHaveCount(2)
    await expect(cards.nth(0)).toContainText('兰多·诺里斯')
    await expect(cards.nth(0)).toContainText('迈凯伦')
    await expect(cards.nth(0)).toContainText('NOR')
    await expect(cards.nth(0)).toContainText('#4')
    await expect(cards.nth(0)).toContainText('第 1 名')
    await expect(cards.nth(0)).toContainText('442')
    await expect(cards.nth(1)).toContainText('马克斯·维斯塔潘')
    await expect(cards.nth(1)).toContainText('红牛')
    await expect(cards.nth(1)).toContainText('VER')
    await expect(cards.nth(1)).toContainText('#3')
    await expect(cards.nth(1)).toContainText('第 2 名')
    await expect(cards.nth(1)).toContainText('401')

    const rows = metricTable.locator('tbody tr')
    await expect(rows).toHaveCount(9)
    const expectRow = async (index: number, label: string, aText: string, bText: string) => {
      const row = rows.nth(index)
      await expect(row.locator('td').nth(1)).toHaveText(label)
      await expect(row.locator('td').nth(0)).toContainText(aText)
      await expect(row.locator('td').nth(2)).toContainText(bText)
      return row
    }

    // 积分：442 vs 401，A 更高 → A 侧带「更优」
    const pointsRow = await expectRow(0, '积分', '442', '401')
    await expect(pointsRow.locator('td').nth(0)).toContainText('更优')
    await expect(pointsRow.locator('td').nth(0)).toContainText('▲')
    await expect(pointsRow.locator('td').nth(2)).not.toContainText('更优')

    await expectRow(1, '分站冠军', '7', '6')
    await expectRow(2, '领奖台', '15', '14')
    await expectRow(3, '杆位', '6', '4')

    // 最快圈：B 缺失 → 显示 —，且 A 不标更优
    const fastestRow = await expectRow(4, '最快圈', '5', '—')
    await expect(fastestRow.locator('td').nth(0)).not.toContainText('更优')

    // 平均发车顺位：越低越好 → A 2.1 优于 B 2.8，带样本场次说明
    const gridRow = await expectRow(5, '平均发车顺位', '2.1', '2.8')
    await expect(gridRow.locator('td').nth(0)).toContainText('更优')
    await expect(gridRow.locator('td').nth(0)).toContainText('▼')
    await expect(gridRow.locator('td').nth(0)).toContainText('基于 23 场')
    await expect(gridRow.locator('td').nth(2)).toContainText('基于 23 场')
    await expectRow(6, '平均完赛顺位', '1.8', '2.2')

    // 退赛：A 1 场、B 缺失 —；缺失时无法比较，不标更优
    const dnfsRow = await expectRow(7, '退赛', '1', '—')
    await expect(dnfsRow.locator('td').nth(0)).not.toContainText('更优')

    // 近 5 场积分：80 vs 78
    await expectRow(8, '近 5 场积分', '80', '78')

    await expect(page.getByText('红色标记为指标更优的一方；平均顺位、退赛次数越低越好。缺失数据以 — 显示。')).toBeVisible()

    // 近 5 场柱状图：5 站 × 2 方，缺失场次标为「未参赛」
    await expect(page.getByRole('heading', { name: '近 5 场积分' })).toBeVisible()
    const bars = page.locator('.cmp-col[role="img"]')
    await expect(bars).toHaveCount(10)
    await expect(page.getByRole('img', { name: '兰多·诺里斯 · 澳大利亚（第 1 站） · 25 分' })).toBeVisible()
    await expect(page.getByRole('img', { name: '马克斯·维斯塔潘 · 澳大利亚（第 1 站） · 18 分' })).toBeVisible()
    await expect(page.getByRole('img', { name: '兰多·诺里斯 · 巴林（第 4 站） · 未参赛' })).toBeVisible()
    await expect(page.getByRole('img', { name: '马克斯·维斯塔潘 · 巴林（第 4 站） · 未参赛' })).toBeVisible()
    await expect(page.getByRole('img', { name: '兰多·诺里斯 · 沙特阿拉伯（第 5 站） · 12 分' })).toBeVisible()
    await expect(page.locator('.cmp-axis')).toHaveCount(5)
    await expect(page.locator('.cmp-axis').first()).toContainText('R1')
    await expect(page.locator('.cmp-legend')).toHaveCount(3)
    await expectNoHorizontalOverflow(page)
  })

  test('通过 URL 反向传入 A/B 时以 URL 为准，且更优侧随数据变化', async ({ page }) => {
    await page.goto('/compare?type=drivers&season=2026&a=max_verstappen&b=norris')

    await expect(page.getByRole('combobox', { name: '车手 A' })).toHaveValue('max_verstappen')
    await expect(page.getByRole('combobox', { name: '车手 B' })).toHaveValue('norris')
    await expect(page.getByRole('combobox', { name: '车手 A' }).locator('option[value="norris"]')).toBeDisabled()

    await expect(page.getByRole('heading', { name: '指标对比' })).toBeVisible()
    const table = page.locator('table.tbl')
    await expect(table.locator('thead th').nth(0)).toHaveText('马克斯·维斯塔潘')
    await expect(table.locator('thead th').nth(2)).toHaveText('兰多·诺里斯')
    const pointsRow = table.locator('tbody tr').nth(0)
    await expect(pointsRow.locator('td').nth(0)).toContainText('401')
    await expect(pointsRow.locator('td').nth(2)).toContainText('442')
    await expect(pointsRow.locator('td').nth(2)).toContainText('更优')
    await expect(pointsRow.locator('td').nth(0)).not.toContainText('更优')

    // 最快圈：现在 A 缺失 → A 侧显示 —
    const fastestRow = table.locator('tbody tr').nth(4)
    await expect(fastestRow.locator('td').nth(0)).toContainText('—')
    await expect(fastestRow.locator('td').nth(2)).toContainText('5')

    // 改选 A → 触发新组合（无 mock 数据）→ 展示接口返回的「暂无对比数据」空态
    await page.getByRole('combobox', { name: '车手 A' }).selectOption('leclerc')
    await expect(page).toHaveURL(/[?&]a=leclerc/)
    await expect(page.getByText('暂无对比数据')).toBeVisible({ timeout: 10_000 })
    await expect(page.getByRole('heading', { name: '指标对比' })).toHaveCount(0)
  })

  test('同一对象校验：A 与 B 相同给出 INVALID SELECTION 提示，不发起对比', async ({ page }) => {
    await page.goto('/compare?type=drivers&season=2026&a=norris&b=norris')

    await expect(page.getByText('INVALID SELECTION')).toBeVisible()
    await expect(page.getByText('请选择不同的车手')).toBeVisible()
    await expect(page.getByText('A 和 B 不能是同一位车手，请修改其中一个选择。')).toBeVisible()
    await expect(page.getByRole('combobox', { name: '车手 A' })).toHaveValue('norris')
    await expect(page.getByRole('combobox', { name: '车手 B' })).toHaveValue('norris')
    await expect(page.locator('table')).toHaveCount(0)
    await expect(page.locator('.cmp-chart')).toHaveCount(0)

    // 修改 B 为另一人后提示消失，开始对比
    await page.getByRole('combobox', { name: '车手 B' }).selectOption('max_verstappen')
    await expect(page.getByText('请选择不同的车手')).toHaveCount(0)
    await expect(page.getByRole('heading', { name: '指标对比' })).toBeVisible()
  })

  test('车队对比：6 项指标、车队名表头与图表，切换 tab 清空 A/B', async ({ page }) => {
    await page.goto('/compare?type=teams')
    await expect(page).toHaveURL(/[?&]season=2026/)

    await expect(page.getByRole('heading', { level: 1, name: '车队对比' })).toBeVisible()
    await expect(page.locator('p.sub')).toHaveText('2026 赛季 · 选择两支车队并排比较')
    await expect(page.getByRole('button', { name: '车队对比' })).toHaveAttribute('aria-pressed', 'true')

    const selectA = page.getByRole('combobox', { name: '车队 A' })
    const selectB = page.getByRole('combobox', { name: '车队 B' })
    await expect(selectA.locator('option')).toHaveCount(5)
    await expect(selectA.locator('option').first()).toHaveText('选择车队 A')
    await expect(selectA.locator('option[value="mclaren"]')).toHaveText('迈凯伦')
    await expect(page.getByText('选择两支车队开始对比')).toBeVisible()

    await selectA.selectOption('mclaren')
    await expect(page.getByText('已选择 迈凯伦，请继续选择另一支车队')).toBeVisible()
    await selectB.selectOption('red_bull')

    await expect(page.getByRole('heading', { name: '指标对比' })).toBeVisible()
    const table = page.locator('table.tbl')
    await expect(table.locator('thead th').nth(0)).toHaveText('迈凯伦')
    await expect(table.locator('thead th').nth(2)).toHaveText('红牛')
    const rows = table.locator('tbody tr')
    await expect(rows).toHaveCount(6)

    const cards = page.locator('main article.card')
    await expect(cards).toHaveCount(2)
    await expect(cards.nth(0)).toContainText('迈凯伦')
    await expect(cards.nth(0)).toContainText('720')
    await expect(cards.nth(1)).toContainText('红牛')
    await expect(cards.nth(1)).toContainText('600')

    const pointsRow = rows.nth(0)
    await expect(pointsRow.locator('td').nth(1)).toHaveText('积分')
    await expect(pointsRow.locator('td').nth(0)).toContainText('720')
    await expect(pointsRow.locator('td').nth(0)).toContainText('更优')
    await expect(pointsRow.locator('td').nth(2)).toContainText('600')

    const averageRow = rows.nth(3)
    await expect(averageRow.locator('td').nth(1)).toHaveText('平均完赛顺位')
    await expect(averageRow.locator('td').nth(0)).toContainText('2.5')
    await expect(averageRow.locator('td').nth(0)).toContainText('更优')
    await expect(averageRow.locator('td').nth(2)).toContainText('2.9')

    // 近 5 场：97 vs 93
    const recentRow = rows.nth(5)
    await expect(recentRow.locator('td').nth(1)).toHaveText('近 5 场积分')
    await expect(recentRow.locator('td').nth(0)).toContainText('97')
    await expect(recentRow.locator('td').nth(2)).toContainText('93')

    await expect(page.getByRole('img', { name: '迈凯伦 · 澳大利亚（第 1 站） · 30 分' })).toBeVisible()
    await expect(page.getByRole('img', { name: '红牛 · 澳大利亚（第 1 站） · 18 分' })).toBeVisible()
    await expect(page.getByRole('img', { name: '迈凯伦 · 巴林（第 4 站） · 未参赛' })).toBeVisible()
    await expect(page.locator('.cmp-axis')).toHaveCount(5)

    // 切换到车手对比：URL 中保留 type/season、删除 a/b，回到引导空态
    await page.getByRole('button', { name: '车手对比' }).click()
    await expect(page).toHaveURL(/[?&]type=drivers/)
    await expect(page).toHaveURL(/[?&]season=2026/)
    await expect(page).not.toHaveURL(/[?&][ab]=/)
    await expect(page.getByRole('heading', { level: 1, name: '车手对比' })).toBeVisible()
    await expect(page.getByRole('combobox', { name: '车手 A' })).toHaveValue('')
    await expect(page.getByRole('combobox', { name: '车手 B' })).toHaveValue('')
    await expect(page.getByText('选择两位车手开始对比')).toBeVisible()
    await expect(page.getByRole('heading', { name: '指标对比' })).toHaveCount(0)
  })

  test('切换赛季会清空 A/B 并展示该赛季的选项空态', async ({ page }) => {
    await page.goto('/compare?type=drivers&season=2026&a=norris&b=max_verstappen')
    await expect(page.getByRole('heading', { name: '指标对比' })).toBeVisible()

    await page.getByRole('combobox', { name: '赛季' }).selectOption('2025')
    await expect(page).toHaveURL(/[?&]season=2025/)
    await expect(page).not.toHaveURL(/[?&][ab]=/)
    await expect(page.locator('p.sub')).toHaveText('2025 赛季 · 选择两位车手并排比较')
    await expect(page.getByText('该赛季暂无车手数据')).toBeVisible()
    await expect(page.getByRole('combobox', { name: '车手 A' })).toHaveValue('')
    await expect(page.getByRole('combobox', { name: '车手 A' })).toBeDisabled()
    await expect(page.getByRole('heading', { name: '指标对比' })).toHaveCount(0)

    // 切回 2026：选项恢复、可继续对比
    await page.getByRole('combobox', { name: '赛季' }).selectOption('2026')
    await expect(page.getByRole('combobox', { name: '车手 A' })).toBeEnabled()
    await expect(page.getByRole('combobox', { name: '车手 A' }).locator('option')).toHaveCount(8)
    await page.getByRole('combobox', { name: '车手 A' }).selectOption('piastri')
    await page.getByRole('combobox', { name: '车手 B' }).selectOption('leclerc')
    await expect(page.getByText('暂无对比数据')).toBeVisible({ timeout: 10_000 })
  })

  test('无效/过期 URL 参数被归一化：非法 season 回退到当前赛季，未知 type 回退到车手，过期 a/b 丢弃', async ({ page }) => {
    await page.goto('/compare?type=unknown&season=1999&a=norris&b=max_verstappen')

    await expect(page).toHaveURL(/[?&]type=drivers/)
    await expect(page).toHaveURL(/[?&]season=2026/)
    await expect(page).not.toHaveURL(/[?&][ab]=/)
    await expect(page.getByRole('combobox', { name: '赛季' })).toHaveValue('2026')
    await expect(page.getByRole('combobox', { name: '车手 A' })).toHaveValue('')
    await expect(page.getByRole('combobox', { name: '车手 B' })).toHaveValue('')
    await expect(page.getByText('选择两位车手开始对比')).toBeVisible()

    // 不在当季选项中的 a（保留 b 若有效）
    await page.goto('/compare?type=drivers&season=2026&a=ghost&b=leclerc')
    await expect(page).not.toHaveURL(/[?&]a=/)
    await expect(page).toHaveURL(/[?&]b=leclerc/)
    await expect(page.getByRole('combobox', { name: '车手 A' })).toHaveValue('')
    await expect(page.getByRole('combobox', { name: '车手 B' })).toHaveValue('leclerc')
    await expect(page.getByText('已选择 夏尔·勒克莱尔，请继续选择另一位车手')).toBeVisible()
  })

  test('暂无赛季数据时展示空态并禁用选择器', async ({ page, api }) => {
    api.state.seasons = []
    await page.goto('/compare')

    await expect(page.locator('p.sub')).toHaveText('选择赛季后开始对比')
    await expect(page.getByText('暂无赛季数据')).toBeVisible()
    await expect(page.getByRole('combobox', { name: '赛季' })).toBeDisabled()
    await expect(page.getByRole('combobox', { name: '车手 A' })).toBeDisabled()
    await expect(page.getByRole('combobox', { name: '车手 B' })).toBeDisabled()
    await expect(page.getByRole('heading', { name: '指标对比' })).toHaveCount(0)
  })

  test('对比接口失败展示错误态，点击重试恢复', async ({ page, api }) => {
    api.fail('/api/v1/compare/drivers')
    await page.goto('/compare?type=drivers&season=2026&a=norris&b=max_verstappen')

    await expect(page.getByText('数据加载失败：服务暂时不可用')).toBeVisible({ timeout: 15_000 })
    await expect(page.getByRole('heading', { name: '指标对比' })).toHaveCount(0)

    api.recover()
    await page.getByRole('button', { name: '重试' }).click()
    await expect(page.getByRole('heading', { name: '指标对比' })).toBeVisible()
    await expect(page.getByText('数据加载失败：服务暂时不可用')).toHaveCount(0)
  })

  test('车手列表加载失败时展示错误态，重试后出现选项', async ({ page, api }) => {
    api.fail('/api/v1/drivers')
    await page.goto('/compare?type=drivers&season=2026')

    await expect(page.getByText('数据加载失败：服务暂时不可用')).toBeVisible({ timeout: 15_000 })
    await expect(page.getByRole('combobox', { name: '车手 A' })).toBeDisabled()

    api.recover()
    await page.getByRole('button', { name: '重试' }).click()
    await expect(page.getByRole('combobox', { name: '车手 A' })).toBeEnabled()
    await expect(page.getByRole('combobox', { name: '车手 A' }).locator('option')).toHaveCount(8)
  })
})
