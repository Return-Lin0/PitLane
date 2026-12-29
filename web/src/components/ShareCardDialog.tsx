import { useEffect, useMemo, useRef, useState } from 'react'
import { animate } from 'animejs'
import { ModalDialog } from './ModalDialog'
import { showToast } from './Toast'
import { prefersReducedMotion } from '../lib/motion'
import { zhRaceName } from '../lib/format'
import {
  canvasToPngBlob,
  renderRaceShare,
  renderStandingsShare,
  type RaceShareInput,
  type StandingsShareInput,
} from '../lib/shareCard'
import type { DriverStanding, Race, Result } from '../lib/types'

interface ShareCardDialogProps {
  open: boolean
  onClose: () => void
  kind: 'race' | 'standings'
  season: number
  round?: number
  race?: Race
  rows?: Result[]
  standingsRows?: DriverStanding[]
  onGeneratingChange?: (generating: boolean) => void
  originRect?: DOMRect | null
}

type Status = 'loading' | 'ready' | 'error'

function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.rel = 'noopener'
  document.body.appendChild(a)
  a.click()
  a.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 2000)
}

async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text)
      return true
    }
  } catch {
    // 回退到 execCommand
  }
  try {
    const ta = document.createElement('textarea')
    ta.value = text
    ta.setAttribute('readonly', '')
    ta.style.position = 'fixed'
    ta.style.top = '-1000px'
    ta.style.opacity = '0'
    document.body.appendChild(ta)
    ta.select()
    const ok = document.execCommand('copy')
    ta.remove()
    return ok
  } catch {
    return false
  }
}

