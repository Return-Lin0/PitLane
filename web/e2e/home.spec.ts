import { test, expect, expectNoHorizontalOverflow } from './support/test'

/**
 * 首页总览：使用 Playwright clock 把「现在」固定在 2026-12-10T00:00:00Z，
 * mock 的 meta.updatedAt 固定为 2026-12-06T15:00:00Z（相差 3 天 9 小时），
 * 这样倒计时/相对时间断言与真实机器日期无关。
 */
test.describe('首页总览', () => {
  test.beforeEach(async ({ page }) => {
    await page.clock.install({ time: new Date('2026-12-10T00:00:00Z') })
  })

  test('展示赛季已结束状态、最近赛果与积分领先者', async ({ page }) => {
    await page.goto('/')

    await expect(page).toHaveTitle(/F1/)
    const hero = page.locator('section').first()
    await expect(hero.getByRole('heading', { level: 1, name: '阿布扎比大奖赛' })).toBeVisible()
    await expect(hero).toContainText('SEASON COMPLETE · ROUND 23/04')
    await expect(hero).toContainText('2026 赛季 · 第 23 站')
    await expect(hero).toContainText('已结束 3 天')

    // 最近赛果：正面断言领奖台三人的时间/差距格式
    const recent = page
      .locator('section')
      .filter({ has: page.getByRole('heading', { name: '最近赛果' }) })
      .filter({ hasNot: page.getByRole('heading', { name: '赛季进度' }) })
    const podiumRows = recent.locator('li')
    await expect(podiumRows).toHaveCount(3)
    await expect(podiumRows.nth(0)).toContainText('P1')
    await expect(podiumRows.nth(0)).toContainText('兰多·诺里斯')
    await expect(podiumRows.nth(0)).toContainText('迈凯伦')
    await expect(podiumRows.nth(0)).toContainText('1:23:43.456')
    await expect(podiumRows.nth(1)).toContainText('P2')
    await expect(podiumRows.nth(1)).toContainText('马克斯·维斯塔潘')
    await expect(podiumRows.nth(1)).toContainText('红牛')
    await expect(podiumRows.nth(1)).toContainText('+12.345')
    await expect(podiumRows.nth(2)).toContainText('P3')
    await expect(podiumRows.nth(2)).toContainText('夏尔·勒克莱尔')
    await expect(podiumRows.nth(2)).toContainText('法拉利')
    await expect(podiumRows.nth(2)).toContainText('+1 圈')
    await expect(page.getByRole('link', { name: '完整成绩 →' })).toHaveAttribute(
      'href',
      '/results?year=2026&round=23&session=race',
    )

    // 车手积分 Top 5：取原始积分榜前 5（442 / 401 / 380 / 350 / 300），不包含第 6 名
    const standings = page
      .locator('section')
      .filter({ has: page.getByRole('heading', { name: '车手积分 Top 5' }) })
      .filter({ hasNot: page.getByRole('heading', { name: '赛季进度' }) })
    const topRows = standings.locator('li')
    await expect(topRows).toHaveCount(5)
    await expect(topRows.nth(0)).toContainText('兰多·诺里斯')
    await expect(topRows.nth(0)).toContainText('442')
    await expect(topRows.nth(4)).toContainText('乔治·拉塞尔')
    await expect(topRows.nth(4)).toContainText('300')
    await expect(topRows.nth(4)).not.toContainText('250')
    await expect(standings).not.toContainText('刘易斯·汉密尔顿')

    // 赛季进度：4/4 已完赛 → 100%
    const progress = page.getByRole('progressbar', { name: '赛季进度' })
    await expect(progress).toHaveAttribute('aria-valuenow', '100')
    await expect(page.getByText('4 / 4 站已完成')).toBeVisible()
    await expect(page.getByText('车队榜首')).toBeVisible()

    // 赛道平面图是无障碍可识别的图片，模式 tabs 可点击
    await expect(page.getByRole('img', { name: '赛道平面图' })).toBeVisible()
    await expect(page.getByRole('button', { name: '纯净' })).toBeVisible()

    // 主区域没有横向溢出
    await expectNoHorizontalOverflow(page)
  })

  test('Ticker 展示上一站冠军、领跑者与数据更新时间', async ({ page }) => {
    await page.goto('/')

    const ticker = page.getByRole('region', { name: '赛事滚动信息' })
    await expect(ticker).toBeVisible()
    await expect(ticker).toContainText('上一站 阿布扎比大奖赛 · 冠军 兰多·诺里斯')
    await expect(ticker).toContainText('赛季 4/4 站 · 已结束')
    await expect(ticker).toContainText('领跑 车手 兰多·诺里斯 442')
    await expect(ticker).toContainText('领跑 车队 迈凯伦 720')
    await expect(ticker).toContainText('数据更新 3 天前')

    // 页脚：超过 24h 未更新给出「数据可能过期」提示（同为 3 天前）
    await expect(page.locator('footer')).toContainText('数据可能过期：3 天前')
  })

  test('meta.updatedAt 缺失时页面仍可渲染，且不显示过期提示', async ({ page, api }) => {
    api.state.meta.updatedAt = null
    await page.goto('/')

    await expect(page.getByRole('heading', { level: 1, name: '阿布扎比大奖赛' })).toBeVisible()
    await expect(page.locator('footer')).not.toContainText('数据可能过期')
    await expect(page.getByRole('region', { name: '赛事滚动信息' })).not.toContainText('数据更新')
  })

  test('顶部导航可跳转到赛历页面', async ({ page }) => {
    await page.goto('/')

    const nav = page.getByRole('navigation')
    await expect(nav.getByRole('link')).toHaveCount(8)
    await expect(nav.getByRole('link', { name: '首页' })).toHaveAttribute('aria-current', 'page')

    await nav.getByRole('link', { name: '赛历' }).click()
    await expect(page).toHaveURL(/\/races$/)
    await expect(page.getByRole('heading', { level: 1, name: '赛历' })).toBeVisible()
    await expect(nav.getByRole('link', { name: '赛历' })).toHaveAttribute('aria-current', 'page')
  })
})
