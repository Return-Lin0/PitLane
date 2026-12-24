import { http, HttpResponse } from 'msw'
import {
  META_FIXTURE,
  apiEnvelope,
  compareDriversFixture,
  compareDriversReversedFixture,
  compareTeamsFixture,
  compareTeamsReversedFixture,
  constructorStandings2025Fixture,
  constructorStandingsFixture,
  constructorsFixture,
  driverStandings2025Fixture,
  driverStandingsFixture,
  driversFixture,
  practiceResultsFixture,
  qualifyingResultsFixture,
  raceResultsFixture,
  racesFixture,
  seasonsFixture,
} from './fixtures'

/** 测试环境 API base（vitest.config.ts 的 test.env.VITE_API_BASE + api.ts 的 /v1 前缀） */
export const API_BASE = 'http://localhost/api/v1'

function notFound(message: string) {
  return HttpResponse.json({ error: { message } }, { status: 404 })
}

function query(url: string) {
  return new URL(url).searchParams
}

export const defaultHandlers = [
  http.get(`${API_BASE}/meta`, () => HttpResponse.json(apiEnvelope(META_FIXTURE))),

  http.get(`${API_BASE}/seasons`, () => HttpResponse.json(apiEnvelope(seasonsFixture))),

  http.get(`${API_BASE}/seasons/:year/races`, ({ params }) => {
    const year = Number(params.year)
    if (year === 2026) return HttpResponse.json(apiEnvelope(racesFixture))
    if (year === 2025) return HttpResponse.json(apiEnvelope([]))
    return notFound('赛季不存在')
  }),

  http.get(`${API_BASE}/races/:year/:round`, ({ params }) => {
    const race = racesFixture.find(
      (r) => r.season === Number(params.year) && r.round === Number(params.round),
    )
    return race ? HttpResponse.json(apiEnvelope(race)) : notFound('分站不存在')
  }),

  http.get(`${API_BASE}/races/:year/:round/results`, ({ request, params }) => {
    const session = query(request.url).get('session') ?? 'race'
    const year = Number(params.year)
    const round = Number(params.round)
    if (year !== 2026 || (round !== 1 && round !== 2)) return notFound('分站不存在')
    if (session === 'race') return HttpResponse.json(apiEnvelope(raceResultsFixture))
    if (round === 2 && session === 'qualifying') {
      return HttpResponse.json(apiEnvelope(qualifyingResultsFixture))
    }
    if (round === 2 && session === 'fp1') {
      return HttpResponse.json(apiEnvelope(practiceResultsFixture))
    }
    return HttpResponse.json(apiEnvelope([]))
  }),

  http.get(`${API_BASE}/standings/drivers`, ({ request }) => {
    const season = Number(query(request.url).get('season'))
    if (season === 2026) return HttpResponse.json(apiEnvelope(driverStandingsFixture))
    if (season === 2025) return HttpResponse.json(apiEnvelope(driverStandings2025Fixture))
    return notFound('暂无积分数据')
  }),

  http.get(`${API_BASE}/standings/constructors`, ({ request }) => {
    const season = Number(query(request.url).get('season'))
    if (season === 2026) return HttpResponse.json(apiEnvelope(constructorStandingsFixture))
    if (season === 2025) return HttpResponse.json(apiEnvelope(constructorStandings2025Fixture))
    return notFound('暂无积分数据')
  }),

  http.get(`${API_BASE}/drivers`, ({ request }) => {
    const season = Number(query(request.url).get('season'))
    if (season === 2026) return HttpResponse.json(apiEnvelope(driversFixture))
    if (season === 2025) return HttpResponse.json(apiEnvelope([]))
    return notFound('赛季不存在')
  }),

  http.get(`${API_BASE}/constructors`, ({ request }) => {
    const season = Number(query(request.url).get('season'))
    if (season === 2026) return HttpResponse.json(apiEnvelope(constructorsFixture))
    if (season === 2025) return HttpResponse.json(apiEnvelope([]))
    return notFound('赛季不存在')
  }),

  http.get(`${API_BASE}/compare/drivers`, ({ request }) => {
    const q = query(request.url)
    if (q.get('season') === '2026' && q.get('a') === 'norris' && q.get('b') === 'max_verstappen') {
      return HttpResponse.json(apiEnvelope(compareDriversFixture))
    }
    if (q.get('season') === '2026' && q.get('a') === 'max_verstappen' && q.get('b') === 'norris') {
      return HttpResponse.json(apiEnvelope(compareDriversReversedFixture))
    }
    return notFound('暂无对比数据')
  }),

  http.get(`${API_BASE}/compare/teams`, ({ request }) => {
    const q = query(request.url)
    if (q.get('season') === '2026' && q.get('a') === 'mclaren' && q.get('b') === 'red_bull') {
      return HttpResponse.json(apiEnvelope(compareTeamsFixture))
    }
    if (q.get('season') === '2026' && q.get('a') === 'red_bull' && q.get('b') === 'mclaren') {
      return HttpResponse.json(apiEnvelope(compareTeamsReversedFixture))
    }
    return notFound('暂无对比数据')
  }),
]
