import { vi } from 'vitest'

/**
 * 用记录型假 2D context 替换 HTMLCanvasElement.getContext，只验证绘制入参，不做像素断言。
 * 通过 vi.spyOn 安装，restoreMocks 会在测试结束后自动恢复。
 */
export function installCanvasStub() {
  const texts: string[] = []
  const drawImageCalls: unknown[][] = []
  const gradient = { addColorStop: () => {} }

  const ctx: Record<string, unknown> = {
    fillRect: vi.fn(),
    strokeRect: vi.fn(),
    clearRect: vi.fn(),
    save: vi.fn(),
    restore: vi.fn(),
    translate: vi.fn(),
    rotate: vi.fn(),
    scale: vi.fn(),
    beginPath: vi.fn(),
    closePath: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    arcTo: vi.fn(),
    arc: vi.fn(),
    ellipse: vi.fn(),
    rect: vi.fn(),
    clip: vi.fn(),
    fill: vi.fn(),
    stroke: vi.fn(),
    strokeText: vi.fn(),
    setLineDash: vi.fn(),
    setTransform: vi.fn(),
    resetTransform: vi.fn(),
    drawImage: vi.fn((...args: unknown[]) => {
      drawImageCalls.push(args)
    }),
    fillText: vi.fn((text: string) => {
      texts.push(text)
    }),
    createRadialGradient: vi.fn(() => gradient),
    createLinearGradient: vi.fn(() => gradient),
    measureText: vi.fn((text: string) => ({ width: Array.from(text).length * 10 })),
  }
  for (const prop of [
    'fillStyle',
    'strokeStyle',
    'font',
    'textAlign',
    'textBaseline',
    'globalAlpha',
    'lineWidth',
    'lineCap',
    'lineJoin',
    'globalCompositeOperation',
    'shadowColor',
    'shadowBlur',
    'shadowOffsetX',
    'shadowOffsetY',
    'letterSpacing',
  ]) {
    ctx[prop] = ''
  }

  const getContextSpy = vi
    .spyOn(HTMLCanvasElement.prototype, 'getContext')
    .mockImplementation((() => ctx) as unknown as HTMLCanvasElement['getContext'])

  return { ctx, texts, drawImageCalls, getContextSpy }
}
