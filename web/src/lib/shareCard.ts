import { driverHeadshot, teamLogo } from './images'
import { formatRaceTime, zhDriverName, zhRaceName, zhTeam } from './format'
import type { DriverStanding, Race, Result } from './types'

export interface RaceShareInput {
  season: number
  round: number
  race: Race
  rows: Result[]
}

export interface StandingsShareInput {
  season: number
  rows: DriverStanding[]
}

export interface ShareRenderOptions {
  noImages?: boolean
}

const W = 1200
const H = 630
const CQ = 12 // 1cqw = 12px（1200 宽画布）
const px = (v: number) => v * CQ

const RED = '#e10600'
const TEXT = '#f4f6f8'
const SANS = '"Space Grotesk", "Noto Sans SC", "PingFang SC", "Microsoft YaHei", system-ui, sans-serif'
const MONO = 'ui-monospace, "SF Mono", "Cascadia Mono", Consolas, monospace'

const SIDE = px(5.2)
const TOP = px(4.1)
const BOTTOM = px(3.2)
const TITLE_SIZE = px(5.45)
const SUB_SIZE = px(1.32)
const FOOTER_BORDER = H - BOTTOM - 13 - px(1.45)
const CONTENT_BOTTOM = FOOTER_BORDER - px(0.75)
const HERO_TOP = TOP + 20 + px(2.5)
const SUB_TOP = HERO_TOP + TITLE_SIZE * 0.96 + px(1.05)

function pad2(n: number): string {
  return String(n).padStart(2, '0')
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const rad = Math.max(0, Math.min(r, w / 2, h / 2))
  ctx.beginPath()
  ctx.moveTo(x + rad, y)
  ctx.arcTo(x + w, y, x + w, y + h, rad)
  ctx.arcTo(x + w, y + h, x, y + h, rad)
  ctx.arcTo(x, y + h, x, y, rad)
  ctx.arcTo(x, y, x + w, y, rad)
  ctx.closePath()
}

function ellipsize(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  if (maxWidth <= 0) return ''
  if (ctx.measureText(text).width <= maxWidth) return text
  const chars = Array.from(text)
  let left = 0
  let right = chars.length
  while (left < right) {
    const mid = Math.ceil((left + right) / 2)
    const candidate = chars.slice(0, mid).join('') + '…'
    if (ctx.measureText(candidate).width <= maxWidth) left = mid
    else right = mid - 1
  }
  return chars.slice(0, left).join('') + '…'
}

async function waitForFonts(): Promise<void> {
  if (typeof document === 'undefined' || !document.fonts) return
  try {
    const loads = [
      document.fonts.load('700 65px "Noto Sans SC"').catch(() => []),
      document.fonts.load('400 15px "Noto Sans SC"').catch(() => []),
      document.fonts.load('700 35px "Space Grotesk"').catch(() => []),
      document.fonts.load('600 28px "Space Grotesk"').catch(() => []),
    ]
    await Promise.race([
      Promise.all(loads),
      new Promise((resolve) => window.setTimeout(resolve, 1500)),
    ])
    await Promise.race([
      document.fonts.ready,
      new Promise((resolve) => window.setTimeout(resolve, 1500)),
    ])
  } catch {
    // 字体加载失败时使用系统回退字体，不影响生成
  }
}

const imageCache = new Map<string, Promise<HTMLImageElement | null>>()

function loadImage(url: string | null, timeout = 3000): Promise<HTMLImageElement | null> {
  if (!url) return Promise.resolve(null)
  const cached = imageCache.get(url)
  if (cached) return cached
  const promise = new Promise<HTMLImageElement | null>((resolve) => {
    let settled = false
    const finish = (img: HTMLImageElement | null) => {
      if (settled) return
      settled = true
      if (!img) imageCache.delete(url)
      resolve(img)
    }
    try {
      const img = new Image()
      img.crossOrigin = 'anonymous'
      img.onload = () => finish(img)
      img.onerror = () => finish(null)
      img.src = url
      window.setTimeout(() => finish(null), timeout)
    } catch {
      finish(null)
    }
  })
  imageCache.set(url, promise)
  return promise
}

