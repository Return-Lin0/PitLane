import { describe, expect, it, vi } from 'vitest'
import { installCanvasStub } from '../test/canvas'
import {
  driverStandingsFixture,
  raceChina,
  raceResultsFixture,
  raceResultsMissingFixture,
} from '../test/fixtures'
import { renderRaceShare, renderStandingsShare, canvasToPngBlob } from './shareCard'
import type { Result } from './types'

describe('shareCard：正赛分享卡内容构造（假 Canvas，不做像素断言）', () => {
  it('生成 1200×630 画布并绘制品牌行、赛道副标题与主标题分段', async () => {
    const stub = installCanvasStub()
    const canvas = await renderRaceShare({ season: 2026, round: 2, race: raceChina, rows: raceResultsFixture }, { noImages: true })

    expect(canvas.width).toBe(1200)
    expect(canvas.height).toBe(630)
    expect(stub.texts).toContain('FORMULA 1 · 2026 · ROUND 02 · RACE')
    expect(stub.texts).toContain('SHANGHAI INTERNATIONAL CIRCUIT · SHANGHAI · 2026.03.15')
    expect(stub.texts).toEqual(expect.arrayContaining(['中国', '大奖赛']))
  })

  it('只取正赛 P1–P3，与输入顺序无关；车手名中文映射、时间/差距/套圈正确', async () => {
    const stub = installCanvasStub()
    // 打乱输入顺序，并确认 P4/P5 不进入分享卡
    const rows: Result[] = [raceResultsFixture[1], raceResultsFixture[0], raceResultsFixture[3], raceResultsFixture[2], raceResultsFixture[4]]
    await renderRaceShare({ season: 2026, round: 2, race: raceChina, rows }, { noImages: true })

    const texts = stub.texts
    expect(texts).toEqual(expect.arrayContaining(['01', '02', '03']))
    expect(texts).not.toContain('04')
    expect(texts).not.toContain('05')

    // 车手名（中文映射）
    expect(texts).toContain('兰多·诺里斯')
    expect(texts).toContain('马克斯·维斯塔潘')
    expect(texts).toContain('夏尔·勒克莱尔')
    expect(texts).not.toContain('安德烈亚·基米·安东内利')
    expect(texts).not.toContain('兰斯·斯特罗尔')

    // 时间：P1 完赛时长；P2 差距 +12.345；P3 套圈 +1 圈
    expect(texts).toContain('1:23:43.456')
    expect(texts).toContain('+12.345')
    expect(texts).toContain('+1 圈')

    // 车队中文映射
    expect(texts).toContain('迈凯伦')
    expect(texts).toContain('红牛')
    expect(texts).toContain('法拉利')
  })

  it('头像/logo 不可用时（noImages）走 fallback：车手首字 + 纯文字车队名，不调用 drawImage', async () => {
    const stub = installCanvasStub()
    await renderRaceShare({ season: 2026, round: 2, race: raceChina, rows: raceResultsFixture }, { noImages: true })

    // 首字 fallback 由 drawAvatar 绘制：取中文名首字
    expect(stub.texts).toEqual(expect.arrayContaining(['兰', '马', '夏']))
    // 仅背景网格离屏 canvas 会 drawImage，不绘制任何头像/logo 图片
    expect(stub.drawImageCalls.filter(([source]) => source instanceof HTMLImageElement)).toHaveLength(0)
  })

  it('缺失值以 — 显示：完赛时间缺失、未知车手/车队回落原始值', async () => {
    const stub = installCanvasStub()
    await renderRaceShare({ season: 2026, round: 2, race: raceChina, rows: raceResultsMissingFixture }, { noImages: true })

    expect(stub.texts).toContain('—')
    // 未知车手 id 回落 driverName 原文
    expect(stub.texts).toEqual(expect.arrayContaining(['Rookie Driver', 'Rookie Team']))
    // 未知车队名原样显示（或 zhTeam 原样返回）
    expect(stub.texts).toEqual(expect.arrayContaining(['01']))
  })

  it('没有正赛成绩（空数组或仅有 P4 及以后）时显示空态文案，不绘制车手行', async () => {
    const stub = installCanvasStub()
    await renderRaceShare({ season: 2026, round: 2, race: raceChina, rows: [] }, { noImages: true })
    expect(stub.texts).toContain('暂无正赛成绩数据')
    // 仍有品牌行与标题
    expect(stub.texts).toContain('FORMULA 1 · 2026 · ROUND 02 · RACE')

    const stub2 = installCanvasStub()
    await renderRaceShare({ season: 2026, round: 2, race: raceChina, rows: [raceResultsFixture[3]] }, { noImages: true })
    expect(stub2.texts).toContain('暂无正赛成绩数据')
    expect(stub2.texts).not.toContain('安德烈亚·基米·安东内利')
  })

  it('赛道名称/地点/日期缺失时副标题显示 —', async () => {
    const stub = installCanvasStub()
    const raceWithoutMeta = {
      ...raceChina,
      date: '',
      circuit: { ...raceChina.circuit, name: '', locality: '' },
    }
    await renderRaceShare({ season: 2026, round: 2, race: raceWithoutMeta, rows: raceResultsFixture }, { noImages: true })
    expect(stub.texts).toContain('— · — · —')
  })

  it('无 2D context 时抛出明确错误', async () => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
    await expect(
      renderRaceShare({ season: 2026, round: 2, race: raceChina, rows: [] }, { noImages: true }),
    ).rejects.toThrow('Canvas 2D not supported')
  })
})

