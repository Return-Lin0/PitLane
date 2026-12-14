import { useCallback, useMemo, useSyncExternalStore } from 'react'

export type FollowKind = 'drivers' | 'teams'

const KEYS: Record<FollowKind, string> = {
  drivers: 'pitlane.follow.drivers',
  teams: 'pitlane.follow.teams',
}

const CHANGE_EVENT = 'pitlane:follow-change'
const EMPTY: string[] = []

interface Snapshot {
  raw: string | null
  ids: string[]
}

const snapshots: Record<FollowKind, Snapshot> = {
  drivers: { raw: null, ids: [] },
  teams: { raw: null, ids: [] },
}

function storage(): Storage | null {
  try {
    return window.localStorage
  } catch {
    return null
  }
}

function parseIds(raw: string | null): string[] {
  if (!raw) return EMPTY
  try {
    const parsed: unknown = JSON.parse(raw)
    if (!Array.isArray(parsed)) return EMPTY
    const ids = parsed.filter((v): v is string => typeof v === 'string' && v.length > 0)
    return Array.from(new Set(ids))
  } catch {
    return EMPTY
  }
}

function readRaw(kind: FollowKind): string | null {
  const ls = storage()
  if (!ls) return null
  try {
    return ls.getItem(KEYS[kind])
  } catch {
    return null
  }
}

function getSnapshot(kind: FollowKind): string[] {
  const raw = readRaw(kind)
  const current = snapshots[kind]
  if (current.raw === raw) return current.ids
  const ids = parseIds(raw)
  snapshots[kind] = { raw, ids }
  return ids
}

/** 读取关注列表（localStorage 不可用或数据损坏时返回空数组） */
export function readFollow(kind: FollowKind): string[] {
  return getSnapshot(kind).slice()
}

function writeIds(kind: FollowKind, ids: string[]): boolean {
  const ls = storage()
  if (!ls) return false
  try {
    ls.setItem(KEYS[kind], JSON.stringify(ids))
    return true
  } catch {
    return false
  }
}

/** 切换关注状态；写入失败时静默忽略 */
export function toggleFollow(kind: FollowKind, id: string): void {
  if (typeof id !== 'string' || id === '') return
  const current = getSnapshot(kind)
  const next = current.includes(id) ? current.filter((x) => x !== id) : [...current, id]
  if (!writeIds(kind, next)) return
  snapshots[kind] = { raw: JSON.stringify(next), ids: next }
  try {
    window.dispatchEvent(new Event(CHANGE_EVENT))
  } catch {
    // 忽略
  }
}

function subscribe(kind: FollowKind, onChange: () => void): () => void {
  const handler = (e: Event) => {
    if (e.type === CHANGE_EVENT) {
      onChange()
      return
    }
    const se = e as StorageEvent
    if (se.key === null || se.key === KEYS[kind]) onChange()
  }
  window.addEventListener(CHANGE_EVENT, handler)
  window.addEventListener('storage', handler)
  return () => {
    window.removeEventListener(CHANGE_EVENT, handler)
    window.removeEventListener('storage', handler)
  }
}

export function useFollow(kind: FollowKind) {
  const sub = useCallback((cb: () => void) => subscribe(kind, cb), [kind])
  const snap = useCallback(() => getSnapshot(kind), [kind])
  const ids = useSyncExternalStore(sub, snap, () => EMPTY)
  const set = useMemo(() => new Set(ids), [ids])

  return {
    ids: set,
    isFollowed: (id: string) => set.has(id),
    toggle: (id: string) => toggleFollow(kind, id),
  }
}
