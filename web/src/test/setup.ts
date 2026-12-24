import '@testing-library/jest-dom/vitest'
import { cleanup } from '@testing-library/react'
import { afterAll, afterEach, beforeAll } from 'vitest'
import { server } from './server'

// 不启用 vitest globals，@testing-library/react 的自动 cleanup 不会注册，这里显式清理。
afterEach(() => {
  cleanup()
})

// 测试中任何未登记的请求都直接失败，确保不会访问真实网络或真实后端。
beforeAll(() => {
  server.listen({ onUnhandledRequest: 'error' })
})
afterEach(() => {
  server.resetHandlers()
})
afterAll(() => {
  server.close()
})

class ResizeObserverStub implements ResizeObserver {
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
}

class IntersectionObserverStub {
  readonly root: Element | Document | null = null
  readonly rootMargin = '0px'
  readonly thresholds: readonly number[] = [0]
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
  takeRecords(): IntersectionObserverEntry[] {
    return []
  }
}

function createMatchMedia(query: string): MediaQueryList {
  return {
    matches: false,
    media: query,
    onchange: null,
    addListener: () => {},
    removeListener: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => false,
  } as MediaQueryList
}

if (typeof window !== 'undefined') {
  window.matchMedia = (query: string) => createMatchMedia(query)
  window.ResizeObserver = ResizeObserverStub
  window.IntersectionObserver =
    IntersectionObserverStub as unknown as typeof IntersectionObserver
  Element.prototype.scrollIntoView = () => {}
  Element.prototype.animate = (() =>
    ({
      finished: Promise.resolve(),
      play: () => {},
      pause: () => {},
      cancel: () => {},
      finish: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
    }) as unknown as Animation) as typeof Element.prototype.animate

  if (typeof window.requestAnimationFrame !== 'function') {
    window.requestAnimationFrame = (callback: FrameRequestCallback) =>
      window.setTimeout(() => callback(performance.now()), 16)
    window.cancelAnimationFrame = (handle: number) => window.clearTimeout(handle)
  }
}
