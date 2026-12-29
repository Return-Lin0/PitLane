import type { BrowserContext, Route } from '@playwright/test'
import {
  apiEnvelope,
  calendarRacesFixture,
  compareDriversFixture,
  compareDriversReversedFixture,
  compareTeamsFixture,
  compareTeamsReversedFixture,
  constructorsFixture,
  constructorStandings2025Fixture,
  constructorStandingsFixture,
  driverStandings2025Fixture,
  driverStandingsFixture,
  driversFixture,
  practiceResultsFixture,
  qualifyingResultsFixture,
  raceAbuDhabi,
  raceAustralia,
  raceChina,
  raceMonacoUpcoming,
  raceQatar,
  raceResultsFixture,
  seasonsFixture,
} from '../../src/test/fixtures'
import type {
  CircuitHistoryEntry,
  CompareResponse,
  Constructor,
  ConstructorStanding,
  Driver,
  DriverStanding,
  Race,
  Result,
} from '../../src/lib/types'

/** 可变的 E2E API 状态：测试可在 goto 之前改写数据制造边界场景。 */
export interface MockApiState {
  meta: { updatedAt: string | null }
  seasons: number[]
  races: Record<string, Race[]>
  raceDetails: Record<string, Race>
  results: Record<string, Result[]>
  driverStandings: Record<string, DriverStanding[]>
  constructorStandings: Record<string, ConstructorStanding[]>
  drivers: Record<string, Driver[]>
  constructors: Record<string, Constructor[]>
  circuitHistory: Record<string, CircuitHistoryEntry[]>
  compareDrivers: Record<string, CompareResponse>
  compareTeams: Record<string, CompareResponse>
  /** key: `/api/v1/...` pathname（不含 query） → 失败响应 */
  failures: Record<string, { status: number; message: string }>
}

export interface UnmatchedRequest {
  method: string
  url: string
}

export interface MockApi {
  state: MockApiState
  unmatched: UnmatchedRequest[]
  blocked: string[]
  install(): Promise<void>
  dispose(): Promise<void>
  /** 让某个 API 路径（pathname，可省略 /api/v1 前缀）开始返回 HTTP 错误，直到调用 recover。 */
  fail(path: string, options?: { status?: number; message?: string }): void
  /** 恢复失败的路径；不传参数时恢复全部。 */
  recover(path?: string): void
}

const API_PREFIX = '/api/v1'

export function resultKey(year: number, round: number, session: string): string {
  return `${year}-${round}-${session}`
}

/** 仅返回最基本的 2026 赛季数据；其余赛季为空，用来验证空态/赛季切换。 */
export function createMockState(): MockApiState {
  const raceDetails: Record<string, Race> = {
    '2026-1': raceAustralia,
    '2026-2': raceChina,
    '2026-8': raceMonacoUpcoming,
    '2026-22': raceQatar,
    '2026-23': { ...raceAbuDhabi, podium: raceAustralia.podium },
  }

  const results: Record<string, Result[]> = {
    [resultKey(2026, 1, 'race')]: [...raceResultsFixture],
    [resultKey(2026, 1, 'qualifying')]: [...qualifyingResultsFixture],
    [resultKey(2026, 1, 'fp1')]: [...practiceResultsFixture],
    [resultKey(2026, 2, 'race')]: [...raceResultsFixture],
    [resultKey(2026, 2, 'qualifying')]: [...qualifyingResultsFixture],
    [resultKey(2026, 22, 'race')]: [...raceResultsFixture],
    [resultKey(2026, 22, 'qualifying')]: [...qualifyingResultsFixture],
    [resultKey(2026, 23, 'race')]: [...raceResultsFixture],
    [resultKey(2026, 23, 'qualifying')]: [...qualifyingResultsFixture],
  }

  return {
    meta: { updatedAt: '2026-12-06T15:00:00Z' },
    seasons: [...seasonsFixture],
    races: { '2025': [], '2026': calendarRacesFixture.map((r) => ({ ...r })) },
    raceDetails,
    results,
    driverStandings: {
      '2025': driverStandings2025Fixture,
      '2026': driverStandingsFixture,
    },
    constructorStandings: {
      '2025': constructorStandings2025Fixture,
      '2026': constructorStandingsFixture,
    },
    drivers: { '2025': [], '2026': driversFixture },
    constructors: { '2025': [], '2026': constructorsFixture },
    circuitHistory: {
      albert_park: [
        {
          season: 2025,
          round: 1,
          name: 'Australian Grand Prix',
          date: '2025-03-16',
          winnerDriverId: 'norris',
          winnerName: 'Lando Norris',
          winnerTeam: 'McLaren',
          winnerTeamId: 'mclaren',
          poleName: 'Lando Norris',
          fastestLapName: 'Lando Norris',
        },
        {
          season: 2024,
          round: 3,
          name: 'Australian Grand Prix',
          date: '2024-03-24',
          winnerDriverId: 'leclerc',
          winnerName: 'Charles Leclerc',
          winnerTeam: 'Ferrari',
          winnerTeamId: 'ferrari',
        },
      ],
      shanghai: [],
    },
    compareDrivers: {
      '2026:norris:max_verstappen': compareDriversFixture,
      '2026:max_verstappen:norris': compareDriversReversedFixture,
    },
    compareTeams: {
      '2026:mclaren:red_bull': compareTeamsFixture,
      '2026:red_bull:mclaren': compareTeamsReversedFixture,
    },
    failures: {},
  }
}

