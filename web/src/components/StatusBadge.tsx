const styles: Record<string, string> = {
  upcoming: 'border-blue-400/30 bg-blue-400/10 text-blue-300',
  live: 'border-red-400/30 bg-red-500/10 text-red-300',
  finished: 'border-line bg-white/5 text-muted',
  scheduled: 'border-blue-400/30 bg-blue-400/10 text-blue-300',
}

const labels: Record<string, string> = {
  upcoming: '待开赛',
  live: '进行中',
  finished: '已结束',
  scheduled: '待开赛',
}

export function StatusBadge({ status }: { status: string }) {
  return (
    <span
      className={`inline-flex items-center rounded border px-2 py-0.5 text-xs ${
        styles[status] ?? styles.scheduled
      }`}
    >
      {labels[status] ?? status}
    </span>
  )
}
