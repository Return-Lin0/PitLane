export function Loading({ label = '加载中…' }: { label?: string }) {
  return <div className="py-10 text-center text-sm text-zinc-500">{label}</div>
}

export function ErrorBox({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  const message = error instanceof Error ? error.message : '未知错误'
  return (
    <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
      <div>数据加载失败：{message}</div>
      <div className="mt-2 flex items-center gap-3">
        <span className="text-xs text-red-500">可能是网络中断或服务未启动。</span>
        {onRetry && (
          <button
            type="button"
            onClick={onRetry}
            className="rounded-md border border-red-300 bg-white px-2.5 py-1 text-xs font-medium text-red-700 hover:bg-red-100"
          >
            重试
          </button>
        )}
      </div>
    </div>
  )
}

export function Empty({ text }: { text: string }) {
  return <div className="py-10 text-center text-sm text-zinc-400">{text}</div>
}

export function NotFound() {
  return (
    <div className="py-20 text-center">
      <div className="text-5xl font-bold text-zinc-300">404</div>
      <p className="mt-3 text-sm text-zinc-500">页面不存在，可能链接有误或内容已移除。</p>
      <a
        href="/"
        className="mt-4 inline-block rounded-lg bg-f1-red px-4 py-2 text-sm font-medium text-white"
      >
        回到首页
      </a>
    </div>
  )
}
