import { test, expect } from './support/test'

/**
 * 默认配置下所有用例以 reducedMotion: 'reduce' 运行（见 playwright.config.ts）。
 * 这里单独覆盖为 no-preference，确认带完整动效时页面依然可用：
 * 首屏渲染、路由跳转、弹层打开/关闭与焦点归还。
 */
test.use({ reducedMotion: 'no-preference' })

test.describe('动效开启（no-preference）时页面仍可用', () => {
  test('首页完整渲染并可导航到赛历，赛历日历视图可切换', async ({ page }) => {
    await page.goto('/')

    await expect(page.getByRole('heading', { level: 1, name: '阿布扎比大奖赛' })).toBeVisible()
    await expect(page.getByRole('region', { name: '赛事滚动信息' })).toBeVisible()
    await expect(page.getByRole('progressbar', { name: '赛季进度' })).toBeVisible()

    // 轮询直到入场动效结束：标题每个字符的最终 opacity 都应回到 1（没有被动画卡在中间态）
    await expect
      .poll(
        () =>
          page.evaluate(() => {
            const hero = document.querySelector('main section h1')
            if (!hero) return -1
            const chars = Array.from(hero.querySelectorAll('span'))
            if (chars.length === 0) return Number(getComputedStyle(hero).opacity)
            return Math.min(...chars.map((el) => Number(getComputedStyle(el).opacity)))
          }),
        { timeout: 10_000 },
      )
      .toBeGreaterThan(0.95)

    await page.getByRole('navigation').getByRole('link', { name: '赛历' }).click()
    await expect(page).toHaveURL(/\/races$/)
    await expect(page.getByRole('heading', { level: 1, name: '赛历' })).toBeVisible()
    await expect(page.locator('main a.card')).toHaveCount(4)

    await page.getByRole('button', { name: '日历', exact: true }).click()
    await expect(page.getByRole('heading', { level: 2, name: '2026 年 12 月' })).toBeVisible()
    await expect(page.locator('.race-cal-grid')).toBeVisible()
  })

  test('积分榜分享弹层：打开、生成 PNG、关闭后卸载并把焦点还给触发按钮', async ({ page }) => {
    await page.goto('/standings')
    const trigger = page.getByRole('button', { name: '生成分享图' })
    await expect(trigger).toBeEnabled()
    await trigger.click()

    const dialog = page.getByRole('dialog')
    await expect(dialog).toBeVisible()
    await expect(dialog.getByRole('button', { name: '下载 PNG' })).toBeEnabled({ timeout: 15_000 })
    await expect(dialog.locator('img')).toHaveAttribute('alt', '车手积分榜分享图预览')

    await dialog.getByRole('button', { name: '关闭' }).click()
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await expect(trigger).toBeFocused()
  })

  test('分站详情与赛果页面在动效开启时正常展示', async ({ page }) => {
    await page.goto('/races/2026/23')
    await expect(page.getByRole('heading', { level: 1, name: '阿布扎比大奖赛' })).toBeVisible()
    await expect(page.getByRole('heading', { level: 2, name: '领奖台' })).toBeVisible()
    await expect(page.locator('table.tbl tbody tr')).toHaveCount(2)

    await page.goto('/results?year=2026&round=23&session=race')
    await expect(page.getByRole('heading', { level: 1, name: '赛果' })).toBeVisible()
    await expect(page.locator('table.tbl tbody tr')).toHaveCount(5)
    await expect(page.getByRole('button', { name: '生成分享图' })).toBeEnabled()
  })
})
