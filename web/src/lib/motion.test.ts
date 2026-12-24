import { describe, expect, it } from 'vitest'
import { mockReducedMotion } from '../test/test-utils'
import { MOTION_PRESETS, prefersReducedMotion } from './motion'

describe('motion：Apple 预设参数', () => {
  const apple = MOTION_PRESETS.apple

  it('入场 / 退场 / 计数等时长保持阶段十五约定', () => {
    expect(apple.entranceDuration).toBe(420)
    expect(apple.pageDuration).toBe(300)
    expect(apple.countDuration).toBe(1000)
    expect(apple.modalDuration).toBe(240)
    expect(apple.modalExitDuration).toBe(220)
    expect(apple.starDuration).toBe(420)
    expect(apple.navDuration).toBe(320)
    expect(apple.drawDuration).toBe(920)
    expect(apple.barDuration).toBe(600)
  })

  it('stagger 与位移参数', () => {
    expect(apple.staggerMs).toBe(32)
    expect(apple.travelY).toBe(18)
    expect(apple.charStaggerMs).toBe(28)
  })

  it('spring 默认时长 420ms，可指定时长并覆盖 settlingDuration', () => {
    const byDefault = apple.spring()
    expect((byDefault as { settlingDuration?: number }).settlingDuration).toBe(420)

    const custom = apple.spring(600)
    expect((custom as { settlingDuration?: number }).settlingDuration).toBe(600)
    expect((custom as { settlingDuration?: number }).settlingDuration).not.toBe(420)
  })

  it('microSpring 默认时长 260ms，可指定时长并覆盖 settlingDuration', () => {
    expect((apple.microSpring() as { settlingDuration?: number }).settlingDuration).toBe(260)
    expect((apple.microSpring(180) as { settlingDuration?: number }).settlingDuration).toBe(180)
  })

  it('spring 与 microSpring 使用不同的阻尼参数（返回不同缓动对象）', () => {
    const normal = apple.spring(420)
    const micro = apple.microSpring(420)
    expect(normal).not.toBe(micro)
    expect((normal as { settlingDuration?: number }).settlingDuration).toBe(420)
    expect((micro as { settlingDuration?: number }).settlingDuration).toBe(420)
  })
})

describe('motion：prefers-reduced-motion', () => {
  it('默认 stub 下返回 false（正常动效）', () => {
    expect(prefersReducedMotion()).toBe(false)
  })

  it('媒体查询命中 reduced-motion 时返回 true', () => {
    mockReducedMotion(true)
    expect(prefersReducedMotion()).toBe(true)
  })

  it('window.matchMedia 不可用时按 reduced 处理，跳过动画作为降级', () => {
    const target = window as unknown as { matchMedia?: typeof window.matchMedia }
    const original = target.matchMedia
    try {
      target.matchMedia = undefined
      expect(prefersReducedMotion()).toBe(true)
    } finally {
      target.matchMedia = original
    }
  })
})