export function ShareCardDialog({
  open,
  onClose,
  kind,
  season,
  round,
  race,
  rows,
  standingsRows,
  onGeneratingChange,
  originRect,
}: ShareCardDialogProps) {
  const [status, setStatus] = useState<Status>('loading')
  const [errorMsg, setErrorMsg] = useState('')
  const [previewUrl, setPreviewUrl] = useState<string | null>(null)
  const [pngBlob, setPngBlob] = useState<Blob | null>(null)
  const [nonce, setNonce] = useState(0)
  const [copied, setCopied] = useState(false)
  const copiedTimer = useRef<number | null>(null)
  const bodyRef = useRef<HTMLDivElement>(null)

  const onGeneratingChangeRef = useRef(onGeneratingChange)
  onGeneratingChangeRef.current = onGeneratingChange

  const filename = useMemo(() => {
    if (kind === 'race') return `pitlane-${season}-r${round ?? 'x'}-race.png`
    return `pitlane-${season}-standings-drivers.png`
  }, [kind, season, round])

  const shareText = useMemo(() => {
    if (typeof window === 'undefined') return ''
    if (kind === 'race') {
      const name = race ? zhRaceName(race.name) : ''
      return `${season} 赛季第 ${round} 站 ${name} 正赛成绩\n${window.location.origin}/results?year=${season}&round=${round}&session=race`
    }
    return `${season} 赛季车手积分榜 TOP 5 · PIT LANE 中文数据站\n${window.location.origin}/standings`
  }, [kind, season, round, race])

  const subtitle =
    kind === 'race'
      ? `${season} ${race ? zhRaceName(race.name) : '—'} · 正赛 · 1200 × 630`
      : `${season} 赛季 · TOP 5 · 1200 × 630`

  useEffect(() => {
    if (!open) return
    let cancelled = false
    let objectUrl: string | null = null
    setStatus('loading')
    setErrorMsg('')
    setPreviewUrl(null)
    setPngBlob(null)
    setCopied(false)
    onGeneratingChangeRef.current?.(true)

    const run = async () => {
      try {
        if (kind === 'race' && race) {
          const input: RaceShareInput = {
            season,
            round: round ?? race.round,
            race,
            rows: rows ?? [],
          }
          let canvas = await renderRaceShare(input)
          let blob: Blob
          try {
            blob = await canvasToPngBlob(canvas)
          } catch {
            // 图片跨域污染画布时，去掉图片重绘一次
            canvas = await renderRaceShare(input, { noImages: true })
            blob = await canvasToPngBlob(canvas)
          }
          if (cancelled) return
          objectUrl = URL.createObjectURL(blob)
          setPngBlob(blob)
          setPreviewUrl(objectUrl)
          setStatus('ready')
        } else if (kind === 'standings') {
          const input: StandingsShareInput = { season, rows: standingsRows ?? [] }
          let canvas = await renderStandingsShare(input)
          let blob: Blob
          try {
            blob = await canvasToPngBlob(canvas)
          } catch {
            canvas = await renderStandingsShare(input, { noImages: true })
            blob = await canvasToPngBlob(canvas)
          }
          if (cancelled) return
          objectUrl = URL.createObjectURL(blob)
          setPngBlob(blob)
          setPreviewUrl(objectUrl)
          setStatus('ready')
        } else {
          throw new Error('缺少数据')
        }
      } catch (err) {
        if (!cancelled) {
          setErrorMsg(err instanceof Error ? err.message : '未知错误')
          setStatus('error')
        }
      } finally {
        onGeneratingChangeRef.current?.(false)
      }
    }

    void run()

    return () => {
      cancelled = true
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [open, kind, season, round, race, rows, standingsRows, nonce])

  useEffect(() => {
    return () => {
      if (copiedTimer.current !== null) window.clearTimeout(copiedTimer.current)
    }
  }, [])

  // 异步状态切换（loading → ready / error）只做内容淡入，不重播弹层。
  useEffect(() => {
    const el = bodyRef.current?.querySelector<HTMLElement>('.share-preview, .share-state')
    if (!el || prefersReducedMotion()) return
    const anim = animate(el, { opacity: [0, 1], duration: 280, ease: 'out(2)' })
    return () => {
      anim.revert()
    }
  }, [status])

  const handleCopy = async () => {
    const ok = await copyText(shareText)
    if (!ok) {
      showToast('复制失败，请手动复制')
      return
    }
    setCopied(true)
    showToast('已复制分享文案与链接')
    if (copiedTimer.current !== null) window.clearTimeout(copiedTimer.current)
    copiedTimer.current = window.setTimeout(() => setCopied(false), 1800)
  }

  const handleDownload = () => {
    if (!pngBlob) return
    triggerDownload(pngBlob, filename)
    showToast(`已下载 ${filename}`)
  }

  const systemShareFile = useMemo(() => {
    if (!pngBlob) return null
    try {
      return new File([pngBlob], filename, { type: 'image/png' })
    } catch {
      return null
    }
  }, [pngBlob, filename])

  const canSystemShare = useMemo(() => {
    if (!systemShareFile) return false
    try {
      return typeof navigator.canShare === 'function' && navigator.canShare({ files: [systemShareFile] })
    } catch {
      return false
    }
  }, [systemShareFile])

  const handleSystemShare = async () => {
    if (!systemShareFile || !canSystemShare) return
    try {
      await navigator.share({
        files: [systemShareFile],
        title: kind === 'race' ? 'PIT LANE 分站赛果' : 'PIT LANE 车手积分榜',
        text: shareText,
      })
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return
      // 系统分享失败时降级为下载
      if (pngBlob) {
        triggerDownload(pngBlob, filename)
        showToast(`已下载 ${filename}`)
      }
    }
  }

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      labelledBy="share-dialog-title"
      className="share-dialog"
      originRect={originRect}
    >
      <div className="dialog-head">
        <div>
          <div className="dialog-title" id="share-dialog-title">
            {kind === 'race' ? '分享分站赛果' : '分享车手积分榜'}
          </div>
          <div className="dialog-sub">{subtitle}</div>
        </div>
        <button type="button" className="icon-btn" aria-label="关闭" onClick={onClose} data-autofocus>
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
            <path d="M6 6l12 12M18 6L6 18" />
          </svg>
        </button>
      </div>

      <div className="dialog-body" ref={bodyRef}>
        {status === 'loading' && (
          <div className="share-state" role="status" aria-live="polite">
            正在生成分享图…
          </div>
        )}
        {status === 'error' && (
          <div className="share-state" role="alert">
            <p className="share-error-title">生成失败，请重试</p>
            {errorMsg && <p className="dialog-sub">{errorMsg}</p>}
            <button type="button" className="btn mt-4" onClick={() => setNonce((n) => n + 1)}>
              重试
            </button>
          </div>
        )}
        {status === 'ready' && previewUrl && (
          <img
            className="share-preview"
            src={previewUrl}
            alt={kind === 'race' ? '分站赛果分享图预览' : '车手积分榜分享图预览'}
            width={1200}
            height={630}
          />
        )}
      </div>

      <div className="dialog-foot">
        <span className="foot-hint">PNG · 1200 × 630 · 浏览器本地生成，不上传图片</span>
        <div className="foot-actions">
          <button
            type="button"
            className="btn btn-ghost"
            disabled={status !== 'ready'}
            onClick={() => void handleCopy()}
          >
            {copied ? '已复制' : '复制分享文案'}
          </button>
          {canSystemShare && (
            <button
              type="button"
              className="btn btn-ghost"
              disabled={status !== 'ready'}
              onClick={() => void handleSystemShare()}
            >
              系统分享
            </button>
          )}
          <button type="button" className="btn" disabled={status !== 'ready'} onClick={handleDownload}>
            下载 PNG
          </button>
        </div>
      </div>
    </ModalDialog>
  )
}
