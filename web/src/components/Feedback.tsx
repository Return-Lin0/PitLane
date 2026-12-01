export function Loading({ label = '加载中…' }: { label?: string }) {
  return <div className="py-10 text-center text-sm text-zinc-500">{label}</div>
}

export function ErrorBox({ error }: { error: unknown }) {
  const message = error instanceof Error ? error.message : '未知错误'
  return (
    <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
      数据加载失败：{message}
    </div>
  )
}

export function Empty({ text }: { text: string }) {
  return <div className="py-10 text-center text-sm text-zinc-400">{text}</div>
}
