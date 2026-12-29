import { readFile } from 'node:fs/promises'
import { test, expect } from './support/test'

async function downloadIcs(page: import('@playwright/test').Page, buttonName: string) {
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: buttonName }).click()])
  const filePath = await download.path()
  expect(filePath).toBeTruthy()
  const content = await readFile(filePath as string, 'utf8')
  return { filename: download.suggestedFilename(), content }
}

function expectRfc5545Shape(ics: string) {
  expect(ics.startsWith('BEGIN:VCALENDAR\r\n')).toBe(true)
  expect(ics.endsWith('END:VCALENDAR\r\n')).toBe(true)
  // 每一行（展开后的物理行）按 UTF-8 字节计不超过 75，续行以单个空格开头
  const lines = ics.split('\r\n').filter((line) => line !== '')
  for (const line of lines) {
    expect(Buffer.byteLength(line, 'utf8'), `过长物理行：${line}`).toBeLessThanOrEqual(75)
  }
  expect(ics).not.toContain('\n\n')
}

test.describe('ICS 日历导出', () => {
  test('赛历页导出菜单：赛季结束后「未来 3 站」禁用并给出说明，「全季」可用', async ({ page }) => {
    // 使用真实时钟（晚于 fixture 的全部赛程）→ 未来 3 站为空
    await page.goto('/races')
    await expect(page.getByRole('combobox', { name: '选择赛季' })).toHaveValue('2026')

    const trigger = page.getByRole('button', { name: '导出日历' })
    await expect(trigger).toHaveAttribute('aria-haspopup', 'menu')
    await expect(trigger).toHaveAttribute('aria-expanded', 'false')
    await trigger.click()
    await expect(trigger).toHaveAttribute('aria-expanded', 'true')

    const menu = page.getByRole('menu', { name: '导出日历' })
    await expect(menu).toBeVisible()
    await expect(menu.getByRole('menuitem')).toHaveCount(2)

    const next3 = menu.getByRole('menuitem', { name: /未来 3 站/ })
    await expect(next3).toBeDisabled()
    await expect(next3).toContainText('赛季已结束，暂无可导出站次')
    await expect(next3.locator('.mi-side')).toHaveText('—')

    const all = menu.getByRole('menuitem', { name: /全季 · 4 站/ })
    await expect(all).toBeEnabled()
    await expect(all).toContainText('含正赛 + 排位 · 8 个日程')

    // 菜单本身不打开弹层；点击「全季」才进入预览弹层
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await all.click()
    const dialog = page.getByRole('dialog')
    await expect(dialog).toBeVisible()
    await expect(dialog).toContainText('导出 2026 全季日历')
    await expect(dialog).toContainText('4 站 · 8 个日程 · 仅含正赛与排位')
    await expect(dialog.locator('.sum-row').filter({ hasText: '范围' })).toContainText('全季')
    await expect(dialog).toContainText('Round 01 · 澳大利亚大奖赛')
    await expect(dialog).toContainText('Round 23 · 阿布扎比大奖赛')
    await expect(dialog.getByRole('button', { name: '下载全季 .ics' })).toBeEnabled()

    const { filename, content } = await downloadIcs(page, '下载全季 .ics')
    expect(filename).toBe('pitlane-2026-all.ics')
    expect(content.match(/BEGIN:VEVENT/g) ?? []).toHaveLength(8)
    for (const uid of [
      'UID:pitlane-2026-r1-qualifying@pitlane',
      'UID:pitlane-2026-r1-race@pitlane',
      'UID:pitlane-2026-r2-qualifying@pitlane',
      'UID:pitlane-2026-r2-race@pitlane',
      'UID:pitlane-2026-r22-qualifying@pitlane',
      'UID:pitlane-2026-r22-race@pitlane',
      'UID:pitlane-2026-r23-qualifying@pitlane',
      'UID:pitlane-2026-r23-race@pitlane',
    ]) {
      expect(content).toContain(uid)
    }
    // 练习赛不导出
    expect(content).not.toContain('fp1')
    expect(content).not.toContain('fp2')
    expect(content).not.toContain('fp3')
    // DTSTART / DTEND：每个 UTC 时间，正赛 2h、排位 1h
    expect(content).toContain('DTSTART:20260307T050000Z')
    expect(content).toContain('DTEND:20260307T060000Z')
    expect(content).toContain('DTSTART:20260308T040000Z')
    expect(content).toContain('DTEND:20260308T060000Z')
    expect((content.match(/DTSTART:/g) ?? []).length).toBe(8)
    expect((content.match(/DTEND:/g) ?? []).length).toBe(8)
    expectRfc5545Shape(content)

    // 下载后的 toast 提示
    await expect(page.locator('.toast')).toContainText('已下载 pitlane-2026-all.ics')

    // 取消关闭弹层
    await dialog.getByRole('button', { name: '取消' }).click()
    await expect(page.getByRole('dialog')).toHaveCount(0)
  })

  test('时钟在赛季中段（2026-11-20）时「未来 3 站」可用：仅导出接下来的 2 站 4 个日程', async ({ page }) => {
    await page.clock.install({ time: new Date('2026-11-20T00:00:00Z') })
    await page.goto('/races')

    await page.getByRole('button', { name: '导出日历' }).click()
    const menu = page.getByRole('menu', { name: '导出日历' })
    const next3 = menu.getByRole('menuitem', { name: /未来 3 站/ })
    await expect(next3).toBeEnabled()
    await expect(next3).toContainText('接下来的 2 站 · 含正赛 + 排位')
    await expect(next3.locator('.mi-side')).toHaveText('4 个日程')

    await next3.click()
    const dialog = page.getByRole('dialog')
    await expect(dialog).toBeVisible()
    await expect(dialog).toContainText('导出 2026 未来 3 站日历')
    await expect(dialog).toContainText('2 站 · 4 个日程 · 仅含正赛与排位')
    await expect(dialog.locator('.sum-row').filter({ hasText: '范围' })).toContainText('未来 3 站')
    await expect(dialog).toContainText('Round 22 · 卡塔尔大奖赛')
    await expect(dialog).toContainText('Round 23 · 阿布扎比大奖赛')
    await expect(dialog).not.toContainText('Round 01 · 澳大利亚大奖赛')
    await expect(dialog).not.toContainText('Round 02 · 中国大奖赛')
    // 卡塔尔排位赛在当地 21:00（Asia/Qatar, GMT+3）
    await expect(dialog).toContainText('2026-11-28 21:00')
    await expect(dialog.locator('.sum-row').filter({ hasText: '日程数' })).toContainText('4 个事件')

    const { filename, content } = await downloadIcs(page, '下载未来 3 站 .ics')
    expect(filename).toBe('pitlane-2026-next3.ics')
    expect(content.match(/BEGIN:VEVENT/g) ?? []).toHaveLength(4)
    expect(content).toContain('UID:pitlane-2026-r22-qualifying@pitlane')
    expect(content).toContain('UID:pitlane-2026-r22-race@pitlane')
    expect(content).toContain('UID:pitlane-2026-r23-qualifying@pitlane')
    expect(content).toContain('UID:pitlane-2026-r23-race@pitlane')
    expect(content).not.toContain('UID:pitlane-2026-r1-')
    expect(content).not.toContain('UID:pitlane-2026-r2-')
    expect(content).not.toContain('UID:pitlane-2026-r8-')
    // DTSTAMP 来自冻结的 now
    expect((content.match(/DTSTAMP:20261120T000000Z/g) ?? []).length).toBe(4)
    // 卡塔尔排位 2026-11-28T18:00Z（1h），正赛 2026-11-29T16:00Z（2h）
    expect(content).toContain('DTSTART:20261128T180000Z')
    expect(content).toContain('DTEND:20261128T190000Z')
    expect(content).toContain('DTSTART:20261129T160000Z')
    expect(content).toContain('DTEND:20261129T180000Z')
    expect(content).toContain('DTSTART:20261205T140000Z')
    expect(content).toContain('DTEND:20261205T150000Z')
    expect(content).toContain('DTSTART:20261206T130000Z')
    expect(content).toContain('DTEND:20261206T150000Z')
    expectRfc5545Shape(content)
    await expect(page.locator('.toast')).toContainText('已下载 pitlane-2026-next3.ics')
    await expect(page.getByRole('dialog')).toBeVisible()
  })

  test('首页「加入日历」入口打开同一菜单，Esc 关闭菜单并把焦点留在触发按钮', async ({ page }) => {
    await page.clock.install({ time: new Date('2026-11-20T00:00:00Z') })
    await page.goto('/')

    const trigger = page.getByRole('button', { name: '加入日历' })
    await trigger.click()
    const menu = page.getByRole('menu', { name: '导出日历' })
    await expect(menu).toBeVisible()
    await expect(trigger).toHaveAttribute('aria-expanded', 'true')

    await page.keyboard.press('Escape')
    await expect(menu).toHaveCount(0)
    await expect(trigger).toHaveAttribute('aria-expanded', 'false')

    // 再次打开并选择「未来 3 站」→ 弹出预览弹层
    await trigger.click()
    await page.getByRole('menu', { name: '导出日历' }).getByRole('menuitem', { name: /未来 3 站/ }).click()
    const dialog = page.getByRole('dialog')
    await expect(dialog).toBeVisible()
    await expect(dialog).toContainText('导出 2026 未来 3 站日历')
    await expect(dialog.getByRole('button', { name: '下载未来 3 站 .ics' })).toBeEnabled()
  })
})
