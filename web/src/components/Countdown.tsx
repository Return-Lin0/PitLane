import { useEffect, useState } from 'react'
import { countdownText } from '../lib/format'

export function Countdown({ target, className = '' }: { target: string; className?: string }) {
  const [now, setNow] = useState(() => Date.now())

  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(id)
  }, [])

  const done = new Date(target).getTime() <= now

  return (
    <span className={`tabular-nums ${done ? 'text-zinc-400' : 'font-mono'} ${className}`}>
      {countdownText(target, now)}
    </span>
  )
}
