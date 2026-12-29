import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type RefObject } from 'react'
import { ModalDialog } from './ModalDialog'
import { showToast } from './Toast'
import {
  buildIcs,
  pad2,
  type IcsEventInput,
  type IcsRange,
  type IcsRangeResult,
} from '../lib/ics'
import { localTimeZone, zhCircuit, zhRaceName, zoneAbbr } from '../lib/format'
import type { Race } from '../lib/types'

function localStamp(iso: string, tz?: string): string {
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: tz || localTimeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).formatToParts(new Date(iso))
    const get = (type: string) => parts.find((p) => p.type === type)?.value ?? ''
    return `${get('year')}-${get('month')}-${get('day')} ${get('hour')}:${get('minute')}`
  } catch {
    return iso.slice(0, 16).replace('T', ' ')
  }
}

function scopeLabel(result: IcsRangeResult): string {
  if (result.filename.endsWith('-all.ics')) return '全季'
  if (result.filename.endsWith('-next3.ics')) return '未来 3 站'
  return '本站'
}

function groupEvents(events: IcsEventInput[]): { race: Race; events: IcsEventInput[] }[] {
  const map = new Map<number, { race: Race; events: IcsEventInput[] }>()
  for (const ev of events) {
    const existing = map.get(ev.round)
    if (existing) existing.events.push(ev)
    else map.set(ev.round, { race: ev.race, events: [ev] })
  }
  return Array.from(map.values()).sort((a, b) => a.race.round - b.race.round)
}

function triggerIcsDownload(result: IcsRangeResult): boolean {
  try {
    const blob = new Blob([result.ics], { type: 'text/calendar;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    if (typeof a.download === 'undefined') {
      URL.revokeObjectURL(url)
      return false
    }
    a.href = url
    a.download = result.filename
    a.rel = 'noopener'
    document.body.appendChild(a)
    a.click()
    a.remove()
    window.setTimeout(() => URL.revokeObjectURL(url), 2000)
    return true
  } catch {
    return false
  }
}

interface CalendarPreviewDialogProps {
  result: IcsRangeResult | null
  onClose: () => void
  restoreFocusRef?: RefObject<HTMLElement | null>
}

export function CalendarPreviewDialog({ result, onClose, restoreFocusRef }: CalendarPreviewDialogProps) {
  const open = result !== null
  const groups = result ? groupEvents(result.events) : []
  const hasEvents = Boolean(result && result.eventCount > 0)

  const handleDownload = () => {
    if (!result || !hasEvents) return
    if (triggerIcsDownload(result)) {
      showToast(
        `已下载 ${result.filename}，可用 Apple 日历 / Google 日历 / Outlook 导入`,
      )
    } else {
      showToast('当前浏览器不支持下载')
    }
  }

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      labelledBy="calendar-dlg-title"
      className="cal-dialog"
      restoreFocusRef={restoreFocusRef}
      staggerSelector=".dialog-head, .cal-round, .cal-summary .sum-title, .cal-summary .sum-rows, .cal-summary .sum-note, .dialog-foot"
    >
      {result && (
        <>
          <div className="dialog-head">
            <div>
              <div className="dialog-title" id="calendar-dlg-title">
                {result.title} <span className="ics-badge">.ics</span>
              </div>
              <div className="dialog-sub">{result.subtitle}</div>
            </div>
            <button type="button" className="icon-btn" aria-label="关闭" onClick={onClose} data-autofocus>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                <path d="M6 6l12 12M18 6L6 18" />
              </svg>
            </button>
          </div>

          <div className="dialog-body">
            {hasEvents ? (
              <div className="cal-grid">
                <div className="cal-preview">
                  {groups.map(({ race, events }) => (
                    <div key={race.round} className="cal-round">
                      <div className="cal-round-head">
                        <span className="cal-round-name">
                          Round {pad2(race.round)} · {zhRaceName(race.name)}
                        </span>
                        <span className="cal-round-meta">
                          {zhCircuit(race.circuit.name)} · {race.circuit.locality}
                        </span>
                      </div>
                      <div className="cal-events">
                        {events.map((ev) => {
                          const tz = ev.race.circuit.timezone
                          const isRace = ev.session.kind === 'race'
                          return (
                            <div key={ev.session.kind} className="cal-event">
                              <span className={`cal-tag ${isRace ? 'race' : ''}`}>
                                {isRace ? '正赛' : '排位'}
                              </span>
                              <span className="cal-date">{localStamp(ev.session.startsAt, tz)}</span>
                              <span className="cal-time">
                                {zoneAbbr(tz || localTimeZone, ev.session.startsAt)}
                              </span>
                            </div>
                          )
                        })}
                      </div>
                    </div>
                  ))}
                </div>

                <aside className="cal-summary">
                  <div className="sum-title">包含内容</div>
                  <div className="sum-rows">
                    <div className="sum-row">
                      <span>包含项目</span>
                      <span>正赛 + 排位</span>
                    </div>
                    <div className="sum-row">
                      <span>范围</span>
                      <span>{scopeLabel(result)}</span>
                    </div>
                    <div className="sum-row">
                      <span>日程数</span>
                      <span>{result.eventCount} 个事件</span>
                    </div>
                    <div className="sum-row">
                      <span>默认时长</span>
                      <span>正赛 2h / 排位 1h</span>
                    </div>
                    <div className="sum-row">
                      <span>重复导入</span>
                      <span>稳定 UID，不重复</span>
                    </div>
                    <div className="sum-row">
                      <span>兼容</span>
                      <span>Apple / Google / Outlook</span>
                    </div>
                  </div>
                  <p className="sum-note">
                    文件使用 UTC 写入时间并在说明里保留当地时区；长行按 RFC 5545 折行。练习赛与冲刺赛不在本次范围内。
                  </p>
                </aside>
              </div>
            ) : (
              <div className="share-state">暂无可导出的排位 / 正赛日程</div>
            )}
          </div>

          <div className="dialog-foot">
            <span className="foot-hint">
              文件：{result.filename} · 下载后可用 Apple 日历 / Google 日历 / Outlook 导入
            </span>
            <div className="foot-actions">
              <button type="button" className="btn btn-ghost" onClick={onClose}>
                取消
              </button>
              <button type="button" className="btn" disabled={!hasEvents} onClick={handleDownload}>
                {result.downloadLabel}
              </button>
            </div>
          </div>
        </>
      )}
    </ModalDialog>
  )
}

