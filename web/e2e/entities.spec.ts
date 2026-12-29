import { test, expect, expectNoHorizontalOverflow } from './support/test'

test.describe('车手页面', () => {
  test('车手列表：名次/号码/国籍/车队/积分列与链接', async ({ page }) => {
    await page.goto('/drivers')

    await expect(page.getByRole('heading', { level: 1, name: '车手' })).toBeVisible()
    await expect(page.locator('p.sub')).toHaveText('2026 赛季 · 7 位车手')

    const table = page.locator('table.tbl')
    for (const head of ['名次', '车手', '号码', '国籍', '车队', '积分']) {
      await expect(table.getByRole('columnheader', { name: head, exact: true })).toBeVisible()
    }
    const rows = table.locator('tbody tr')
    await expect(rows).toHaveCount(7)

    const first = rows.nth(0)
    await expect(first.locator('td').nth(0)).toHaveText('1')
    await expect(first.locator('td').nth(2)).toHaveText('4')
    await expect(first.locator('td').nth(3)).toHaveText('英国')
    await expect(first.locator('td').nth(5)).toHaveText('442')
    await expect(first.getByRole('link', { name: '兰多·诺里斯' })).toHaveAttribute('href', '/drivers/norris')
    await expect(first.getByRole('link', { name: '迈凯伦' })).toHaveAttribute('href', '/teams/mclaren')
    await expect(first.getByRole('button', { name: '关注 兰多·诺里斯' })).toHaveAttribute('aria-pressed', 'false')

    const second = rows.nth(1)
    await expect(second).toContainText('马克斯·维斯塔潘')
    await expect(second.locator('td').nth(2)).toHaveText('3')
    await expect(second.locator('td').nth(3)).toHaveText('荷兰')
    await expect(second.getByRole('link', { name: '红牛' })).toHaveAttribute('href', '/teams/red_bull')
    await expect(second.locator('td').nth(5)).toHaveText('401')

    await expectNoHorizontalOverflow(page)
  })

  test('关注车手：置顶、写入 localStorage、刷新后保持、仅看关注过滤与空态', async ({ page }) => {
    await page.goto('/drivers')
    const rows = page.locator('table.tbl tbody tr')

    // 关注原第 7 位的汉密尔顿 → 关注车手整体置顶（第 1 位），其余车手保持原顺序
    const hamiltonStar = page.getByRole('button', { name: '关注 刘易斯·汉密尔顿' })
    await expect(hamiltonStar).toHaveAttribute('aria-pressed', 'false')
    await hamiltonStar.click()

    const pressedStar = page.getByRole('button', { name: '取消关注 刘易斯·汉密尔顿' })
    await expect(pressedStar).toHaveAttribute('aria-pressed', 'true')
    await expect(rows).toHaveCount(7)
    await expect(rows.nth(0)).toContainText('刘易斯·汉密尔顿')
    await expect(rows.nth(1)).toContainText('兰多·诺里斯')
    await expect(rows.nth(2)).toContainText('马克斯·维斯塔潘')

    const stored = await page.evaluate(() => window.localStorage.getItem('pitlane.follow.drivers'))
    expect(stored).not.toBeNull()
    expect(JSON.parse(stored as string)).toEqual(['hamilton'])

    // 再关注诺里斯：两位关注车手排在最前（保持原相对顺序）
    await page.getByRole('button', { name: '关注 兰多·诺里斯' }).click()
    await expect(rows.nth(0)).toContainText('兰多·诺里斯')
    await expect(rows.nth(1)).toContainText('刘易斯·汉密尔顿')
    // 存储按关注先后追加；展示顺序仍按原始排名（置顶组内诺里斯在前）
    expect(
      JSON.parse((await page.evaluate(() => window.localStorage.getItem('pitlane.follow.drivers'))) as string),
    ).toEqual(['hamilton', 'norris'])

    // 刷新后关注状态与顺序保持
    await page.reload()
    await expect(page.getByRole('button', { name: '取消关注 兰多·诺里斯' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    await expect(page.getByRole('button', { name: '取消关注 刘易斯·汉密尔顿' })).toBeVisible()
    await expect(page.locator('table.tbl tbody tr').nth(0)).toContainText('兰多·诺里斯')

    // 仅看关注 → 只显示两位关注车手
    const onlyFollowed = page.getByRole('button', { name: '仅看关注' })
    await expect(onlyFollowed).toHaveAttribute('aria-pressed', 'false')
    await onlyFollowed.click()
    await expect(onlyFollowed).toHaveAttribute('aria-pressed', 'true')
    await expect(page.locator('table.tbl tbody tr')).toHaveCount(2)
    await expect(page.locator('table.tbl tbody')).toContainText('兰多·诺里斯')
    await expect(page.locator('table.tbl tbody')).toContainText('刘易斯·汉密尔顿')

    // 取消两位关注 → 空态引导
    await page.getByRole('button', { name: '取消关注 刘易斯·汉密尔顿' }).click()
    await expect(page.locator('table.tbl tbody tr')).toHaveCount(1)
    await page.getByRole('button', { name: '取消关注 兰多·诺里斯' }).click()
    await expect(page.getByText('还没有关注的车手，点击星标即可关注')).toBeVisible()
    await expect(page.locator('table.tbl')).toHaveCount(0)

    // 关闭仅看关注 → 恢复全部 7 行
    await onlyFollowed.click()
    await expect(onlyFollowed).toHaveAttribute('aria-pressed', 'false')
    await expect(page.locator('table.tbl tbody tr')).toHaveCount(7)
  })

  test('切换赛季到没有车手数据的 2025 显示空态，切回恢复', async ({ page }) => {
    await page.goto('/drivers')
    const select = page.getByRole('combobox', { name: '选择赛季' })
    await expect(select.locator('option')).toHaveCount(2)

    await select.selectOption('2025')
    await expect(page.locator('p.sub')).toHaveText('2025 赛季 · 0 位车手')
    await expect(page.getByText('该赛季暂无车手数据')).toBeVisible()
    await expect(page.locator('table.tbl')).toHaveCount(0)

    await select.selectOption('2026')
    await expect(page.locator('p.sub')).toHaveText('2026 赛季 · 7 位车手')
    await expect(page.locator('table.tbl tbody tr')).toHaveCount(7)
  })

  test('车手列表接口失败展示错误态，点击重试恢复', async ({ page, api }) => {
    api.fail('/api/v1/drivers')
    await page.goto('/drivers')

    await expect(page.getByText('数据加载失败：服务暂时不可用')).toBeVisible({ timeout: 15_000 })
    await expect(page.locator('table.tbl')).toHaveCount(0)

    api.recover()
    await page.getByRole('button', { name: '重试' }).click()
    await expect(page.locator('table.tbl tbody tr')).toHaveCount(7)
    await expect(page.getByText('数据加载失败：服务暂时不可用')).toHaveCount(0)
  })

  test('车手详情：档案字段、关注按钮与车队链接', async ({ page }) => {
    await page.goto('/drivers/norris')

    await expect(page.getByRole('heading', { level: 1, name: '兰多·诺里斯' })).toBeVisible()
    await expect(page.locator('main')).toContainText('DRIVER · NOR · 车手档案')
    const dl = page.locator('dl')
    await expect(dl.locator('div').filter({ hasText: '号码' })).toContainText('4')
    await expect(dl.locator('div').filter({ hasText: '国籍' })).toContainText('英国')
    await expect(dl.locator('div').filter({ hasText: '车队' }).getByRole('link', { name: '迈凯伦' })).toHaveAttribute(
      'href',
      '/teams/mclaren',
    )
    await expect(dl.locator('div').filter({ hasText: '当前积分' })).toContainText('442')

    // 详情页关注按钮与列表页共享同一份 localStorage 关注状态
    const star = page.getByRole('button', { name: '关注 兰多·诺里斯' })
    await expect(star).toHaveAttribute('aria-pressed', 'false')
    await star.click()
    await expect(page.getByRole('button', { name: '取消关注 兰多·诺里斯' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    expect(
      JSON.parse((await page.evaluate(() => window.localStorage.getItem('pitlane.follow.drivers'))) as string),
    ).toEqual(['norris'])
    await expectNoHorizontalOverflow(page)
  })
})

test.describe('车队页面', () => {
  test('车队列表卡片：名称、积分、名次与详情链接', async ({ page }) => {
    await page.goto('/teams')

    await expect(page.getByRole('heading', { level: 1, name: '车队' })).toBeVisible()
    await expect(page.locator('p.sub')).toHaveText('2026 赛季 · 4 支车队')

    const cards = page.locator('main div.panel')
    await expect(cards).toHaveCount(4)
    const mclaren = cards.filter({ hasText: '迈凯伦' })
    await expect(mclaren).toContainText('720 分')
    await expect(mclaren).toContainText('第 1 名')
    await expect(mclaren.getByRole('link', { name: /迈凯伦/ })).toHaveAttribute('href', '/teams/mclaren')
    await expect(mclaren.getByRole('button', { name: '关注 迈凯伦' })).toHaveAttribute('aria-pressed', 'false')

    const redBull = cards.filter({ hasText: '红牛' })
    await expect(redBull).toContainText('600 分')
    await expect(redBull).toContainText('第 2 名')
    await expect(redBull.getByRole('link', { name: /红牛/ })).toHaveAttribute('href', '/teams/red_bull')

    const ferrari = cards.filter({ hasText: '法拉利' })
    await expect(ferrari).toContainText('500 分')
    await expectNoHorizontalOverflow(page)
  })

  test('关注车队：仅看关注过滤、取消关注后的空态与 localStorage 持久化', async ({ page }) => {
    await page.goto('/teams')
    const cards = page.locator('main div.panel')

    await page.getByRole('button', { name: '关注 法拉利' }).click()
    await expect(page.getByRole('button', { name: '取消关注 法拉利' })).toHaveAttribute('aria-pressed', 'true')
    expect(
      JSON.parse((await page.evaluate(() => window.localStorage.getItem('pitlane.follow.teams'))) as string),
    ).toEqual(['ferrari'])

    await page.reload()
    await expect(page.getByRole('button', { name: '取消关注 法拉利' })).toBeVisible()

    const onlyFollowed = page.getByRole('button', { name: '仅看关注' })
    await onlyFollowed.click()
    await expect(onlyFollowed).toHaveAttribute('aria-pressed', 'true')
    await expect(page.locator('main div.panel')).toHaveCount(1)
    await expect(page.locator('main div.panel')).toContainText('法拉利')

    await page.getByRole('button', { name: '取消关注 法拉利' }).click()
    await expect(page.getByText('还没有关注的车队，点击星标即可关注')).toBeVisible()
    await expect(page.locator('main div.panel')).toHaveCount(0)

    await onlyFollowed.click()
    await expect(page.locator('main div.panel')).toHaveCount(4)
  })

  test('切换赛季到没有车队数据的 2025 显示空态', async ({ page }) => {
    await page.goto('/teams')
    await page.getByRole('combobox', { name: '选择赛季' }).selectOption('2025')

    await expect(page.locator('p.sub')).toHaveText('2025 赛季 · 0 支车队')
    await expect(page.getByText('该赛季暂无车队数据')).toBeVisible()
    await expect(page.locator('main div.panel')).toHaveCount(0)
  })

  test('车队详情：档案字段与关注按钮', async ({ page }) => {
    await page.goto('/teams/mclaren')

    await expect(page.getByRole('heading', { level: 1, name: '迈凯伦' })).toBeVisible()
    await expect(page.locator('main')).toContainText('TEAM · 车队档案')
    const dl = page.locator('dl')
    await expect(dl.locator('div').filter({ hasText: '国籍' })).toContainText('英国')
    await expect(dl.locator('div').filter({ hasText: '当前积分' })).toContainText('720')
    await expect(dl.locator('div').filter({ hasText: '当前名次' })).toContainText('1')

    const star = page.getByRole('button', { name: '关注 迈凯伦' })
    await star.click()
    await expect(page.getByRole('button', { name: '取消关注 迈凯伦' })).toHaveAttribute('aria-pressed', 'true')
    expect(
      JSON.parse((await page.evaluate(() => window.localStorage.getItem('pitlane.follow.teams'))) as string),
    ).toEqual(['mclaren'])
    await expectNoHorizontalOverflow(page)
  })
})

test.describe('赛道页面', () => {
  test('赛道列表：按赛道去重展示 4 条赛道卡片与平面图', async ({ page }) => {
    await page.goto('/circuits')

    await expect(page.getByRole('heading', { level: 1, name: '赛道' })).toBeVisible()
    await expect(page.locator('p.sub').first()).toContainText('2026 赛季 · 4 条赛道')
    const links = page.locator('main a[href^="/circuits/"]')
    await expect(links).toHaveCount(4)
    await expect(links.nth(0)).toHaveAttribute('href', '/circuits/albert_park')
    await expect(links.nth(0)).toContainText('阿尔伯特公园赛道')
    await expect(links.nth(0)).toContainText('ROUND 1')
    await expect(links.nth(0)).toContainText('已结束')
    await expect(links.nth(0)).toContainText('长度')
    await expect(links.nth(1)).toContainText('上海国际赛车场')
    await expect(links.nth(2)).toContainText('卢赛尔国际赛道')
    await expect(links.nth(3)).toContainText('亚斯码头赛道')
    await expect(page.getByRole('img', { name: '赛道平面图' })).toHaveCount(4)
    await expectNoHorizontalOverflow(page)
  })

  test('点击赛道卡片进入详情：标题、元信息、模式切换与赛果入口', async ({ page }) => {
    await page.goto('/circuits')
    await page.locator('main a[href="/circuits/albert_park"]').click()

    await expect(page).toHaveURL(/\/circuits\/albert_park$/)
    await expect(page.getByRole('heading', { level: 1, name: '阿尔伯特公园赛道' })).toBeVisible()
    const header = page.locator('main header')
    await expect(header).toContainText('Circuit · 2026 赛季 · Round 1')
    await expect(header).toContainText('Albert Park Grand Prix Circuit')
    await expect(header).toContainText('Melbourne, 澳大利亚')
    for (const label of ['长度', '圈数', '弯道', '时区', '分站']) {
      await expect(header).toContainText(label)
    }

    // 模式按钮：点击后写入 ?mode= 并切换激活态
    const modeTabs = page.locator('.tabs button')
    await expect(modeTabs).toHaveCount(3)
    await expect(modeTabs.nth(0)).toHaveText('SECTOR')
    await expect(modeTabs.nth(0)).toHaveClass(/active/)
    await page.getByRole('button', { name: 'DRS', exact: true }).click()
    await expect(page).toHaveURL(/mode=drs/)
    await expect(page.getByRole('button', { name: 'DRS', exact: true })).toHaveClass(/active/)
    await page.getByRole('button', { name: '纯净', exact: true }).click()
    await expect(page).toHaveURL(/mode=clean/)
    await expect(page.getByRole('button', { name: '纯净', exact: true })).toHaveClass(/active/)

    // 侧栏：当年分站信息与两个入口链接
    await expect(page.getByRole('heading', { name: '2026 分站' })).toBeVisible()
    await expect(page.getByRole('link', { name: '分站详情 →' })).toHaveAttribute('href', '/races/2026/1')
    await expect(page.getByRole('link', { name: '正赛成绩 →' })).toHaveAttribute(
      'href',
      '/results?year=2026&round=1&session=race',
    )
    await expect(page.getByRole('img', { name: '赛道平面图' })).toBeVisible()
    await expectNoHorizontalOverflow(page)
  })

  test('历届冠军：有数据时展示赛季、车手、车队与杆位/最快圈，缺失显示 —', async ({ page }) => {
    await page.goto('/circuits/albert_park')

    const section = page.locator('section').filter({ has: page.getByRole('heading', { name: '历届分站冠军' }) })
    await expect(section).toBeVisible()
    await expect(section).toContainText('2025')
    await expect(section).toContainText('2024')
    await expect(section).toContainText('兰多·诺里斯')
    await expect(section).toContainText('夏尔·勒克莱尔')
    await expect(section).toContainText('迈凯伦')
    await expect(section).toContainText('法拉利')

    const narrow = (page.viewportSize()?.width ?? 1280) < 768
    if (narrow) {
      // 窄屏：卡片堆叠；2024 年缺失杆位/最快圈显示 —
      await expect(section).toContainText('法拉利 · 杆位 — · 最快圈 —')
      await expect(section).toContainText('迈凯伦 · 杆位 Lando Norris · 最快圈 Lando Norris')
    } else {
      const rows = section.locator('table.tbl tbody tr')
      await expect(rows).toHaveCount(2)
      const first = rows.nth(0)
      await expect(first.locator('td').nth(0)).toHaveText('2025')
      await expect(first).toContainText('澳大利亚大奖赛')
      await expect(first).toContainText('兰多·诺里斯')
      await expect(first).toContainText('兰多·诺里斯') // 中文名
      await expect(first).toContainText('Lando Norris') // 原文名并列
      await expect(first).toContainText('迈凯伦')
      await expect(first.locator('td').nth(4)).toHaveText('Lando Norris')
      await expect(first.locator('td').nth(5)).toHaveText('Lando Norris')
      const second = rows.nth(1)
      await expect(second.locator('td').nth(0)).toHaveText('2024')
      await expect(second).toContainText('夏尔·勒克莱尔')
      await expect(second.locator('td').nth(3)).toHaveText('法拉利')
      await expect(second.locator('td').nth(4)).toHaveText('—')
      await expect(second.locator('td').nth(5)).toHaveText('—')
    }

    // 历届冠军中的分站名不可点击（旧赛季不生成坏链）
    await expect(section.getByRole('link')).toHaveCount(0)
  })

  test('没有历史数据的赛道显示接入中提示', async ({ page }) => {
    await page.goto('/circuits/shanghai')

    await expect(page.getByRole('heading', { level: 1, name: '上海国际赛车场' })).toBeVisible()
    const section = page.locator('section').filter({ has: page.getByRole('heading', { name: '历届冠军' }) })
    await expect(section).toContainText('暂无历史数据（2000 年起接入中）。')
    await expect(section.locator('table.tbl')).toHaveCount(0)
  })
})
