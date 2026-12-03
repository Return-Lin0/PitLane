import type { Race } from './types'

export interface NearestPick {
  race: Race
  /** 最近一节的开始时间（毫秒） */
  at: number
  /** 与 now 的绝对差（毫秒） */
  diffMs: number
}

/**
 * 返回所有分站中，距 now 最近的一个节次（刚结束的也算最近）。
 * 没有 sessions 的分站以比赛日 00:00:00Z 作为时间点。
 */
export function pickNearestRace(races: Race[], now = Date.now()): NearestPick | null {
  let best: NearestPick | null = null
  for (const race of races) {
    const starts = race.sessions?.length
      ? race.sessions.map((s) => s.startsAt)
      : [`${race.date}T00:00:00Z`]
    for (const startsAt of starts) {
      const at = new Date(startsAt).getTime()
      if (Number.isNaN(at)) continue
      const diffMs = Math.abs(at - now)
      if (!best || diffMs < best.diffMs) best = { race, at, diffMs }
    }
  }
  return best
}