function normalizePath(path: string): string {
  if (path.startsWith('/api/')) return path
  return `${API_PREFIX}${path.startsWith('/') ? path : `/${path}`}`
}

function parseRoute(pathname: string): { endpoint: string; params: string[] } | null {
  if (!pathname.startsWith(`${API_PREFIX}/`)) return null
  const endpoint = pathname.slice(API_PREFIX.length)
  const segments = endpoint.split('/').filter(Boolean)
  return { endpoint, params: segments }
}

/** 按路由返回 data（不含 envelope）。返回 undefined 表示没有匹配到任何已知接口。 */
function resolveData(state: MockApiState, url: URL): { data: unknown } | { error: { status: number; message: string } } | undefined {
  const pathname = url.pathname
  const parsed = parseRoute(pathname)
  if (!parsed) return undefined
  const { params } = parsed
  const query = url.searchParams
  const season = query.get('season') ?? ''

  if (pathname === `${API_PREFIX}/meta`) return { data: state.meta }
  if (pathname === `${API_PREFIX}/seasons`) return { data: state.seasons }

  // /seasons/:year/races
  if (params.length === 3 && params[0] === 'seasons' && params[2] === 'races') {
    return { data: state.races[params[1]] ?? [] }
  }

  // /races/:year/:round 与 /races/:year/:round/results
  if (params.length === 3 && params[0] === 'races') {
    const key = `${params[1]}-${params[2]}`
    const detail = state.raceDetails[key]
    if (!detail) return { error: { status: 404, message: '暂无该分站数据' } }
    return { data: detail }
  }
  if (params.length === 4 && params[0] === 'races' && params[3] === 'results') {
    const key = resultKey(Number(params[1]), Number(params[2]), query.get('session') ?? 'race')
    return { data: state.results[key] ?? [] }
  }

  // 积分榜
  if (pathname === `${API_PREFIX}/standings/drivers`) return { data: state.driverStandings[season] ?? [] }
  if (pathname === `${API_PREFIX}/standings/constructors`) {
    return { data: state.constructorStandings[season] ?? [] }
  }

  // 车手 / 车队列表与详情
  if (pathname === `${API_PREFIX}/drivers`) return { data: state.drivers[season] ?? [] }
  if (params.length === 2 && params[0] === 'drivers') {
    const found = Object.values(state.drivers).flat().find((d) => d.id === params[1])
    return found ? { data: found } : { error: { status: 404, message: '暂无该车手数据' } }
  }
  if (pathname === `${API_PREFIX}/constructors`) return { data: state.constructors[season] ?? [] }
  if (params.length === 2 && params[0] === 'constructors') {
    const found = Object.values(state.constructors).flat().find((t) => t.id === params[1])
    return found ? { data: found } : { error: { status: 404, message: '暂无该车队数据' } }
  }

  // 赛道历届冠军
  if (params.length === 3 && params[0] === 'circuits' && params[2] === 'history') {
    return { data: state.circuitHistory[params[1]] ?? [] }
  }

  // 对比
  if (pathname === `${API_PREFIX}/compare/drivers` || pathname === `${API_PREFIX}/compare/teams`) {
    const type = pathname.endsWith('drivers') ? 'drivers' : 'teams'
    const a = query.get('a') ?? ''
    const b = query.get('b') ?? ''
    const key = `${season}:${a}:${b}`
    const table = type === 'drivers' ? state.compareDrivers : state.compareTeams
    const found = table[key]
    return found ? { data: found } : { error: { status: 404, message: '暂无对比数据' } }
  }

  return undefined
}

