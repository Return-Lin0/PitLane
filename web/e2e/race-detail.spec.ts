import { readFile } from 'node:fs/promises'
import { test, expect, expectNoHorizontalOverflow } from './support/test'

test.describe('分站详情', () => {
  test('已结束分站展示节次时间表、领奖台与成绩入口', async ({ page }) => {
    await page.goto('/races/2026/23')

    await expect(page.getByRole('heading', { level: 1, name: '阿布扎比大奖赛' })).toBeVisible()
    const main = page.locator('main')
    await expect(main).toContainText('2026 赛季 · 第 23 站')
    await expect(main).toContainText('亚斯码头赛道 · Abu Dhabi')
    await expect(page.getByRole('button', { name: '导出本站' })).toBeEnabled()

    // 节次表：列头与两行（排位 / 正赛）
    const table = page.locator('table.tbl')
    for (const head of ['节次', '赛道当地时间', '我的时间', '倒计时', '状态']) {
      await expect(table.getByRole('columnheader', { name: head })).toBeVisible()
    }
    const rows = table.locator('tbody tr')
    await expect(rows).toHaveCount(2)
    await expect(rows.nth(0)).toContainText('排位')
    await expect(rows.nth(0)).toContainText('12月05日 18:00')
    await expect(rows.nth(0)).toContainText('GMT+4')
    await expect(rows.nth(0)).toContainText('12月05日 22:00')
    await expect(rows.nth(1)).toContainText('正赛')
    await expect(rows.nth(1)).toContainText('12月06日 17:00')
    await expect(rows.nth(1)).toContainText('12月06日 21:00')
    // 已结束的节次倒计时显示 —
    await expect(rows.nth(0).locator('td').nth(3)).toHaveText('—')
    await expect(rows.nth(1).locator('td').nth(3)).toHaveText('—')

    // 领奖台（mock 注入了 raceAustralia 的 podium；id 映射到中文名）
    const podium = page.getByRole('heading', { level: 2, name: '领奖台' })
    await expect(podium).toBeVisible()
    await expect(page.getByRole('link', { name: '兰多·诺里斯' })).toHaveAttribute('href', '/drivers/norris')
    await expect(page.getByRole('link', { name: '马克斯·维斯塔潘' })).toHaveAttribute(
      'href',
      '/drivers/max_verstappen',
    )
    await expect(page.getByRole('link', { name: '夏尔·勒克莱尔' })).toHaveAttribute(
      'href',
      '/drivers/leclerc',
    )

    // 成绩入口：仅包含已有节次（排位、正赛）
    const qualifyingLink = page.getByRole('link', { name: '排位赛成绩' })
    const raceLink = page.getByRole('link', { name: '正赛成绩' })
    await expect(qualifyingLink).toHaveAttribute(
      'href',
      '/results?year=2026&round=23&session=qualifying',
    )
    await expect(raceLink).toHaveAttribute('href', '/results?year=2026&round=23&session=race')
    await expect(page.getByRole('link', { name: '一练成绩' })).toHaveCount(0)

    await expectNoHorizontalOverflow(page)
  })

  test('导出本站 .ics：预览内容、下载文件、toast 与 Esc 关闭后焦点归还', async ({ page }) => {
    await page.goto('/races/2026/23')

    const trigger = page.getByRole('button', { name: '导出本站' })
    await trigger.click()

    const dialog = page.getByRole('dialog')
    await expect(dialog).toBeVisible()
    await expect(dialog).toHaveAttribute('aria-modal', 'true')
    await expect(dialog).toContainText('导出 2026 阿布扎比大奖赛 日历')
    await expect(dialog).toContainText('1 站 · 2 个日程 · 仅含正赛与排位')

    // 预览：按车手/车队排序的两个节次、当地时间与 UTC 偏移
    await expect(dialog).toContainText('Round 23 · 阿布扎比大奖赛')
    await expect(dialog).toContainText('亚斯码头赛道 · Abu Dhabi')
    await expect(dialog).toContainText('2026-12-05 18:00')
    await expect(dialog).toContainText('2026-12-06 17:00')
    await expect(dialog).toContainText('GMT+4')
    // 摘要面板
    await expect(dialog).toContainText('包含项目')
    await expect(dialog).toContainText('正赛 + 排位')
    await expect(dialog.locator('.sum-row').filter({ hasText: '范围' })).toContainText('本站')
    await expect(dialog).toContainText('2 个事件')
    await expect(dialog).toContainText('稳定 UID，不重复')
    await expect(dialog).toContainText('Apple / Google / Outlook')
    await expect(dialog).toContainText('文件：pitlane-2026-r23.ics')

    // 下载按钮可用，文件名符合约定，下载内容是可导入的 ICS
    const downloadButton = dialog.getByRole('button', { name: '下载本站 .ics' })
    await expect(downloadButton).toBeEnabled()
    const [download] = await Promise.all([page.waitForEvent('download'), downloadButton.click()])
    expect(download.suggestedFilename()).toBe('pitlane-2026-r23.ics')
    const filePath = await download.path()
    expect(filePath).toBeTruthy()
    const ics = await readFile(filePath as string, 'utf8')
    expect(ics).toContain('BEGIN:VCALENDAR')
    expect(ics).toContain('VERSION:2.0')
    expect(ics).toContain('UID:pitlane-2026-r23-qualifying@pitlane')
    expect(ics).toContain('UID:pitlane-2026-r23-race@pitlane')
    expect(ics).toContain('DTSTART:20261205T140000Z')
    expect(ics).toContain('DTEND:20261205T150000Z')
    expect(ics).toContain('DTSTART:20261206T130000Z')
    expect(ics).toContain('DTEND:20261206T150000Z')
    expect(ics).toMatch(/END:VCALENDAR\r\n$/)

    await expect(page.locator('.toast')).toContainText(
      '已下载 pitlane-2026-r23.ics，可用 Apple 日历 / Google 日历 / Outlook 导入',
    )

    // Esc 关闭后对话框卸载，焦点回到触发按钮
    await page.keyboard.press('Escape')
    await expect(dialog).toHaveCount(0)
    await expect(trigger).toBeFocused()
  })

  test('未开赛分站显示倒计时，时间到达后显示「已开始」', async ({ page }) => {
    await page.clock.install({ time: new Date('2026-05-23T12:30:00Z') })
    await page.goto('/races/2026/8')

    await expect(page.getByRole('heading', { level: 1, name: '摩纳哥大奖赛' })).toBeVisible()
    const rows = page.locator('table.tbl tbody tr')
    await expect(rows).toHaveCount(2)
    // 排位 2026-05-23T14:00:00Z → 距现在约 1.5 小时
    await expect(rows.nth(0).locator('td').nth(3)).toHaveText(/^01:(29|30):\d{2}$/)
    // 正赛 2026-05-24T13:00:00Z → 1 天 00:30:00（允许计时器走动 1 秒）
    await expect(rows.nth(1).locator('td').nth(3)).toHaveText(/^1天 00:(29|30):\d{2}$/)
    // 状态仍为待开赛
    await expect(rows.nth(0)).toContainText('待开赛')
  })

  test('节次时间已过的待开赛状态显示「已开始」', async ({ page }) => {
    await page.clock.install({ time: new Date('2026-05-24T14:00:00Z') })
    await page.goto('/races/2026/8')

    await expect(page.getByRole('heading', { level: 1, name: '摩纳哥大奖赛' })).toBeVisible()
    const rows = page.locator('table.tbl tbody tr')
    await expect(rows.nth(0).locator('td').nth(3)).toHaveText('已开始')
    await expect(rows.nth(1).locator('td').nth(3)).toHaveText('已开始')
  })

  test('缺少节次时间时给出提示并禁用「导出本站」', async ({ page, api }) => {
    api.state.raceDetails['2026-8'] = { ...api.state.raceDetails['2026-8'], sessions: [] }
    await page.goto('/races/2026/8')

    await expect(page.getByRole('heading', { level: 1, name: '摩纳哥大奖赛' })).toBeVisible()
    await expect(page.getByText('暂无节次时间数据')).toBeVisible()
    const trigger = page.getByRole('button', { name: '导出本站' })
    await expect(trigger).toBeDisabled()
    await expect(trigger).toHaveAttribute('title', '暂无排位/正赛时间')
    await expect(page.getByRole('link', { name: /成绩$/ })).toHaveCount(0)
    await expect(page.getByRole('heading', { level: 2, name: '领奖台' })).toHaveCount(0)
  })
})
