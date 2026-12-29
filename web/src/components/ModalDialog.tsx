import { animate, createScope, createTimeline, stagger, type Scope, type Timeline } from 'animejs'
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from 'react'
import { createPortal } from 'react-dom'
import { MOTION_PRESETS, useReducedMotion } from '../lib/motion'

interface ModalDialogProps {
  open: boolean
  onClose: () => void
  labelledBy: string
  className?: string
  children: ReactNode
  originRect?: DOMRect | null
  staggerSelector?: string
  /** 关闭弹层后把焦点还给该元素；未提供时还给打开弹层时的 activeElement。 */
  restoreFocusRef?: RefObject<HTMLElement | null>
}

const DEFAULT_STAGGER_SELECTOR = '.dialog-head, .dialog-body, .dialog-foot'

const FOCUSABLE =
  'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'

export function ModalDialog({
  open,
  onClose,
  labelledBy,
  className = '',
  children,
  originRect,
  staggerSelector = DEFAULT_STAGGER_SELECTOR,
  restoreFocusRef,
}: ModalDialogProps) {
  const [visible, setVisible] = useState(open)
  const panelRef = useRef<HTMLDivElement>(null)
  const layerRef = useRef<HTMLDivElement>(null)
  const previousFocus = useRef<HTMLElement | null>(null)
  const originRef = useRef<DOMRect | null>(null)
  const closeRef = useRef(onClose)
  const openRef = useRef(open)
  const enteringRef = useRef(false)
  const enterScopeRef = useRef<Scope | null>(null)
  const exitAnimRef = useRef<Timeline | null>(null)
  const reduced = useReducedMotion()
  closeRef.current = onClose
  openRef.current = open

  // 打开时记录触发元素与位置；关闭时先保留 portal 做收起动画。
  useEffect(() => {
    if (open) {
      if (exitAnimRef.current) {
        exitAnimRef.current.revert()
        exitAnimRef.current = null
      }
      if (!visible) {
        const active = document.activeElement instanceof HTMLElement ? document.activeElement : null
        previousFocus.current = active
        originRef.current = originRect ?? active?.getBoundingClientRect() ?? null
        enteringRef.current = true
        setVisible(true)
      }
    }
  }, [open, visible, originRect])

  // 入场 FLIP：从触发按钮/菜单项位置放大到弹窗原位。
  useLayoutEffect(() => {
    if (!visible) return
    const panel = panelRef.current
    const layer = layerRef.current
    if (!panel || !layer || !enteringRef.current) return
    enteringRef.current = false
    enterScopeRef.current?.revert()
    if (reduced) return

    const rect = panel.getBoundingClientRect()
    const o = originRef.current
    let dx = 0
    let dy = 18
    let scale = 0.94
    if (o && rect.width > 0 && rect.height > 0) {
      dx = o.left + o.width / 2 - (rect.left + rect.width / 2)
      dy = o.top + o.height / 2 - (rect.top + rect.height / 2)
      scale = Math.min(1, Math.max(0.2, o.width / rect.width))
    }
    const scope = createScope({ root: layer })
    enterScopeRef.current = scope
    scope.execute(() => {
      animate(layer, { opacity: [0, 1], duration: 220, ease: 'out(2)' })
      animate(panel, {
        translateX: [dx, 0],
        translateY: [dy, 0],
        scale: [scale, 1],
        opacity: [0, 1],
        duration: MOTION_PRESETS.apple.modalDuration,
        ease: MOTION_PRESETS.apple.spring(MOTION_PRESETS.apple.modalDuration),
      })
      const parts = Array.from(panel.querySelectorAll<HTMLElement>(staggerSelector)).slice(0, 12)
      if (parts.length > 0) {
        animate(parts, {
          opacity: [0, 1],
          translateY: [10, 0],
          duration: 400,
          delay: stagger(MOTION_PRESETS.apple.staggerMs, { start: 80 }),
          ease: MOTION_PRESETS.apple.spring(400),
        })
      }
    })
  }, [visible, reduced, staggerSelector])

  // 关闭：先内容淡出，再收回到触发位置（Esc / 遮罩 / 按钮共用）。
  useEffect(() => {
    if (open || !visible) return
    const panel = panelRef.current
    const layer = layerRef.current
    if (!panel || !layer || reduced) {
      setVisible(false)
      return
    }
    const rect = panel.getBoundingClientRect()
    const o = originRef.current
    let dx = 0
    let dy = 12
    let scale = 0.96
    if (o && rect.width > 0 && rect.height > 0) {
      dx = o.left + o.width / 2 - (rect.left + rect.width / 2)
      dy = o.top + o.height / 2 - (rect.top + rect.height / 2)
      scale = Math.min(1, Math.max(0.2, o.width / rect.width))
    }
    const tl = createTimeline({
      defaults: { ease: 'out(2)' },
      onComplete: () => {
        if (!openRef.current) setVisible(false)
      },
    })
    tl.add(panel, { opacity: [1, 0], duration: 95 }, 0)
    tl.add(
      panel,
      {
        translateX: [0, dx],
        translateY: [0, dy],
        scale: [1, scale],
        duration: 130,
        ease: MOTION_PRESETS.apple.microSpring(130),
      },
      35,
    )
    tl.add(layer, { opacity: [1, 0], duration: 140 }, 45)
    exitAnimRef.current = tl
    return () => {
      tl.revert()
      if (exitAnimRef.current === tl) exitAnimRef.current = null
    }
  }, [open, visible, reduced])

  useEffect(() => {
    return () => {
      enterScopeRef.current?.revert()
      exitAnimRef.current?.revert()
      enterScopeRef.current = null
      exitAnimRef.current = null
    }
  }, [])

  // 打开期间：锁定滚动、焦点陷阱、Esc 关闭样式路径。
  useEffect(() => {
    if (!visible) return
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        e.stopPropagation()
        closeRef.current()
        return
      }
      if (e.key !== 'Tab') return
      const panel = panelRef.current
      if (!panel) return
      const nodes = Array.from(panel.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
        (el) => el.getClientRects().length > 0,
      )
      if (nodes.length === 0) {
        e.preventDefault()
        panel.focus()
        return
      }
      const first = nodes[0]
      const last = nodes[nodes.length - 1]
      const active = document.activeElement
      if (e.shiftKey) {
        if (active === first || active === panel || !panel.contains(active)) {
          e.preventDefault()
          last.focus()
        }
      } else if (active === last || !panel.contains(active)) {
        e.preventDefault()
        first.focus()
      }
    }

    document.addEventListener('keydown', onKeyDown)
    const focusTimer = window.setTimeout(() => {
      if (!openRef.current) return
      const panel = panelRef.current
      if (!panel) return
      const target =
        panel.querySelector<HTMLElement>('[data-autofocus]') ??
        panel.querySelector<HTMLElement>(FOCUSABLE) ??
        panel
      target.focus()
    }, 0)

    return () => {
      window.clearTimeout(focusTimer)
      document.removeEventListener('keydown', onKeyDown)
      document.body.style.overflow = previousOverflow
      // 由菜单项打开的弹层：菜单已卸载，打开时的 activeElement（body）不可见，
      // 此时把焦点还给调用方指定的触发按钮。
      ;(restoreFocusRef?.current ?? previousFocus.current)?.focus?.()
    }
  }, [visible])

  if (!visible) return null

  return createPortal(
    <div
      ref={layerRef}
      className="dialog-layer"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) closeRef.current()
      }}
    >
      <div
        ref={panelRef}
        className={`dialog-panel ${className}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby={labelledBy}
        tabIndex={-1}
      >
        {children}
      </div>
    </div>,
    document.body,
  )
}
