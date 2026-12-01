const styles: Record<string, string> = {
  upcoming: 'bg-blue-50 text-blue-700 border-blue-200',
  live: 'bg-red-50 text-red-700 border-red-200',
  finished: 'bg-zinc-100 text-zinc-600 border-zinc-200',
  scheduled: 'bg-blue-50 text-blue-700 border-blue-200',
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
      className={`inline-flex items-center rounded-full border px-2 py-0.5 text-xs ${
        styles[status] ?? styles.scheduled
      }`}
    >
      {labels[status] ?? status}
    </span>
  )
}
