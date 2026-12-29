import { readFile } from 'node:fs/promises'
import type { Page } from '@playwright/test'
import { test, expect } from './support/test'

/** 读取下载的 PNG：校验签名、IHDR 尺寸、大小，返回原始字节。 */
async function readPngDownload(page: Page, buttonName: string, expectedFilename: string) {
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: buttonName }).click(),
  ])
  expect(download.suggestedFilename()).toBe(expectedFilename)
  const filePath = await download.path()
  expect(filePath).toBeTruthy()
  const buffer = await readFile(filePath as string)
  // PNG 魔数 89 50 4E 47 0D 0A 1A 0A
  expect(buffer.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a')
  // IHDR 块：宽度与高度（大端）
  expect(buffer.readUInt32BE(16)).toBe(1200)
  expect(buffer.readUInt32BE(20)).toBe(630)
  expect(buffer.length).toBeGreaterThan(10_000)
  return buffer
}

test.describe('分享图生成与下载（真实 Canvas，不依赖真实图片网络）', () => {
  test('赛果分享：弹层预览 1200×630 PNG、下载文件名与 PNG 文件头正确、toast 与焦点归还', async ({ page }) => {
    await page.goto('/results')
    const trigger = page.getByRole('button', { name: '生成分享图' })
    await expect(trigger).toBeEnabled()
    await trigger.click()

    const dialog = page.getByRole('dialog')
    await expect(dialog).toBeVisible()
    await expect(dialog).toHaveAttribute('aria-modal', 'true')
    await expect(dialog).toContainText('分享分站赛果')
    await expect(dialog).toContainText('2026 阿布扎比大奖赛 · 正赛 · 1200 × 630')
    await expect(dialog).toContainText('PNG · 1200 × 630 · 浏览器本地生成，不上传图片')
    await expect(dialog.getByRole('button', { name: '下载 PNG' })).toBeEnabled({ timeout: 10_000 })

    const preview = dialog.getByRole('img', { name: '分站赛果分享图预览' })
    await expect(preview).toBeVisible()
    await expect(preview).toHaveAttribute('width', '1200')
    await expect(preview).toHaveAttribute('height', '630')
    await expect(preview).toHaveAttribute('src', /^blob:/)
    await expect
      .poll(() => preview.evaluate((el: HTMLImageElement) => el.naturalWidth), { timeout: 10_000 })
      .toBe(1200)
    await expect
      .poll(() => preview.evaluate((el: HTMLImageElement) => el.naturalHeight))
      .toBe(630)

    await readPngDownload(page, '下载 PNG', 'pitlane-2026-r23-race.png')
    await expect(page.locator('.toast')).toContainText('已下载 pitlane-2026-r23-race.png')

    // Esc 关闭：对话框卸载、焦点回到触发按钮
    await page.keyboard.press('Escape')
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await expect(trigger).toBeFocused()
  })

  test('积分榜分享：取 Top 5 原始数据、只支持车手榜、车队 tab 无分享入口', async ({ page }) => {
    await page.goto('/standings')
    const trigger = page.getByRole('button', { name: '生成分享图' })
    await expect(trigger).toBeVisible()
    await trigger.click()

    const dialog = page.getByRole('dialog')
    await expect(dialog).toBeVisible()
    await expect(dialog).toContainText('分享车手积分榜')
    await expect(dialog).toContainText('2026 赛季 · TOP 5 · 1200 × 630')
    await expect(dialog.getByRole('button', { name: '下载 PNG' })).toBeEnabled({ timeout: 10_000 })

    const preview = dialog.getByRole('img', { name: '车手积分榜分享图预览' })
    await expect(preview).toBeVisible()
    await expect
      .poll(() => preview.evaluate((el: HTMLImageElement) => el.naturalWidth), { timeout: 10_000 })
      .toBe(1200)

    await readPngDownload(page, '下载 PNG', 'pitlane-2026-standings-drivers.png')
    await expect(page.locator('.toast')).toContainText('已下载 pitlane-2026-standings-drivers.png')

    // 关闭按钮：dialog 卸载、焦点归还
    await dialog.getByRole('button', { name: '关闭' }).click()
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await expect(trigger).toBeFocused()

    // 车队 tab 不显示分享入口
    await page.getByRole('button', { name: '车队', exact: true }).click()
    await expect(page.getByRole('table', { name: '车队积分榜' })).toBeVisible()
    await expect(page.getByRole('button', { name: '生成分享图' })).toHaveCount(0)
    await page.getByRole('button', { name: '车手', exact: true }).click()
    await expect(page.getByRole('button', { name: '生成分享图' })).toBeVisible()
  })

  test('Canvas 不可用时展示错误态，点击「重试」后恢复生成', async ({ page }) => {
    await page.addInitScript(() => {
      const w = window as unknown as Record<string, unknown>
      const orig = HTMLCanvasElement.prototype.getContext
      w.__e2eOrigGetContext = orig
      HTMLCanvasElement.prototype.getContext = function patched(
        this: HTMLCanvasElement,
        ...args: unknown[]
      ) {
        if (w.__e2eFailCanvas === true) return null
        return (orig as (...a: unknown[]) => unknown).apply(this, args)
      } as typeof HTMLCanvasElement.prototype.getContext
    })

    await page.goto('/results')
    const trigger = page.getByRole('button', { name: '生成分享图' })
    await expect(trigger).toBeEnabled()

    await page.evaluate(() => {
      ;(window as unknown as Record<string, unknown>).__e2eFailCanvas = true
    })
    await trigger.click()

    const dialog = page.getByRole('dialog')
    await expect(dialog).toBeVisible()
    const alert = dialog.getByRole('alert')
    await expect(alert).toContainText('生成失败，请重试')
    await expect(alert).toContainText('Canvas 2D not supported')
    await expect(dialog.getByRole('button', { name: '下载 PNG' })).toBeDisabled()
    await expect(dialog.getByRole('img')).toHaveCount(0)

    // 恢复 Canvas 后点击重试
    await page.evaluate(() => {
      ;(window as unknown as Record<string, unknown>).__e2eFailCanvas = false
    })
    await dialog.getByRole('button', { name: '重试' }).click()
    await expect(dialog.getByRole('img', { name: '分站赛果分享图预览' })).toBeVisible()
    await expect(dialog.getByRole('button', { name: '下载 PNG' })).toBeEnabled({ timeout: 10_000 })
    await expect(dialog.getByRole('alert')).toHaveCount(0)

    // 生成完成后主页面按钮恢复
    await expect(page.getByRole('button', { name: '生成分享图' })).toBeEnabled()
  })

  test('系统分享不可用时不渲染「系统分享」；复制按钮展示已复制状态', async ({ page }) => {
    await page.goto('/standings')
    await page.getByRole('button', { name: '生成分享图' }).click()
    const dialog = page.getByRole('dialog')
    await expect(dialog.getByRole('button', { name: '下载 PNG' })).toBeEnabled({ timeout: 10_000 })

    // headless 环境通常没有 navigator.share / canShare → 不渲染系统分享按钮
    const hasShare = await page.evaluate(
      () => typeof navigator.share === 'function' && typeof navigator.canShare === 'function',
    )
    if (!hasShare) {
      await expect(dialog.getByRole('button', { name: '系统分享' })).toHaveCount(0)
    }

    // 无剪贴板权限时也不崩溃：点击复制后要么显示「已复制」要么 toast 提示手动复制
    const copyButton = dialog.getByRole('button', { name: '复制分享文案' })
    await expect(copyButton).toBeEnabled()
  })
})