function drawBackground(ctx: CanvasRenderingContext2D): void {
  ctx.fillStyle = '#090b0d'
  ctx.fillRect(0, 0, W, H)

  // 右上红色光晕
  ctx.save()
  ctx.translate(W * 0.97, H * 0.08)
  ctx.scale(1, (55 * CQ) / (72 * CQ))
  const red = ctx.createRadialGradient(0, 0, 0, 0, 0, 72 * CQ)
  red.addColorStop(0, 'rgba(225,6,0,0.24)')
  red.addColorStop(0.62, 'rgba(225,6,0,0)')
  red.addColorStop(1, 'rgba(225,6,0,0)')
  ctx.fillStyle = red
  ctx.fillRect(-W * 2, -H * 2, W * 4, H * 4)
  ctx.restore()

  // 左下浅白光晕
  ctx.save()
  ctx.translate(0, H * 1.05)
  ctx.scale(1, (42 * CQ) / (55 * CQ))
  const white = ctx.createRadialGradient(0, 0, 0, 0, 0, 55 * CQ)
  white.addColorStop(0, 'rgba(255,255,255,0.05)')
  white.addColorStop(0.7, 'rgba(255,255,255,0)')
  white.addColorStop(1, 'rgba(255,255,255,0)')
  ctx.fillStyle = white
  ctx.fillRect(-W * 2, -H * 2, W * 4, H * 4)
  ctx.restore()

  // 5cqw 网格，径向渐隐
  try {
    const off = document.createElement('canvas')
    off.width = W
    off.height = H
    const g = off.getContext('2d')
    if (g) {
      const step = 5 * CQ
      g.strokeStyle = 'rgba(255,255,255,0.028)'
      g.lineWidth = 1
      for (let x = 0; x <= W; x += step) {
        g.beginPath()
        g.moveTo(x + 0.5, 0)
        g.lineTo(x + 0.5, H)
        g.stroke()
      }
      for (let y = 0; y <= H; y += step) {
        g.beginPath()
        g.moveTo(0, y + 0.5)
        g.lineTo(W, y + 0.5)
        g.stroke()
      }
      g.globalCompositeOperation = 'destination-in'
      g.save()
      g.translate(W * 0.56, H * 0.44)
      g.scale(1, (74 * CQ) / (88 * CQ))
      const mask = g.createRadialGradient(0, 0, 0, 0, 0, 88 * CQ)
      mask.addColorStop(0.2, 'rgba(0,0,0,1)')
      mask.addColorStop(1, 'rgba(0,0,0,0)')
      g.fillStyle = mask
      g.fillRect(-W * 2, -H * 2, W * 4, H * 4)
      g.restore()
      ctx.drawImage(off, 0, 0)
    }
  } catch {
    // 网格只是装饰，失败可忽略
  }
}

function drawF1Badge(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  fontSize: number,
  padX: number,
  padY: number,
): { w: number; h: number } {
  ctx.font = `700 ${fontSize}px ${SANS}`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  const tw = ctx.measureText('F1').width
  const w = tw + padX * 2
  const h = fontSize * 1.05 + padY * 2
  ctx.fillStyle = RED
  roundRect(ctx, x, y, w, h, px(0.25))
  ctx.fill()
  ctx.fillStyle = '#ffffff'
  ctx.fillText('F1', x + w / 2, y + h / 2 + fontSize * 0.02)
  return { w, h }
}

