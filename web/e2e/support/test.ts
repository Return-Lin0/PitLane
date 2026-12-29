import { test as base, expect, type ConsoleMessage, type Page } from '@playwright/test'
import { createMockApi, type MockApi } from './mock-api'

/**
 * 浏览器自己打印的资源加载日志（被阻断的外部图片、被测试刻意置为失败的 API 响应）。
 * 这些不是应用异常：应用层的 console.error 与未捕获异常仍然会被严格断言。
 */
const BROWSER_RESOURCE_NOISE = [
  /^Failed to load resource: net::ERR_/,
  /^Failed to load resource: the server responded with a status of \d{3}/,
]

export interface E2eFixtures {
  /** 已安装到当前 BrowserContext 的 API mock（自动 fixture）。 */
  api: MockApi
  /** 自动收集 pageerror / console.error；任何未预期错误都会让用例失败。 */
  consoleGuard: void
}

export const test = base.extend<E2eFixtures>({
  api: [
    async ({ context }, use) => {
      const api = createMockApi(context)
      await api.install()
      await use(api)
      // 等仍在途的请求在 mock 仍生效时完成：否则 teardown 时 unroute 会让尚未发出的
      // 页面请求（如响应式用例里刚 goto 就结束）漏到 vite preview 代理。
      await Promise.all(
        context.pages().map((page) => page.waitForLoadState('networkidle', { timeout: 5_000 }).catch(() => undefined)),
      )
      await api.dispose()
      expect(api.unmatched, '存在未被 mock 处理的 API 请求').toEqual([])
    },
    { auto: true },
  ],
  consoleGuard: [
    async ({ page }, use) => {
      const pageErrors: string[] = []
      const consoleErrors: string[] = []
      const onPageError = (error: Error): void => {
        pageErrors.push(error.stack ?? error.message)
      }
      const onConsole = (message: ConsoleMessage): void => {
        if (message.type() === 'error') consoleErrors.push(message.text())
      }
      page.on('pageerror', onPageError)
      page.on('console', onConsole)
      await use()
      page.off('pageerror', onPageError)
      page.off('console', onConsole)
      expect(pageErrors, '页面出现未捕获异常').toEqual([])
      const unexpected = consoleErrors.filter((text) => !BROWSER_RESOURCE_NOISE.some((re) => re.test(text)))
      expect(unexpected, '出现未预期的 console.error').toEqual([])
    },
    { auto: true },
  ],
})

/** 断言页面没有横向溢出（documentElement 的滚动宽度不超过视口宽度 + 1px 容差）。 */
export async function expectNoHorizontalOverflow(page: Page): Promise<void> {
  // 自动重试直到布局稳定（字体/数据渲染可能晚一帧）；用轮询结果携带诊断信息。
  await expect
    .poll(
      async () => {
        const metrics = await page.evaluate(() => {
          const de = document.documentElement
          return {
            scrollWidth: de.scrollWidth,
            innerWidth: window.innerWidth,
            title: document.title,
          }
        })
        return metrics.scrollWidth <= metrics.innerWidth + 1
          ? 'ok'
          : `「${metrics.title}」出现横向溢出：scrollWidth=${metrics.scrollWidth}，innerWidth=${metrics.innerWidth}`
      },
      { message: '页面出现横向溢出（documentElement.scrollWidth 超过 innerWidth + 1）' },
    )
    .toBe('ok')
}

export { expect }
