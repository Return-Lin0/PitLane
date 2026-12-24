import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { driverHeadshot, teamLogo } from '../lib/images'
import { Headshot, TeamBadge } from './Identity'

describe('Identity：Headshot', () => {
  it('有映射时渲染头像 img，alt/title 为车手名，宽度至少 80', () => {
    render(<Headshot id="norris" name="兰多·诺里斯" />)
    const img = screen.getByRole('img', { name: '兰多·诺里斯' })
    expect(img).toHaveAttribute('src', driverHeadshot('norris', 80))
    expect(img).toHaveAttribute('width', '28')
    expect(img).toHaveAttribute('height', '28')
    expect(img).toHaveAttribute('loading', 'lazy')
    expect(img).toHaveAttribute('title', '兰多·诺里斯')
  })

  it('size 放大时请求更高分辨率（size*2，最小 80）', () => {
    render(<Headshot id="norris" name="兰多·诺里斯" size={64} />)
    expect(screen.getByRole('img', { name: '兰多·诺里斯' })).toHaveAttribute(
      'src',
      driverHeadshot('norris', 128),
    )
  })

  it('无映射时直接返回首字 fallback（span，无 img）', () => {
    const { container } = render(<Headshot id="unknown_driver" name="汉密尔顿" />)
    const span = screen.getByTitle('汉密尔顿')
    expect(span.tagName).toBe('SPAN')
    expect(span).toHaveTextContent('汉')
    expect(container.querySelector('img')).toBeNull()
  })

  it('id 缺失时返回首字 fallback', () => {
    render(<Headshot name="Max" />)
    expect(screen.getByTitle('Max')).toHaveTextContent('M')
  })

  it('图片加载失败后降级为首字 fallback', () => {
    const { container } = render(<Headshot id="norris" name="兰多·诺里斯" />)
    const img = screen.getByRole('img', { name: '兰多·诺里斯' })
    fireEvent.error(img)
    expect(container.querySelector('img')).toBeNull()
    expect(screen.getByTitle('兰多·诺里斯')).toHaveTextContent('兰')
  })
})

describe('Identity：TeamBadge', () => {
  it('有映射时渲染 img，alt 为车队名', () => {
    render(<TeamBadge id="mercedes" name="梅赛德斯" />)
    const img = screen.getByRole('img', { name: '梅赛德斯' })
    expect(img).toHaveAttribute('src', teamLogo('mercedes'))
    expect(img).toHaveAttribute('loading', 'lazy')
  })

  it('纯文字车队（无映射）不渲染任何元素', () => {
    const { container } = render(<TeamBadge id="unknown_team" name="未知车队" />)
    expect(container.firstChild).toBeNull()
  })

  it('id 缺失时不渲染任何元素', () => {
    const { container } = render(<TeamBadge name="未知车队" />)
    expect(container.firstChild).toBeNull()
  })

  it('图片加载失败后隐藏 logo，由外层纯文字车队名兜底', () => {
    const { container } = render(<TeamBadge id="mercedes" name="梅赛德斯" />)
    fireEvent.error(screen.getByRole('img', { name: '梅赛德斯' }))
    expect(container.firstChild).toBeNull()
  })
})