function drawBrandRow(ctx: CanvasRenderingContext2D, meta: string): void {
  const f1 = drawF1Badge(ctx, SIDE, TOP, px(1.05), px(0.55), px(0.28))
  const midY = TOP + f1.h / 2
  ctx.textBaseline = 'middle'
  ctx.textAlign = 'left'

  ctx.font = `700 ${px(1.28)}px ${SANS}`
  ctx.fillStyle = '#ffffff'
  const brandX = SIDE + f1.w + px(0.65)
  ctx.fillText('PIT LANE', brandX, midY)
  const brandW = ctx.measureText('PIT LANE').width

  ctx.font = `500 ${px(0.95)}px ${SANS}`
  ctx.fillStyle = '#8b96a1'
  ctx.fillText('中文数据站', brandX + brandW + px(0.6), midY)

  ctx.font = `500 ${px(1.02)}px ${MONO}`
  ctx.fillStyle = '#aeb7c1'
  ctx.textAlign = 'right'
  ctx.fillText(meta, W - SIDE, midY)
}

function drawTitle(
  ctx: CanvasRenderingContext2D,
  parts: { text: string; color: string }[],
): void {
  ctx.font = `700 ${TITLE_SIZE}px ${SANS}`
  ctx.textBaseline = 'top'
  ctx.textAlign = 'left'
  const maxWidth = W - SIDE * 2
  let total = parts.reduce((sum, part) => sum + ctx.measureText(part.text).width, 0)
  let scale = 1
  if (total > maxWidth) scale = Math.max(0.5, maxWidth / total)
  ctx.font = `700 ${TITLE_SIZE * scale}px ${SANS}`
  let x = SIDE
  for (const part of parts) {
    ctx.fillStyle = part.color
    ctx.fillText(part.text, x, HERO_TOP)
    x += ctx.measureText(part.text).width
  }
  total = x
  void total
}

function drawSubtitle(ctx: CanvasRenderingContext2D, text: string): void {
  ctx.font = `500 ${SUB_SIZE}px ${MONO}`
  ctx.fillStyle = '#aab3bd'
  ctx.textAlign = 'left'
  ctx.textBaseline = 'top'
  ctx.fillText(ellipsize(ctx, text, W - SIDE * 2), SIDE, SUB_TOP)
}

function drawFooter(ctx: CanvasRenderingContext2D): void {
  ctx.strokeStyle = 'rgba(255,255,255,0.12)'
  ctx.lineWidth = 1
  ctx.beginPath()
  ctx.moveTo(SIDE, FOOTER_BORDER + 0.5)
  ctx.lineTo(W - SIDE, FOOTER_BORDER + 0.5)
  ctx.stroke()

  const centerY = FOOTER_BORDER + px(1.45) + 6.5
  const badge = drawF1Badge(ctx, SIDE, centerY - 8.5, px(0.9), px(0.42), px(0.2))
  ctx.font = `700 ${px(1.05)}px ${SANS}`
  ctx.fillStyle = '#d2dae2'
  ctx.textAlign = 'left'
  ctx.textBaseline = 'middle'
  ctx.fillText('PIT LANE 中文数据站', SIDE + badge.w + px(0.55), centerY)

  ctx.font = `500 ${px(1.05)}px ${MONO}`
  ctx.fillStyle = '#7f8b97'
  ctx.textAlign = 'right'
  ctx.fillText('DATA · JOLPICA / OPENF1', W - SIDE, centerY)
}

function drawAvatar(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement | null,
  name: string,
  cx: number,
  cy: number,
  r: number,
): void {
  ctx.save()
  ctx.beginPath()
  ctx.arc(cx, cy, r, 0, Math.PI * 2)
  ctx.closePath()
  ctx.fillStyle = '#151a1f'
  ctx.fill()

  ctx.save()
  ctx.clip()
  if (img) {
    const iw = img.naturalWidth || img.width
    const ih = img.naturalHeight || img.height
    if (iw > 0 && ih > 0) {
      let sw = iw
      let sh = ih
      let sx = 0
      const sy = 0
      if (iw / ih > 1) {
        sw = ih
        sx = (iw - ih) / 2
      } else {
        sh = iw
      }
      ctx.drawImage(img, sx, sy, sw, sh, cx - r, cy - r, r * 2, r * 2)
    }
  }
  ctx.restore()

  if (!img) {
    ctx.fillStyle = '#cbd4dc'
    ctx.font = `700 ${r * 0.9}px ${SANS}`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    const first = Array.from(name.trim())[0] ?? '?'
    ctx.fillText(first, cx, cy + r * 0.03)
  }

  ctx.beginPath()
  ctx.arc(cx, cy, r, 0, Math.PI * 2)
  ctx.strokeStyle = 'rgba(255,255,255,0.14)'
  ctx.lineWidth = 1.5
  ctx.stroke()
  ctx.restore()
}

