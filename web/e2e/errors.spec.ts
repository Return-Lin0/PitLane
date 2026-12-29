import { test, expect } from './support/test'

test.describe('错误态、404 与重试恢复', () => {
  test('未知路由显示 NotFound，可点击回到首页或查看赛历', async ({ page }) => {
    await page.goto('/no-such-page')
    await expect(page.getByText('这个页面不在赛道上')).toBeVisible()
    await expect(page.getByText('404')).toBeVisible()
    await expect(page.getByRole('link', { name: '回到首页' })).toHaveAttribute('href', '/')
    const calendarLink = page.getByRole('link', { name: '查看赛历' })
    await expect(calendarLink).toHaveAttribute('href', '/races')

    await calendarLink.click()
    await expect(page).toHaveURL(/\/races$/)
    await expect(page.getByRole('heading', { level: 1, name: '赛历' })).toBeVisible()
  })

  test('不存在的赛道 ID 落到 404 页面', async ({ page }) => {
    await page.goto('/circuits/ghost')
    await expect(page.getByText('这个页面不在赛道上')).toBeVisible()
    await expect(page.getByText('页面不存在，可能链接有误或内容已移除。')).toBeVisible()
  })

  test('不存在的分站返回错误态', async ({ page }) => {
    await page.goto('/races/2026/99')
    await expect(page.getByText('数据加载失败：暂无该分站数据')).toBeVisible()
    await expect(page.getByRole('button', { name: '重试' })).toBeVisible()
  })

  test('不存在的车手返回错误态', async ({ page }) => {
    await page.goto('/drivers/ghost')
    await expect(page.getByText('数据加载失败：暂无该车手数据')).toBeVisible()
    await expect(page.getByRole('button', { name: '重试' })).toBeVisible()
  })

  test('不存在的车队返回错误态', async ({ page }) => {
    await page.goto('/teams/ghost')
    await expect(page.getByText('数据加载失败：暂无该车队数据')).toBeVisible()
  })

  test('赛历接口失败显示错误态，恢复后点击重试重新加载', async ({ page, api }) => {
    api.fail('/api/v1/seasons/2026/races')
    await page.goto('/races')
    await expect(page.getByText('数据加载失败：服务暂时不可用')).toBeVisible()
    await expect(page.locator('main a.card')).toHaveCount(0)

    api.recover('/api/v1/seasons/2026/races')
    await page.getByRole('button', { name: '重试' }).click()

    await expect(page.getByRole('heading', { level: 1, name: '赛历' })).toBeVisible()
    await expect(page.locator('main a.card')).toHaveCount(4)
    await expect(page.getByText('数据加载失败：服务暂时不可用')).toHaveCount(0)
  })

  test('对比接口失败显示错误态，恢复后点击重试得到对比结果', async ({ page, api }) => {
    api.fail('/api/v1/compare/drivers')
    await page.goto('/compare?type=drivers&season=2026&a=norris&b=max_verstappen')
    await expect(page.getByText('数据加载失败：服务暂时不可用')).toBeVisible()

    api.recover('/api/v1/compare/drivers')
    await page.getByRole('button', { name: '重试' }).click()

    await expect(page.getByRole('heading', { level: 2, name: '指标对比' })).toBeVisible()
    await expect(page.locator('main article.card')).toHaveCount(2)
    await expect(page.getByText('数据加载失败：服务暂时不可用')).toHaveCount(0)
  })
})
