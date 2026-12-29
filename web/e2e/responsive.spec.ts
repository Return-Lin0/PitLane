import { test, expect, expectNoHorizontalOverflow } from './support/test'

/** 关键页面：桌面 1440 与移动 375 两个 project 都会跑，断言无横向溢出。 */
const PAGES: { name: string; path: string }[] = [
  { name: '首页', path: '/' },
  { name: '赛历', path: '/races' },
  { name: '分站详情（已结束）', path: '/races/2026/23' },
  { name: '分站详情（未开赛）', path: '/races/2026/8' },
  { name: '赛果（正赛）', path: '/results?year=2026&round=23&session=race' },
  { name: '赛果（排位）', path: '/results?year=2026&round=1&session=qualifying' },
  { name: '积分榜（车手）', path: '/standings' },
  { name: '对比（车手）', path: '/compare?type=drivers&season=2026&a=norris&b=max_verstappen' },
  { name: '对比（车队）', path: '/compare?type=teams&season=2026&a=mclaren&b=red_bull' },
  { name: '车手列表', path: '/drivers' },
  { name: '车手详情', path: '/drivers/norris' },
  { name: '车队列表', path: '/teams' },
  { name: '车队详情', path: '/teams/mclaren' },
  { name: '赛道列表', path: '/circuits' },
  { name: '赛道详情', path: '/circuits/albert_park' },
  { name: '404 页面', path: '/no-such-page' },
]

test.describe('响应式布局：关键页面无横向溢出', () => {
  for (const { name, path } of PAGES) {
    test(`${name}（${path}）`, async ({ page }) => {
      await page.goto(path)
      await expect(page.locator('main')).toBeVisible()
      // 等数据加载完成（不再有加载态）再测量布局
      await expect(page.getByText('加载中…')).toHaveCount(0)
      await expectNoHorizontalOverflow(page)
    })
  }

  test('赛历日历视图与积分榜车队 tab 切换后无横向溢出', async ({ page }) => {
    await page.goto('/races')
    await page.getByRole('button', { name: '日历', exact: true }).click()
    await expect(page.getByRole('heading', { level: 2, name: '2026 年 12 月' })).toBeVisible()
    await expectNoHorizontalOverflow(page)

    await page.goto('/standings')
    await expect(page.getByRole('table', { name: '车手积分榜' })).toBeVisible()
    await page.locator('.tabs').getByRole('button', { name: '车队', exact: true }).click()
    await expect(page.getByRole('table', { name: '车队积分榜' })).toBeVisible()
    await expectNoHorizontalOverflow(page)
  })
})