function drawTeamLine(
  ctx: CanvasRenderingContext2D,
  x: number,
  topY: number,
  teamName: string,
  logo: HTMLImageElement | null,
  maxWidth: number,
  badgeSize: number,
  fontSize: number,
): void {
  let textX = x
  if (logo) {
    const iw = logo.naturalWidth || logo.width
    const ih = logo.naturalHeight || logo.height
    if (iw > 0 && ih > 0) {
      ctx.save()
      ctx.fillStyle = '#11161b'
      roundRect(ctx, x, topY, badgeSize, badgeSize, badgeSize * 0.12)
      ctx.fill()
      ctx.strokeStyle = 'rgba(255,255,255,0.13)'
      ctx.lineWidth = 1
      ctx.stroke()
      ctx.beginPath()
      ctx.rect(x, topY, badgeSize, badgeSize)
      ctx.clip()
      const pad = badgeSize * 0.16
      const scale = Math.min((badgeSize - pad * 2) / iw, (badgeSize - pad * 2) / ih)
      const dw = iw * scale
      const dh = ih * scale
      ctx.drawImage(logo, x + (badgeSize - dw) / 2, topY + (badgeSize - dh) / 2, dw, dh)
      ctx.restore()
      textX = x + badgeSize + px(0.55)
    }
  }
  ctx.font = `400 ${fontSize}px ${SANS}`
  ctx.fillStyle = '#9aa6b2'
  ctx.textAlign = 'left'
  ctx.textBaseline = 'middle'
  const txt = ellipsize(ctx, zhTeam(teamName), Math.max(0, maxWidth - (textX - x)))
  ctx.fillText(txt, textX, topY + badgeSize / 2 + 1)
}

function drawSeparator(ctx: CanvasRenderingContext2D, y: number, alpha = 0.09): void {
  ctx.strokeStyle = `rgba(255,255,255,${alpha})`
  ctx.lineWidth = 1
  ctx.beginPath()
  ctx.moveTo(SIDE, y + 0.5)
  ctx.lineTo(W - SIDE, y + 0.5)
  ctx.stroke()
}

