export function Loading({ label = '加载中…' }: { label?: string }) {
  return <div className="py-10 text-center text-sm text-muted">{label}</div>
}

export function ErrorBox({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  const message = error instanceof Error ? error.message : '未知错误'
  return (
    <div className="rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-300">
      <div>数据加载失败：{message}</div>
      <div className="mt-2 flex items-center gap-3">
        <span className="text-xs text-red-400/80">可能是网络中断或服务未启动。</span>
        {onRetry && (
          <button
            type="button"
            onClick={onRetry}
            className="rounded-md border border-red-400/40 bg-red-500/10 px-2.5 py-1 text-xs font-medium text-red-200 hover:bg-red-500/20"
          >
            重试
          </button>
        )}
      </div>
    </div>
  )
}

export function Empty({ text }: { text: string }) {
  return <div className="py-10 text-center text-sm text-muted">{text}</div>
}

export function NotFound() {
  return (
    <div className="py-20 text-center">
      <div className="text-5xl font-bold text-white/15">404</div>
      <p className="mt-3 text-sm text-muted">页面不存在，可能链接有误或内容已移除。</p>
      <a
        href="/"
        className="mt-4 inline-block rounded-lg bg-f1-red px-4 py-2 text-sm font-medium text-white"
      >
        回到首页
      </a>
    </div>
  )
}