describe('shareCard：积分榜分享卡内容构造', () => {
  it('标题、副标题、品牌行', async () => {
    const stub = installCanvasStub()
    const canvas = await renderStandingsShare({ season: 2026, rows: driverStandingsFixture }, { noImages: true })
    expect(canvas.width).toBe(1200)
    expect(canvas.height).toBe(630)
    expect(stub.texts).toContain('车手')
    expect(stub.texts).toContain('积分榜')
    expect(stub.texts).toContain('FORMULA 1 · 2026 · DRIVERS\' STANDINGS')
    expect(stub.texts).toContain('TOP 5 · 2026 SEASON')
  })

  it('只取传入积分榜（原始顺序）的前 5，不包含第 6/7 名', async () => {
    const stub = installCanvasStub()
    await renderStandingsShare({ season: 2026, rows: driverStandingsFixture }, { noImages: true })

    const texts = stub.texts
    for (const pos of ['01', '02', '03', '04', '05']) expect(texts).toContain(pos)
    expect(texts).not.toContain('06')
    expect(texts).not.toContain('07')

    expect(texts).toContain('兰多·诺里斯')
    expect(texts).toContain('马克斯·维斯塔潘')
    expect(texts).toContain('奥斯卡·皮亚斯特里')
    expect(texts).toContain('夏尔·勒克莱尔')
    expect(texts).toContain('乔治·拉塞尔')
    expect(texts).not.toContain('基米·安东内利')
    expect(texts).not.toContain('刘易斯·汉密尔顿')

    // 积分与车队
    for (const pts of ['442', '401', '380', '350', '300']) expect(texts).toContain(pts)
    expect(texts).toContain('迈凯伦')
    expect(texts).toContain('红牛')
    expect(texts).toContain('法拉利')
    // 头像 fallback 首字
    expect(texts).toEqual(expect.arrayContaining(['兰', '马', '奥', '夏', '乔']))
    expect(stub.drawImageCalls.filter(([source]) => source instanceof HTMLImageElement)).toHaveLength(0)
  })

  it('空积分榜显示空态文案', async () => {
    const stub = installCanvasStub()
    await renderStandingsShare({ season: 2026, rows: [] }, { noImages: true })
    expect(stub.texts).toContain('暂无积分数据')
    expect(stub.texts).toContain('TOP 5 · 2026 SEASON')
  })

  it('名次缺失使用下标+1，车队缺失显示 —，车手名缺失头像用 ? 兜底', async () => {
    const stub = installCanvasStub()
    const rows = [
      { driverId: 'rookie', name: '', points: 0, wins: 0, podiums: 0, position: undefined as unknown as number },
    ]
    await renderStandingsShare({ season: 2026, rows }, { noImages: true })
    expect(stub.texts).toContain('01')
    expect(stub.texts).toContain('—')
    expect(stub.texts).toContain('0')
    expect(stub.texts).toContain('?')
  })
})

describe('shareCard：canvasToPngBlob', () => {
  it('toBlob 返回 Blob 时 resolve 同一对象，且 MIME 为 image/png', async () => {
    const blob = new Blob(['fake-png'], { type: 'image/png' })
    const toBlob = vi
      .spyOn(HTMLCanvasElement.prototype, 'toBlob')
      .mockImplementation((callback: BlobCallback) => callback(blob))
    const canvas = document.createElement('canvas')
    await expect(canvasToPngBlob(canvas)).resolves.toBe(blob)
    expect(toBlob).toHaveBeenCalledWith(expect.any(Function), 'image/png')
  })

  it('toBlob 回调 null 时 reject', async () => {
    vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((callback: BlobCallback) => callback(null))
    await expect(canvasToPngBlob(document.createElement('canvas'))).rejects.toThrow('canvas toBlob returned null')
  })

  it('toBlob 同步抛错时 reject 原错误', async () => {
    vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation(() => {
      throw new Error('boom')
    })
    await expect(canvasToPngBlob(document.createElement('canvas'))).rejects.toThrow('boom')
  })
})
