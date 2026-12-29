import { test, expect } from './support/test'
import type { Page } from '@playwright/test'

/** 当前焦点元素的「可读名称」：优先 aria-label，其次可见文本。 */
async function activeName(page: Page): Promise<string> {
  return page.evaluate(() => {
    const el = document.activeElement as HTMLElement | null
    if (!el || el === document.body) return ''
    const label = el.getAttribute('aria-label')
    return (label ?? el.textContent ?? '').trim()
  })
}

test.describe('键盘与弹层可访问性', () => {
  test('日历导出预览弹层：自动聚焦、Tab 循环限制在 dialog 内、Shift+Tab 反向、Esc 关闭并归还焦点', async ({
    page,
  }) => {
    await page.goto('/races')
    const trigger = page.getByRole('button', { name: '导出日历' })
    await trigger.click()
    await page.getByRole('menu', { name: '导出日历' }).getByRole('menuitem', { name: /全季 · 4 站/ }).click()

    const dialog = page.getByRole('dialog')
    await expect(dialog).toBeVisible()
    await expect(dialog).toHaveAttribute('aria-modal', 'true')
    // 打开后自动聚焦到关闭按钮（data-autofocus）
    await expect.poll(() => activeName(page)).toBe('关闭')
    // 打开期间锁定背景滚动
    expect(await page.evaluate(() => document.body.style.overflow)).toBe('hidden')

    // 正向 Tab 循环：每一步焦点都留在 dialog 内，最终从「下载全季 .ics」回到「关闭」
    const forward: string[] = []
    for (let i = 0; i < 6; i += 1) {
      await page.keyboard.press('Tab')
      forward.push(await activeName(page))
      const stillInside = await page.evaluate(() => {
        const el = document.activeElement
        return !!el && !!document.querySelector('[role="dialog"]')?.contains(el)
      })
      expect(stillInside, `第 ${i + 1} 次 Tab 后焦点跑出 dialog：${forward.join(' → ')}`).toBe(true)
      if (forward[forward.length - 1] === '关闭') break
    }
    expect(forward).toContain('取消')
    expect(forward).toContain('下载全季 .ics')
    expect(forward[forward.length - 1], `Tab 序列：${forward.join(' → ')}`).toBe('关闭')

    // Shift+Tab：关闭 → 下载全季 .ics（焦点陷阱反向）→ 取消（正常逆向顺序）
    await page.keyboard.press('Shift+Tab')
    await expect.poll(() => activeName(page)).toBe('下载全季 .ics')
    await page.keyboard.press('Shift+Tab')
    await expect.poll(() => activeName(page)).toBe('取消')

    // 任何时刻焦点都在 dialog 内
    const inside = await page.evaluate(() => {
      const el = document.activeElement
      return !!el && !!document.querySelector('[role="dialog"]')?.contains(el)
    })
    expect(inside).toBe(true)

    // Esc 关闭：卸载 dialog、归还焦点到触发按钮、恢复 body 滚动
    await page.keyboard.press('Escape')
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await expect(trigger).toBeFocused()
    expect(await page.evaluate(() => document.body.style.overflow)).toBe('')
  })

  test('分享弹层：生成完成后 Tab 不离开 dialog，Esc 关闭后焦点回到「生成分享图」', async ({ page }) => {
    await page.goto('/standings')
    const trigger = page.getByRole('button', { name: '生成分享图' })
    await expect(trigger).toBeEnabled()
    await trigger.click()

    const dialog = page.getByRole('dialog')
    await expect(dialog).toBeVisible()
    // 等分享图生成完成（链接语义）：出现下载按钮
    await expect(dialog.getByRole('button', { name: '下载 PNG' })).toBeEnabled({ timeout: 15_000 })
    await expect.poll(() => activeName(page)).toBe('关闭')

    // 连续 Tab：每一步焦点都必须仍在 dialog 内，且最终回到「关闭」
    const visited: string[] = []
    for (let i = 0; i < 5; i += 1) {
      await page.keyboard.press('Tab')
      visited.push(await activeName(page))
      const stillInside = await page.evaluate(() => {
        const el = document.activeElement
        return !!el && !!document.querySelector('[role="dialog"]')?.contains(el)
      })
      expect(stillInside, `第 ${i + 1} 次 Tab 后焦点跑出 dialog：${visited.join(' → ')}`).toBe(true)
    }
    expect(visited).toContain('关闭')
    expect(visited).toContain('下载 PNG')

    await page.keyboard.press('Escape')
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await expect(trigger).toBeFocused()
  })

  test('分享弹层「复制分享文案」可聚焦按钮，系统分享在无 Web Share 时不出现', async ({ page }) => {
    await page.goto('/results?year=2026&round=23&session=race')
    await page.getByRole('button', { name: '生成分享图' }).click()
    const dialog = page.getByRole('dialog')
    await expect(dialog).toBeVisible()
    await expect(dialog.getByRole('button', { name: '下载 PNG' })).toBeEnabled({ timeout: 15_000 })

    await expect(dialog.getByRole('button', { name: '复制分享文案' })).toBeEnabled()
    // 桌面 Chromium 无 navigator.share 时的降级：不显示系统分享按钮
    const hasShare = await page.evaluate(() => typeof navigator.share === 'function')
    if (!hasShare) {
      await expect(dialog.getByRole('button', { name: '系统分享' })).toHaveCount(0)
    }
    // 关闭按钮是 dialog 内的可聚焦元素，且标签可访问
    await expect(dialog.getByRole('button', { name: '关闭' })).toBeVisible()
    await expect(dialog.locator('img')).toHaveAttribute('alt', '分站赛果分享图预览')
    await dialog.getByRole('button', { name: '关闭' }).click()
    await expect(page.getByRole('dialog')).toHaveCount(0)
  })
})
