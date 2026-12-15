const labels: Record<string, string> = {
  upcoming: '待开赛',
  live: '进行中',
  finished: '已结束',
  scheduled: '待开赛',
}

export function StatusBadge({ status }: { status: string }) {
  const live = status === 'live'
  return (
    <span className={`tag ${live ? 'live' : ''}`}>
      {live && <span className="dot" />}
      {labels[status] ?? status}
    </span>
  )
}