/**
 * 在 BrowserContext 上安装 E2E 专用 API mock：
 * - 拦截全部 /api/v1 请求，按内存状态返回 JSON（不访问真实后端）；
 * - 阻断所有外部主机（图片/字体/统计脚本等），不访问真实网络；
 * - 其余同源静态资源放行给 vite preview；
 * - 记录未匹配的 API 请求，由 fixture 在用例结束时统一断言。
 */
export function createMockApi(context: BrowserContext): MockApi {
  const state = createMockState()
  const unmatched: UnmatchedRequest[] = []
  const blocked: string[] = []

  const handler = async (route: Route): Promise<void> => {
    const request = route.request()
    const url = new URL(request.url())
    const sameOrigin = url.origin === 'http://127.0.0.1:4173' || url.origin === 'http://localhost:4173'

    if (url.pathname.startsWith('/api/')) {
      const method = request.method()
      if (method !== 'GET') {
        unmatched.push({ method, url: request.url() })
        await route.fulfill({
          status: 405,
          contentType: 'application/json; charset=utf-8',
          body: JSON.stringify({ error: { message: `E2E mock 不支持 ${method} ${url.pathname}` } }),
        })
        return
      }

      const failure = state.failures[url.pathname]
      if (failure) {
        await route.fulfill({
          status: failure.status,
          contentType: 'application/json; charset=utf-8',
          body: JSON.stringify({ error: { message: failure.message } }),
        })
        return
      }

      const resolved = resolveData(state, url)
      if (!resolved) {
        unmatched.push({ method, url: request.url() })
        await route.fulfill({
          status: 404,
          contentType: 'application/json; charset=utf-8',
          body: JSON.stringify({ error: { message: `E2E mock 未匹配：${url.pathname}${url.search}` } }),
        })
        return
      }
      if ('error' in resolved) {
        await route.fulfill({
          status: resolved.error.status,
          contentType: 'application/json; charset=utf-8',
          body: JSON.stringify({ error: { message: resolved.error.message } }),
        })
        return
      }
      const envelope = state.meta.updatedAt
        ? apiEnvelope(resolved.data, state.meta.updatedAt)
        : { data: resolved.data, meta: {} }
      await route.fulfill({
        status: 200,
        contentType: 'application/json; charset=utf-8',
        body: JSON.stringify(envelope),
      })
      return
    }

    if (!sameOrigin) {
      blocked.push(request.url())
      await route.abort('blockedbyclient')
      return
    }
    await route.continue()
  }

  return {
    state,
    unmatched,
    blocked,
    async install() {
      await context.route('**/*', handler)
    },
    async dispose() {
      await context.unroute('**/*', handler)
    },
    fail(path, options) {
      state.failures[normalizePath(path)] = {
        status: options?.status ?? 500,
        message: options?.message ?? '服务暂时不可用',
      }
    },
    recover(path) {
      if (path === undefined) {
        for (const key of Object.keys(state.failures)) delete state.failures[key]
        return
      }
      delete state.failures[normalizePath(path)]
    },
  }
}
