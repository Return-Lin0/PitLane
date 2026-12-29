import { act, render, renderHook, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { mockReducedMotion } from '../test/test-utils'

const anime = vi.hoisted(() => ({
  animate: vi.fn((..._args: any[]) => ({ revert: () => {} })),
  createScope: vi.fn((_options?: any) => ({
    execute: (fn: () => unknown) => fn(),
    revert: () => {},
  })),
  spring: vi.fn((_params?: any) => ({ settlingDuration: 0 })),
  stagger: vi.fn((value?: any) => value),
}))

vi.mock('animejs', () => anime)

import { useMotionScope, useReducedMotion, useStaggerEntrance } from './motion'

describe('motion hooks：useReducedMotion 响应媒体查询', () => {
  it('默认 false，媒体查询变化后更新为 true', () => {
    let matches = false
    const listeners: Array<(event: MediaQueryListEvent) => void> = []
    vi.spyOn(window, 'matchMedia').mockImplementation(
      (query: string) =>
        ({
          get matches() {
            return matches
          },
          media: query,
          onchange: null,
          addListener: () => {},
          removeListener: () => {},
          addEventListener: (_type: string, listener: (event: MediaQueryListEvent) => void) => {
            listeners.push(listener)
          },
          removeEventListener: () => {},
          dispatchEvent: () => false,
        }) as unknown as MediaQueryList,
    )

    const { result, unmount } = renderHook(() => useReducedMotion())
    expect(result.current).toBe(false)

    act(() => {
      matches = true
      for (const listener of listeners) listener({ matches: true } as MediaQueryListEvent)
    })
    expect(result.current).toBe(true)
    unmount()
  })
})

function StaggerHost({ k, items }: { k: string; items: string[] }) {
  const ref = useStaggerEntrance<HTMLUListElement>(k)
  return (
    <ul ref={ref} aria-label="列表">
      {items.map((item) => (
        <li key={item}>{item}</li>
      ))}
    </ul>
  )
}

describe('motion hooks：useStaggerEntrance', () => {
  it('正常模式调用 animate 播放，同一 key 不重复播放，卸载时 revert', () => {
    const revertAnim = vi.fn()
    const revertScope = vi.fn()
    anime.animate.mockReturnValueOnce({ revert: revertAnim })
    anime.createScope.mockReturnValueOnce({
      execute: (fn: () => unknown) => fn(),
      revert: revertScope,
    } as never)

    const { rerender, unmount } = render(<StaggerHost k="2026:drivers" items={['a', 'b']} />)
    expect(anime.animate).toHaveBeenCalledTimes(1)
    const options = anime.animate.mock.calls[0][1] as Record<string, unknown>
    expect(options.opacity).toEqual([0, 1])
    expect(options.translateY).toEqual(['22px', '0px'])
    expect(options.duration).toBe(540)
    expect(options.delay).toBe(40)
    expect((options.ease as { settlingDuration?: number }).settlingDuration).toBe(540)

    rerender(<StaggerHost k="2026:drivers" items={['a', 'b']} />)
    expect(anime.animate).toHaveBeenCalledTimes(1)

    unmount()
    expect(revertAnim).toHaveBeenCalledTimes(1)
    expect(revertScope).toHaveBeenCalledTimes(1)
  })

  it('reduced-motion 时跳过 animate', () => {
    mockReducedMotion(true)
    render(<StaggerHost k="2026:drivers" items={['a', 'b']} />)
    expect(anime.animate).not.toHaveBeenCalled()
  })

  it('没有 matchMedia（老浏览器）时按 reduced 降级，不调用动画', () => {
    const target = window as unknown as { matchMedia?: typeof window.matchMedia }
    const original = target.matchMedia
    try {
      target.matchMedia = undefined
      render(<StaggerHost k="2026:drivers" items={['a', 'b']} />)
      expect(anime.animate).not.toHaveBeenCalled()
      expect(screen.getByRole('list', { name: '列表' })).toBeInTheDocument()
    } finally {
      target.matchMedia = original
    }
  })

  it('key 为空或没有可动画节点时跳过', () => {
    render(<StaggerHost k="k-empty" items={[]} />)
    expect(anime.animate).not.toHaveBeenCalled()
  })
})

function MotionScopeHost() {
  const { ref, run, reduced } = useMotionScope<HTMLDivElement>()
  return (
    <div ref={ref}>
      <span>scope-reduced-{String(reduced)}</span>
      <button type="button" onClick={() => run(() => 'ran')}>
        run
      </button>
    </div>
  )
}

describe('motion hooks：useMotionScope', () => {
  it('run 在根节点上创建 scope 并执行，卸载时 revert scope', () => {
    const revert = vi.fn()
    anime.createScope.mockReturnValueOnce({
      execute: (fn: () => unknown) => fn(),
      revert,
    } as never)

    const { unmount } = render(<MotionScopeHost />)
    expect(screen.getByText('scope-reduced-false')).toBeInTheDocument()
    // 根节点已挂载但尚未 run，不提前创建 scope
    expect(anime.createScope).not.toHaveBeenCalled()

    act(() => {
      screen.getByRole('button', { name: 'run' }).click()
    })
    expect(anime.createScope).toHaveBeenCalledTimes(1)
    const root = anime.createScope.mock.calls[0][0] as { root: HTMLElement }
    expect(root.root.tagName).toBe('DIV')

    unmount()
    expect(revert).toHaveBeenCalledTimes(1)
  })
})
