import { useEffect, useRef, useState } from 'react'

type ToastListener = (message: string) => void

let pushToast: ToastListener | null = null

export function showToast(message: string): void {
  pushToast?.(message)
}

export function ToastHost() {
  const [message, setMessage] = useState<string | null>(null)
  const timer = useRef<number | null>(null)

  useEffect(() => {
    pushToast = (m: string) => {
      setMessage(m)
      if (timer.current !== null) window.clearTimeout(timer.current)
      timer.current = window.setTimeout(() => setMessage(null), 2200)
    }
    return () => {
      pushToast = null
      if (timer.current !== null) window.clearTimeout(timer.current)
    }
  }, [])

  return (
    <div className={`toast ${message ? 'show' : ''}`} role="status" aria-live="polite">
      {message ?? ''}
    </div>
  )
}
