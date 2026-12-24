import { describe, expect, it } from 'vitest'
import { driverHeadshot, teamLogo } from './images'

const MEDIA = 'https://media.formula1.com/image/upload'
const VERSION = 'v1740000001'

describe('images：teamLogo URL 构造', () => {
  it('按车队 id 映射到官方资源并返回 64px 白色 logo', () => {
    expect(teamLogo('mercedes')).toBe(
      `${MEDIA}/c_fit,h_64/q_auto/${VERSION}/common/f1/2026/mercedes/2026mercedeslogowhite.webp`,
    )
  })

  it('带映射差异的 id（red_bull → redbullracing，aston_martin → astonmartin）', () => {
    expect(teamLogo('red_bull')).toBe(
      `${MEDIA}/c_fit,h_64/q_auto/${VERSION}/common/f1/2026/redbullracing/2026redbullracinglogowhite.webp`,
    )
    expect(teamLogo('aston_martin')).toContain('/common/f1/2026/astonmartin/2026astonmartinlogowhite.webp')
    expect(teamLogo('rb')).toContain('/common/f1/2026/racingbulls/2026racingbullslogowhite.webp')
  })

  it('无映射或缺失时返回 null', () => {
    expect(teamLogo()).toBeNull()
    expect(teamLogo('')).toBeNull()
    expect(teamLogo('unknown_team')).toBeNull()
  })
})

describe('images：driverHeadshot URL 构造', () => {
  it('默认宽度 200', () => {
    expect(driverHeadshot('norris')).toBe(
      `${MEDIA}/c_fill,w_200/q_auto/${VERSION}/common/f1/2026/mclaren/lannor01/2026mclarenlannor01right.webp`,
    )
  })

  it('支持自定义宽度', () => {
    expect(driverHeadshot('max_verstappen', 80)).toBe(
      `${MEDIA}/c_fill,w_80/q_auto/${VERSION}/common/f1/2026/redbullracing/maxver01/2026redbullracingmaxver01right.webp`,
    )
    expect(driverHeadshot('antonelli', 100)).toContain('/c_fill,w_100/q_auto/')
    expect(driverHeadshot('leclerc', 400)).toContain('/c_fill,w_400/q_auto/')
  })

  it('无映射或缺失时返回 null', () => {
    expect(driverHeadshot()).toBeNull()
    expect(driverHeadshot('')).toBeNull()
    expect(driverHeadshot('unknown_driver')).toBeNull()
  })
})
