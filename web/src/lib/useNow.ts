import { useEffect, useState } from 'react'

/** 定时刷新当前时间戳，用于相对时间与数据过期判断自动更新。 */
export function useNow(interval = 30_000) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), interval)
    return () => clearInterval(id)
  }, [interval])
  return now
}
