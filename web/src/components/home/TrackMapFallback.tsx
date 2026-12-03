/** 3D 不可用（WebGL 缺失 / 轮廓缺失 / 首屏懒加载中）时的静态 SVG 降级。 */
export default function TrackMapFallback({ path }: { path: string }) {
  return (
    <div className="flex h-full w-full items-center justify-center">
      <svg viewBox="0 0 1000 1000" className="h-full w-full" aria-hidden="true">
        <path d={path} fill="none" stroke="#1a1a21" strokeWidth={26} strokeLinejoin="round" />
        <path d={path} fill="none" stroke="#e10600" strokeWidth={4} strokeLinejoin="round" opacity={0.55} />
      </svg>
    </div>
  )
}