export async function renderRaceShare(
  input: RaceShareInput,
  options: ShareRenderOptions = {},
): Promise<HTMLCanvasElement> {
  await waitForFonts()
  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Canvas 2D not supported')

  drawBackground(ctx)
  drawBrandRow(
    ctx,
    `FORMULA 1 · ${input.season} · ROUND ${pad2(input.round)} · RACE`,
  )

  const name = zhRaceName(input.race.name)
  const suffix = '大奖赛'
  if (name.endsWith(suffix) && name.length > suffix.length) {
    drawTitle(ctx, [
      { text: name.slice(0, -suffix.length), color: TEXT },
      { text: suffix, color: RED },
    ])
  } else {
    drawTitle(ctx, [{ text: name, color: TEXT }])
  }

  const circuitName = (input.race.circuit.name || '—').toUpperCase()
  const locality = (input.race.circuit.locality || '—').toUpperCase()
  const date = (input.race.date || '—').replace(/-/g, '.')
  drawSubtitle(ctx, `${circuitName} · ${locality} · ${date}`)

  const top3 = input.rows
    .filter((r) => typeof r.position === 'number' && r.position >= 1 && r.position <= 3)
    .sort((a, b) => (a.position ?? 0) - (b.position ?? 0))
    .slice(0, 3)

  drawFooter(ctx)

  if (top3.length === 0) {
    ctx.font = `500 ${px(1.3)}px ${SANS}`
    ctx.fillStyle = '#aab3bd'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText('暂无正赛成绩数据', W / 2, H / 2 + 28)
    return canvas
  }

  const images = options.noImages
    ? top3.map(() => ({ portrait: null as HTMLImageElement | null, logo: null as HTMLImageElement | null }))
    : await Promise.all(
        top3.map(async (row) => ({
          portrait: await loadImage(driverHeadshot(row.driverId, 200)),
          logo: await loadImage(teamLogo(row.constructorId)),
        })),
      )

  const rowH = px(2.95) * 1.05 + px(0.36) + px(2.6) + px(1.15) * 2
  const podiumTop = CONTENT_BOTTOM - top3.length * rowH
  drawSeparator(ctx, podiumTop, 0.13)

  const winner = input.rows.find((r) => r.position === 1)
  const rankW = px(4.2)
  const avatarD = px(6.8)
  const gap = px(1.35)

  for (let i = 0; i < top3.length; i++) {
    const row = top3[i]
    const rowTop = podiumTop + i * rowH
    const midY = rowTop + rowH / 2

    if (i > 0) drawSeparator(ctx, rowTop, 0.09)

    const pos = row.position ?? i + 1
    ctx.font = `700 ${px(4.3)}px ${MONO}`
    ctx.textAlign = 'left'
    ctx.textBaseline = 'middle'
    ctx.fillStyle = pos === 1 ? RED : '#c9d1d9'
    ctx.fillText(pad2(pos), SIDE, midY)

    const avatarCx = SIDE + rankW + gap + avatarD / 2
    const driverName = zhDriverName(row.driverId, row.driverName)
    drawAvatar(ctx, images[i].portrait, driverName, avatarCx, midY, avatarD / 2)

    const whoX = SIDE + rankW + gap + avatarD + gap
    ctx.font = `600 ${px(2.3)}px ${MONO}`
    const timeText = formatRaceTime(row, winner)
    const timeW = ctx.measureText(timeText).width
    const whoMax = W - SIDE - timeW - gap - whoX

    ctx.font = `700 ${px(2.95)}px ${SANS}`
    ctx.fillStyle = TEXT
    ctx.textAlign = 'left'
    ctx.textBaseline = 'top'
    const whoTop = rowTop + px(1.15)
    ctx.fillText(ellipsize(ctx, driverName, whoMax), whoX, whoTop)

    const teamTop = whoTop + px(2.95) * 1.05 + px(0.36)
    drawTeamLine(ctx, whoX, teamTop, row.team, images[i].logo, whoMax, px(2.6), px(1.12))

    ctx.font = `600 ${px(2.3)}px ${MONO}`
    ctx.fillStyle = '#e9eef3'
    ctx.textAlign = 'right'
    ctx.textBaseline = 'middle'
    ctx.fillText(timeText, W - SIDE, midY)
  }

  return canvas
}