interface CalendarExportProps {
  season: number
  races: Race[]
  label?: string
  align?: 'left' | 'right'
  round?: number
}

export function CalendarExport({
  season,
  races,
  label = '导出日历',
  align = 'right',
  round,
}: CalendarExportProps) {
  const [menuOpen, setMenuOpen] = useState(false)
  const [preview, setPreview] = useState<IcsRangeResult | null>(null)
  const wrapRef = useRef<HTMLDivElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const [menuStyle, setMenuStyle] = useState<CSSProperties>({})

  const all = useMemo(() => buildIcs('all', season, races), [season, races])
  const next3 = useMemo(() => buildIcs('next3', season, races, new Date()), [season, races])

  useEffect(() => {
    if (!menuOpen) return
    const onDown = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) setMenuOpen(false)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false)
    }
    const onResize = () => setMenuOpen(false)
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    window.addEventListener('resize', onResize)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('keydown', onKey)
      window.removeEventListener('resize', onResize)
    }
  }, [menuOpen])

  useLayoutEffect(() => {
    if (!menuOpen) {
      setMenuStyle({})
      return
    }
    const wrap = wrapRef.current
    const menu = menuRef.current
    if (!wrap || !menu) return
    const margin = 8
    const maxWidth = Math.min(304, window.innerWidth - margin * 2)
    const wrapRect = wrap.getBoundingClientRect()
    const menuWidth = Math.min(menu.offsetWidth || maxWidth, maxWidth)
    let left = align === 'left' ? 0 : wrapRect.width - menuWidth
    const pageLeft = wrapRect.left + left
    if (pageLeft < margin) left += margin - pageLeft
    const pageRight = wrapRect.left + left + menuWidth
    if (pageRight > window.innerWidth - margin) {
      left -= pageRight - (window.innerWidth - margin)
    }
    setMenuStyle({ left, right: 'auto', width: menuWidth })
  }, [menuOpen, align])

  const openPreview = (range: IcsRange) => {
    setMenuOpen(false)
    setPreview(buildIcs(range, season, races, new Date(), round))
  }

  const next3Disabled = next3.eventCount === 0
  const allDisabled = all.eventCount === 0

  return (
    <div className={`menu-wrap ${align === 'left' ? 'left' : ''}`} ref={wrapRef}>
      <button
        ref={triggerRef}
        type="button"
        className="btn btn-ghost"
        aria-haspopup="menu"
        aria-expanded={menuOpen}
        onClick={() => setMenuOpen((v) => !v)}
      >
        {label}
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
          <path d="M6 9l6 6 6-6" />
        </svg>
      </button>

      {menuOpen && (
        <div className="cal-menu" role="menu" aria-label="导出日历" ref={menuRef} style={menuStyle}>
          <div className="menu-label">导出日历</div>
          <button
            type="button"
            role="menuitem"
            className="menu-item"
            disabled={next3Disabled}
            onClick={() => openPreview('next3')}
          >
            <span className="mi-main">
              <strong>未来 3 站</strong>
              <small>
                {next3Disabled
                  ? '赛季已结束，暂无可导出站次'
                  : `接下来的 ${next3.raceCount} 站 · 含正赛 + 排位`}
              </small>
            </span>
            <span className="mi-side">{next3Disabled ? '—' : `${next3.eventCount} 个日程`}</span>
          </button>

          <button
            type="button"
            role="menuitem"
            className="menu-item"
            disabled={allDisabled}
            onClick={() => openPreview('all')}
          >
            <span className="mi-main">
              <strong>全季 · {all.raceCount} 站</strong>
              <small>
                {allDisabled
                  ? '暂无可导出站次'
                  : `含正赛 + 排位 · ${all.eventCount} 个日程`}
              </small>
            </span>
            <span className="mi-side">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M9 6l6 6-6 6" />
              </svg>
            </span>
          </button>

          <div className="menu-hint">
            仅导出正赛与排位；赛中时「未来 3 站」可取最近 3 个未开赛分站。
          </div>
        </div>
      )}

      <CalendarPreviewDialog
        result={preview}
        onClose={() => setPreview(null)}
        restoreFocusRef={triggerRef}
      />
    </div>
  )
}
