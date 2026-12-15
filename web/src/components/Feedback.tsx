import { Link } from 'react-router-dom'

export function Loading({ label = '加载中…' }: { label?: string }) {
  return <div className="py-12 text-center text-sm text-muted">{label}</div>
}

export function ErrorBox({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  const message = error instanceof Error ? error.message : '未知错误'
  return (
    <div className="err">
      <div>
        <div className="kicker">LOAD FAILED</div>
        <p className="mt-3 text-[15px] font-medium text-ink">数据加载失败：{message}</p>
        <p className="mt-1.5 text-[12.5px] text-muted">可能是网络中断或服务未启动。</p>
        {onRetry && (
          <button type="button" onClick={onRetry} className="btn mt-5">
            重试
          </button>
        )}
      </div>
    </div>
  )
}

export function Empty({ text }: { text: string }) {
  return <div className="empty">{text}</div>
}

export function NotFound() {
  return (
    <div className="err !border-0 !p-16">
      <div>
        <div className="err-code">404</div>
        <p className="mt-5 text-lg font-semibold text-ink">这个页面不在赛道上</p>
        <p className="mt-2 text-sm text-muted">页面不存在，可能链接有误或内容已移除。</p>
        <div className="mt-6 flex flex-wrap justify-center gap-2.5">
          <Link to="/" className="btn">
            回到首页
          </Link>
          <Link to="/races" className="btn btn-ghost">
            查看赛历
          </Link>
        </div>
      </div>
    </div>
  )
}