export async function renderStandingsShare(
  input: StandingsShareInput,
  options: ShareRenderOptions = {},
): Promise<HTMLCanvasElement> {
  await waitForFonts()
  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Canvas 2D not supported')

  drawBackground(ctx)
  drawBrandRow(
    ctx,
    `FORMULA 1 · ${input.season} · DRIVERS' STANDINGS`,
  )
  drawTitle(ctx, [
    { text: '车手', color: TEXT },
    { text: '积分榜', color: RED },
  ])
  drawSubtitle(ctx, `TOP 5 · ${input.season} SEASON`)
  drawFooter(ctx)

  const top5 = input.rows.slice(0, 5)

  if (top5.length === 0) {
    ctx.font = `500 ${px(1.3)}px ${SANS}`
    ctx.fillStyle = '#aab3bd'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText('暂无积分数据', W / 2, H / 2 + 28)
    return canvas
  }

  const images = options.noImages
    ? top5.map(() => ({ portrait: null as HTMLImageElement | null, logo: null as HTMLImageElement | null }))
    : await Promise.all(
        top5.map(async (row) => ({
          portrait: await loadImage(driverHeadshot(row.driverId, 200)),
          logo: await loadImage(teamLogo(row.constructorId)),
        })),
      )

  const rowH = px(5.8)
  const listTop = CONTENT_BOTTOM - top5.length * rowH
  drawSeparator(ctx, listTop, 0.13)

  const maxPoints = Math.max(1, ...top5.map((r) => r.points))
  const rankW = px(3.5)
  const avatarD = 54
  const gap = px(1.2)
  const ptsW = px(4.3)
  const innerWidth = W - SIDE * 2
  const available = innerWidth - rankW - avatarD - ptsW - gap * 4
  const barW = Math.max(px(8), available * (0.58 / 1.63))
  const nameW = Math.max(0, available - barW)
  const barH = px(0.5)

  const nameFont = px(2.25)
  const nameLineH = nameFont * 1.05
  const teamBadge = 22
  const whoBlockH = nameLineH + px(0.22) + teamBadge

  for (let i = 0; i < top5.length; i++) {
    const row = top5[i]
    const rowTop = listTop + i * rowH
    const midY = rowTop + rowH / 2
    if (i > 0) drawSeparator(ctx, rowTop, 0.085)

    ctx.font = `700 ${px(2.7)}px ${MONO}`
    ctx.textAlign = 'left'
    ctx.textBaseline = 'middle'
    ctx.fillStyle = i === 0 ? RED : '#9aa6b2'
    ctx.fillText(pad2(row.position ?? i + 1), SIDE, midY)

    const avatarCx = SIDE + rankW + gap + avatarD / 2
    const driverName = zhDriverName(row.driverId, row.name)
    drawAvatar(ctx, images[i].portrait, driverName, avatarCx, midY, avatarD / 2)

    const nameX = SIDE + rankW + gap + avatarD + gap
    const whoTop = rowTop + (rowH - whoBlockH) / 2
    ctx.font = `700 ${nameFont}px ${SANS}`
    ctx.fillStyle = TEXT
    ctx.textAlign = 'left'
    ctx.textBaseline = 'top'
    ctx.fillText(ellipsize(ctx, driverName, nameW), nameX, whoTop)

    const teamTop = whoTop + nameLineH + px(0.22)
    drawTeamLine(ctx, nameX, teamTop, row.team ?? '', images[i].logo, nameW, teamBadge, px(1.0))

    const barX = nameX + nameW + gap
    const barY = midY - barH / 2
    ctx.fillStyle = 'rgba(255,255,255,0.11)'
    roundRect(ctx, barX, barY, barW, barH, barH / 2)
    ctx.fill()
    const fillW = barW * (Math.max(0, row.points) / maxPoints)
    if (fillW > 0.5) {
      const grad = ctx.createLinearGradient(barX, 0, barX + barW, 0)
      grad.addColorStop(0, '#b50400')
      grad.addColorStop(1, RED)
      ctx.fillStyle = grad
      roundRect(ctx, barX, barY, fillW, barH, barH / 2)
      ctx.fill()
    }

    ctx.font = `600 ${px(2.65)}px ${MONO}`
    ctx.fillStyle = '#f4f6f8'
    ctx.textAlign = 'right'
    ctx.textBaseline = 'middle'
    ctx.fillText(String(row.points), W - SIDE, midY)
  }

  return canvas
}

export function canvasToPngBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    try {
      canvas.toBlob((blob) => {
        if (blob) resolve(blob)
        else reject(new Error('canvas toBlob returned null'))
      }, 'image/png')
    } catch (err) {
      reject(err)
    }
  })
}
