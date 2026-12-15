import { useState } from 'react'
import { driverHeadshot, teamLogo } from '../lib/images'

interface IdentityProps {
  id?: string
  name: string
  size?: number
  className?: string
}

/** 车手头像：没有官方图或加载失败时退化为姓名首字圆点 */
export function Headshot({ id, name, size = 28, className = '' }: IdentityProps) {
  const src = driverHeadshot(id, Math.max(size * 2, 80))
  const [failed, setFailed] = useState(false)

  if (!src || failed) {
    return (
      <span
        className={`inline-flex shrink-0 items-center justify-center rounded-full bg-white/10 font-semibold text-muted ring-1 ring-white/10 ${className}`}
        style={{ width: size, height: size, fontSize: Math.round(size * 0.42) }}
        title={name}
      >
        {name.trim().charAt(0)}
      </span>
    )
  }

  return (
    <img
      src={src}
      alt={name}
      title={name}
      width={size}
      height={size}
      loading="lazy"
      onError={() => setFailed(true)}
      className={`shrink-0 rounded-full bg-panel2 object-cover object-top ring-1 ring-white/10 ${className}`}
      style={{ width: size, height: size }}
    />
  )
}

/** 车队图标：白色 logo 放在深色底块上；无图标时不渲染 */
export function TeamBadge({ id, name, size = 28, className = '' }: IdentityProps) {
  const src = teamLogo(id)
  const [failed, setFailed] = useState(false)

  if (!src || failed) return null

  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center rounded-[2px] bg-panel2 ring-1 ring-white/10 ${className}`}
      style={{ width: size, height: size }}
      title={name}
    >
      <img
        src={src}
        alt={name}
        loading="lazy"
        onError={() => setFailed(true)}
        className="max-h-[68%] max-w-[68%] object-contain"
      />
    </span>
  )
}
